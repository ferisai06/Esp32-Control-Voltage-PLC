/* =====================================================================
   Calibración por voz y calibración automática con el PLC
   ---------------------------------------------------------------------
   · Voltaje (AO1–AO3): la ESP32 guarda  V_real = a · V_mando + b  (comando C<n>=a,b).
     Con S<n> el firmware ya aplica la corrección actual: V_mando = (V_pedido − b) / a.
     Con R<n> se manda sin corrección: V_mando = V_pedido.
   · Corriente 4–20 mA: el transmisor cumple  I = m · V_AO3 + c  (comando K=m,c).
   Con 2 o más puntos se ajusta una recta por mínimos cuadrados; con 1 punto se conserva la
   ganancia actual y se corrige solo el desfase. Nada se guarda en la ESP32 sin confirmación.
   ===================================================================== */
const CAL_LIM = { C: { a: [0.5, 2], b: [-1, 1] }, K: { a: [0.5, 10], b: [-10, 10] } };   // lo que acepta el firmware
function linFit(P) {
  const n = P.length, sx = P.reduce((s, p) => s + p.x, 0), sy = P.reduce((s, p) => s + p.y, 0);
  const sxx = P.reduce((s, p) => s + p.x * p.x, 0), sxy = P.reduce((s, p) => s + p.x * p.y, 0), den = n * sxx - sx * sx;
  if (n < 2 || Math.abs(den) < 1e-12) return null;
  const a = (n * sxy - sx * sy) / den, b = (sy - a * sx) / n, my = sy / n;
  const ssr = P.reduce((s, p) => s + (p.y - (a * p.x + b)) ** 2, 0), sst = P.reduce((s, p) => s + (p.y - my) ** 2, 0);
  return { a, b, r2: sst > 0 ? 1 - ssr / sst : 1 };
}
// convierte el valor dicho a la unidad de la salida (V o mA)
function calNum(v, unit, p) {
  const u = normUnit(unit);
  if (p.kind === 'V') return u === 'mV' ? v / 1000 : v;
  return u === 'uA' ? v / 1000 : v;
}
// valida un juego de puntos (dictados o leídos del PLC) y calcula la corrección
function calValidate(cmd) {
  const p = outputFor(cmd) || LAB.prof;
  const c = cmd.cal || {}, basis = c.basis === 'raw' ? 'raw' : 'cal';
  const pts = (c.points || []).map(q => ({ set: calNum(+q.set, c.unit, p), y: calNum(+q.measured, c.unit, p) })).filter(q => isFinite(q.set) && isFinite(q.y));
  if (!pts.length) return { ok: false, code: 'E_MISSING', d: { what: L('el valor pedido y el medido (p. ej. «pedí 5 V y marca 4.87»)', 'the requested and the measured value (e.g. "I set 5 V and it reads 4.87")') } };
  const mode = p.kind === 'mA' ? 'K' : 'C', ch = p.ch, id = CH[ch].id;
  const old = mode === 'C' ? { a: S.ch[ch].a || 1, b: S.ch[ch].b || 0 } : { a: S.mod.m || 3.2, b: S.mod.c || 4 };
  // x = lo que de verdad mandó el firmware (volts sin corrección, o volts de AO3 para el lazo)
  pts.forEach(q => { q.x = basis === 'raw' ? q.set : (q.set - old.b) / old.a; });
  let fit;
  if (pts.length >= 2) {
    const xs = pts.map(q => q.x), spread = Math.max(...xs) - Math.min(...xs);
    if (spread < (mode === 'C' ? 0.2 : 0.3)) return { ok: false, code: 'E_CAL_POINTS' };
    fit = linFit(pts);
  } else fit = { a: old.a, b: pts[0].y - old.a * pts[0].x, r2: null };
  if (!fit || !isFinite(fit.a) || !isFinite(fit.b)) return { ok: false, code: 'E_CAL_POINTS' };
  const lim = CAL_LIM[mode];
  if (fit.a < lim.a[0] || fit.a > lim.a[1] || fit.b < lim.b[0] || fit.b > lim.b[1]) {
    return { ok: false, code: 'E_CAL_RANGE', d: { what: mode === 'C' ? `a = ${fmt(fit.a, 4)}, b = ${fmt(fit.b, 3)} V` : `m = ${fmt(fit.a, 3)} mA/V, c = ${fmt(fit.b, 3)} mA`, lim: mode === 'C' ? 'a 0.5–2, b −1–1 V' : 'm 0.5–10 mA/V, c −10–10 mA' } };
  }
  // error antes: lo medido contra lo que se esperaba con la calibración actual · después: residuo de la recta nueva
  const expect = q => (basis === 'raw' ? old.a * q.x + old.b : q.set);
  pts.forEach(q => { q.before = q.y - expect(q); q.after = q.y - (fit.a * q.x + fit.b); });
  return { ok: true, plan: { kind: 'cal', prof: p.id, mode, ch, id, a: fit.a, b: fit.b, r2: fit.r2, old, pts, basis, src: c.src || 'voice' } };
}
// valida la orden de calibrar con el PLC (antes de mover nada)
function autoCalValidate(cmd) {
  const p = outputFor(cmd) || LAB.prof;
  const e = PLC.map.find(x => x.link === p.id && !isCoil(x) && !isNtc(x));
  if (!e) return { ok: false, code: 'E_CAL_MAP', d: { prof: p.label } };
  if (!plcOn()) return { ok: false, code: 'E_PLC_OFF' };
  if (!linkUp()) return { ok: false, code: 'E_NO_LINK' };
  const span = (p.max - p.min) / 1000, res = plcRes(e);
  if (res > span * 0.005) return { ok: false, code: 'E_CAL_RES', d: { reg: plcName(e), res: `${fmt(res, 3)} ${e.unit}` } };
  const pts = p.kind === 'mA' ? [0, 1.25, 2.5, 3.75, 5] : CH[p.ch].cal.slice();
  return { ok: true, plan: { kind: 'autocal', prof: p.id, e: e.key, pts, secs: Math.round(pts.length * 3.4 + 1) } };
}
const ACAL = { run: null };
// recorre los puntos, espera a que la salida y el PLC se estabilicen, promedia y propone la corrección
async function runAutoCal(plan) {
  const p = PROFILES[plan.prof], e = PLC.map.find(x => x.key === plan.e), ch = p.ch, id = CH[ch].id, c = S.ch[ch];
  const saved = { sp: c.sp, raw: c.raw, en: c.en }, run = ACAL.run = { stop: false, k: 0, n: plan.pts.length, rows: [] };
  const alive = () => !run.stop && LAB.state === 'RUNNING' && plcOn() && linkUp();
  const wait = async ms => { const t = Date.now() + ms; while (Date.now() < t) { if (!alive()) throw new Error('stop'); await sleep(100); } };
  setLab('RUNNING', `calibración automática de ${p.label} con ${plcName(e)}`, `automatic calibration of ${p.label} with ${plcName(e)}`);
  audit('cal', `Calibración automática: ${p.label} contra ${plcName(e)} (${plan.pts.length} puntos)`, `Automatic calibration: ${p.label} against ${plcName(e)} (${plan.pts.length} points)`, { src: 'ui' });
  try {
    if (!c.en) { c.en = true; send(`E${id}=1`, 'E' + id); }
    for (const x of plan.pts) {
      run.k++;
      send(p.kind === 'mA' ? `S3=${Math.round(x * 1000)}` : `R${id}=${Math.round(x * 1000)}`, 'V' + id);
      renderAutoCal(p, e, x, null);
      await wait(1800);                                           // filtro RC + promedio del convertidor del PLC
      const t0 = Date.now(), got = [];
      while (got.length < 3) {                                    // 3 lecturas nuevas del PLC
        await wait(80);
        const v = PLC.vals[e.key];
        if (v && v.t > t0 && (!got.length || v.t !== got[got.length - 1].t)) got.push({ t: v.t, y: v.eng });
        if (Date.now() - t0 > 5000) throw new Error(L('el PLC no entregó lecturas nuevas', 'the PLC delivered no new readings'));
      }
      const y = got.reduce((s, q) => s + q.y, 0) / got.length;
      run.rows.push({ set: x, measured: y });
      renderAutoCal(p, e, x, y);
    }
  } catch (err) {
    const why = run.stop ? L('detenida por el usuario', 'stopped by the user') : LAB.state === 'SAFE_STOP' ? L('PARO TOTAL', 'TOTAL STOP') : err.message === 'stop' ? L('se perdió el enlace o el PLC', 'link or PLC lost') : err.message;
    audit('cal', `Calibración automática cancelada: ${why}`, `Automatic calibration cancelled: ${why}`, { src: 'sys' });
    toast(L('Calibración automática cancelada: ', 'Automatic calibration cancelled: ') + why, 'warn', 4500);
    if (LAB.state === 'RUNNING') { restore(); setLab('IDLE', 'calibración cancelada', 'calibration cancelled'); }
    $('#aiConfirm').hidden = true; ACAL.run = null;
    return;
  }
  function restore() { send(`${saved.raw ? 'R' : 'S'}${id}=${Math.round(saved.sp * 1000)}`, 'V' + id); if (!saved.en) send(`E${id}=0`, 'E' + id); }
  restore();
  ACAL.run = null;
  setLab('IDLE', 'calibración medida', 'calibration measured');
  const cmd = { intent: 'calibrate', profile_hint: p.hint, cal: { basis: 'raw', unit: p.kind === 'mA' ? 'mA' : 'V', src: 'plc', points: run.rows }, rationale: L(`Calibración medida con ${plcName(e)} (${e.name}).`, `Calibration measured with ${plcName(e)} (${e.name}).`) };
  const v = validate(cmd);
  showConfirm(cmd, v, L(`Calibración automática de ${p.label} con el PLC`, `Automatic calibration of ${p.label} with the PLC`), 'PLC · ' + plcName(e));
  if (v.ok) { audit('cal', calText(v.plan, 'es'), calText(v.plan, 'en'), { src: 'sys' }); speak('Calibración medida. Revisa el resultado y confirma para guardarla en la ESP32.', 'Calibration measured. Review the result and confirm to store it on the ESP32.'); }
  else { const [mEs, mEn] = both(() => errMsg(v.code, v.d)); speak('No se pudo calcular la calibración: ' + mEs, 'Could not compute the calibration: ' + mEn); }
}
function renderAutoCal(p, e, x, y) {
  const run = ACAL.run, box = $('#aiConfirm'); if (!run || !box) return;
  const u = p.kind === 'mA' ? 'V (AO3)' : 'V', pu = e.unit;
  box.hidden = false;
  box.innerHTML = `<div class="cf-head"><span class="cf-tag ok">${L('CALIBRANDO', 'CALIBRATING')}</span><span class="cf-src">PLC · ${plcName(e)}</span></div>
    <div class="cf-q">${L('Calibración automática', 'Automatic calibration')} · ${p.label} · ${escapeHtml(e.name)}</div>
    <div class="cf-big">${run.k}/${run.n}<small>${fmt(x, 2)} ${u}${y == null ? ' · ' + L('estabilizando…', 'settling…') : ` → ${fmt(y, 3)} ${escapeHtml(pu)}`}</small></div>
    <div class="rt-bar acal-bar"><i style="width:${(100 * (run.k - (y == null ? 1 : 0)) / run.n).toFixed(0)}%"></i></div>
    <table class="cf-wire cal-tab"><thead><tr><th>${L('Mando', 'Command')}</th><th>${L('PLC leyó', 'PLC read')}</th></tr></thead><tbody>${run.rows.map(r => `<tr><td>${fmt(r.set, 2)} ${u}</td><td><b>${fmt(r.measured, 3)} ${escapeHtml(pu)}</b></td></tr>`).join('')}</tbody></table>
    <div class="cf-note">${L('La salida vuelve a su valor al terminar. PARO detiene todo al instante.', 'The output returns to its value when finished. STOP halts everything instantly.')}</div>
    <div class="cf-act"><button class="btn sm warnb" id="acalStop" type="button">${L('Detener', 'Stop')}</button></div>`;
  $('#acalStop').addEventListener('click', () => { if (ACAL.run) ACAL.run.stop = true; });
}
function calText(plan, lang) {
  const p = PROFILES[plan.prof], en = lang === 'en';
  const eq = plan.mode === 'C' ? `C${plan.id}: a ${fmt(plan.old.a, 4)} → ${fmt(plan.a, 4)} · b ${fmt(plan.old.b, 3)} → ${fmt(plan.b, 3)} V` : `K: m ${fmt(plan.old.a, 3)} → ${fmt(plan.a, 3)} mA/V · c ${fmt(plan.old.b, 3)} → ${fmt(plan.b, 3)} mA`;
  return `${en ? 'Calibration' : 'Calibración'} ${p.label} · ${plan.pts.length} ${en ? 'pts' : 'ptos'} · ${eq}`;
}
// tarjeta de resultados (dentro de showConfirm)
function calCardHtml(plan) {
  const p = PROFILES[plan.prof], u = p.kind === 'mA' ? 'mA' : 'V', worst = a => Math.max(...plan.pts.map(q => Math.abs(q[a])));
  const xu = p.kind === 'mA' ? 'V AO3' : (plan.basis === 'raw' ? L('V sin corrección', 'V uncorrected') : 'V');
  return `<div class="cf-big">${plan.mode === 'C' ? `a ${fmt(plan.a, 4)} · b ${fmt(plan.b, 3)}` : `m ${fmt(plan.a, 3)} · c ${fmt(plan.b, 3)}`}<small>${plan.pts.length === 1 ? L('1 punto: solo desfase', '1 point: offset only') : plan.r2 != null ? 'R² ' + fmt(plan.r2, 5) : ''}</small></div>
    <div class="cf-grid"><span>${L('Salida', 'Output')}</span><b>${p.label} · ${plan.mode === 'C' ? `AO${plan.id} · C${plan.id}=a,b` : L('transmisor 4-20 mA · K=m,c', '4-20 mA transmitter · K=m,c')}</b>
      <span>${L('Origen', 'Source')}</span><b>${plan.src === 'plc' ? L('lecturas del PLC', 'PLC readings') : L('valores dictados (multímetro)', 'dictated values (multimeter)')}</b>
      <span>${L('Error máximo', 'Max error')}</span><b>${fmt(worst('before'), 3)} → ${fmt(worst('after'), 3)} ${u}</b></div>
    <table class="cf-wire cal-tab"><thead><tr><th>${L('Pedido', 'Set')}</th><th>${L('Medido', 'Measured')}</th><th>${L('Error antes', 'Error before')}</th><th>${L('Después', 'After')}</th></tr></thead><tbody>${plan.pts.map(q => `<tr><td>${fmt(q.set, 2)} ${plan.basis === 'raw' ? xu : u}</td><td><b>${fmt(q.y, 3)} ${u}</b></td><td>${q.before >= 0 ? '+' : ''}${fmt(q.before, 3)}</td><td>${q.after >= 0 ? '+' : ''}${fmt(q.after, 3)}</td></tr>`).join('')}</tbody></table>`;
}
function autoCalCardHtml(plan) {
  const p = PROFILES[plan.prof], e = PLC.map.find(x => x.key === plan.e);
  return `<div class="cf-big">${plan.pts.length} ${L('puntos', 'points')}<small>≈ ${plan.secs} s</small></div>
    <div class="cf-grid"><span>${L('Salida', 'Output')}</span><b>${p.label} · AO${CH[p.ch].id}</b>
      <span>${L('Lee', 'Reads')}</span><b>${plcName(e)} · ${escapeHtml(e.name)} (${L('resolución', 'resolution')} ${fmt(plcRes(e), 4)} ${escapeHtml(e.unit)})</b>
      <span>${L('Recorrido', 'Path')}</span><b>${plan.pts.map(x => fmt(x, 2)).join(' → ')} ${p.kind === 'mA' ? 'V (AO3)' : 'V'}</b></div>
    <div class="cf-note">${L('La salida se moverá por esos valores; al final vuelve a su valor y te muestra la corrección para que la confirmes.', 'The output will move through those values; at the end it returns to its value and shows you the correction to confirm.')}</div>`;
}
function applyCal(plan) {
  if (!linkUp()) { toast(errMsg('E_NO_LINK'), 'warn'); return; }
  if (plan.mode === 'C') send(`C${plan.id}=${plan.a.toFixed(5)},${plan.b.toFixed(4)}`, 'C' + plan.id);
  else send(`K=${plan.a.toFixed(5)},${plan.b.toFixed(4)}`, 'K');
  audit('exec', calText(plan, 'es'), calText(plan, 'en'), { src: 'ui' });
  toast(L('Calibración guardada en la ESP32: ', 'Calibration stored on the ESP32: ') + calText(plan, LANG), 'ok', 4500);
  speak('Calibración guardada', 'Calibration stored');
}
