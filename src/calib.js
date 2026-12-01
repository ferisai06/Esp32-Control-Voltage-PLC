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

/* =====================================================================
   Elegir cómo calibrar: con lo que mide el PLC o con el multímetro (dictando los valores)
   ===================================================================== */
const GCAL = { run: null, choice: null, wd: null };
function calChoiceCardHtml(plan) {
  const p = PROFILES[plan.prof], a = autoCalValidate({ intent: 'auto_calibrate', profile_hint: p.hint });
  const why = a.ok ? '' : errMsg(a.code, a.d);
  return `<div class="cf-big">${p.label}<small>AO${CH[p.ch].id}${p.kind === 'mA' ? ' → 4-20 mA' : ''}</small></div>
    <div class="cf-note">${L('¿Cómo quieres calibrar esta salida? También puedes decir «con el PLC» o «con el multímetro».', 'How do you want to calibrate this output? You can also say "with the PLC" or "with the multimeter".')}</div>
    <div class="cal-choice">
      <button class="btn sm" type="button" data-act="cal-plc" ${a.ok ? '' : 'disabled'}><b>${L('Con lo que mide el PLC', 'With what the PLC measures')}</b><small>${a.ok ? L('Automática: 5 puntos, la app lee el registro vinculado.', 'Automatic: 5 points, the app reads the linked register.') : escapeHtml(why)}</small></button>
      <button class="btn sm" type="button" data-act="cal-man"><b>${L('Con mi multímetro', 'With my multimeter')}</b><small>${L('Guiada: la app pone 3 valores y tú dictas o escribes lo que marca.', 'Guided: the app sets 3 values and you dictate or type the reading.')}</small></button>
    </div>`;
}
function calChoiceAct(act) {
  const ch = GCAL.choice; if (!ch) return;
  const p = PROFILES[ch.prof];
  if (act === 'cal-plc') {
    GCAL.choice = null;
    const cmd = { intent: 'auto_calibrate', profile_hint: p.hint, rationale: L(`Calibración de ${p.label} con lo que mide el PLC.`, `Calibration of ${p.label} with what the PLC measures.`) };
    showConfirm(cmd, validate(cmd), L(`Calibrar ${p.label} con el PLC`, `Calibrate ${p.label} with the PLC`), 'UI');
  } else if (act === 'cal-man') { GCAL.choice = null; startGuidedCal(p); }
}
// calibración guiada con el multímetro
function startGuidedCal(p) {
  if (LAB.state !== 'IDLE') { toast(LAB.state === 'RUNNING' ? errMsg('E_BUSY') : errMsg('E_LATCHED'), 'warn'); return; }
  if (!linkUp()) { toast(errMsg('E_NO_LINK'), 'warn'); return; }
  const ch = p.ch, id = CH[ch].id, c = S.ch[ch], span = (p.max - p.min) / 1000, lo = p.min / 1000;
  const pts = p.kind === 'mA' ? [8, 12, 16].map(I => ({ show: I, x: Math.round((I - S.mod.c) / (S.mod.m || 1) * 1000) / 1000 }))
    : [0.2, 0.5, 0.8].map(f => { const v = Math.round((lo + f * span) * 10) / 10; return { show: v, x: v }; });
  GCAL.run = { p, id, pts, k: 0, rows: [], saved: { sp: c.sp, raw: c.raw, en: c.en } };
  setLab('RUNNING', `calibración de ${p.label} con multímetro`, `calibration of ${p.label} with multimeter`);
  audit('cal', `Calibración guiada con multímetro: ${p.label}`, `Guided calibration with multimeter: ${p.label}`, { src: 'ui' });
  if (!c.en) { c.en = true; send(`E${id}=1`, 'E' + id); }
  clearInterval(GCAL.wd); GCAL.wd = setInterval(() => { if (GCAL.run && (LAB.state !== 'RUNNING' || !linkUp())) guidedCancel(L('PARO TOTAL o enlace perdido', 'TOTAL STOP or link lost')); }, 300);
  guidedStep();
}
function guidedStep() {
  const g = GCAL.run, q = g.pts[g.k], u = g.p.kind === 'mA' ? 'mA' : 'V';
  send(g.p.kind === 'mA' ? `S3=${Math.round(q.x * 1000)}` : `R${g.id}=${Math.round(q.x * 1000)}`, 'V' + g.id);
  const box = $('#aiConfirm'); box.hidden = false;
  box.innerHTML = `<div class="cf-head"><span class="cf-tag ok">${L('CALIBRANDO', 'CALIBRATING')}</span><span class="cf-src">${L('multímetro', 'multimeter')}</span></div>
    <div class="cf-q">${L('Calibración guiada', 'Guided calibration')} · ${g.p.label}</div>
    <div class="cf-big">${g.k + 1}/${g.pts.length}<small>${L('salida en', 'output at')} ${fmt(q.show, 2)} ${u}${g.p.kind === 'mA' ? ` (AO3 ${fmt(q.x, 2)} V)` : ''}</small></div>
    <div class="cf-note">${g.p.kind === 'mA' ? L('Mide la corriente en serie con la clema 4–20 mA', 'Measure the current in series with the 4–20 mA terminal') : L(`Mide el voltaje en la bornera ${CH[g.p.ch].j || 'de la salida'}`, `Measure the voltage at terminal ${CH[g.p.ch].j || 'of the output'}`)} ${L('y di o escribe lo que marca el multímetro (p. ej. «', 'and say or type what the multimeter reads (e.g. "')}${fmt(q.show * 0.99, 2)}${L('»).', '").')}</div>
    <div class="gcal-in"><input id="gcalIn" type="text" inputmode="decimal" autocomplete="off" placeholder="${fmt(q.show, 2)}" aria-label="${L('Valor medido', 'Measured value')}"><em>${u}</em><button class="btn sm primary" type="button" data-act="gcal-ok">${L('Registrar', 'Record')}</button></div>
    ${g.rows.length ? `<table class="cf-wire cal-tab"><thead><tr><th>${L('Pedido', 'Set')}</th><th>${L('Medido', 'Measured')}</th></tr></thead><tbody>${g.rows.map(r => `<tr><td>${fmt(r.show, 2)} ${u}</td><td><b>${fmt(r.measured, 3)} ${u}</b></td></tr>`).join('')}</tbody></table>` : ''}
    <div class="cf-act"><button class="btn sm warnb" type="button" data-act="gcal-x">${L('Cancelar', 'Cancel')}</button></div>`;
  const inp = $('#gcalIn');
  box.querySelector('[data-act="gcal-ok"]').addEventListener('click', () => guidedValue(inp.value));
  box.querySelector('[data-act="gcal-x"]').addEventListener('click', () => guidedCancel(L('cancelada por el usuario', 'cancelled by the user')));
  inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); guidedValue(inp.value); } });
  speak(`Punto ${g.k + 1} de ${g.pts.length}. La salida está en ${sayNum(q.show, 2)} ${g.p.kind === 'mA' ? 'miliamperios' : 'voltios'}. Dime lo que marca el multímetro.`,
    `Point ${g.k + 1} of ${g.pts.length}. The output is at ${sayNum(q.show, 2)} ${g.p.kind === 'mA' ? 'milliamps' : 'volts'}. Tell me what the multimeter reads.`);
}
// valor dictado o escrito: «1.97», «marca 1.97 volts», «1970 milivolts»
function guidedValue(text) {
  const g = GCAL.run; if (!g) return false;
  const t = String(text || '').toLowerCase().replace(/,(\d)/g, '.$1');
  const m = t.match(/(-?\d+(?:\.\d+)?)\s*(mv|milivolts?|milivoltios?|ua|µa|microamperios?)?/);
  if (!m) { toast(L('No encontré un número: di o escribe el valor, p. ej. «1.97».', 'No number found: say or type the value, e.g. "1.97".'), 'warn'); return true; }
  let y = +m[1]; if (m[2]) y /= 1000;
  const q = g.pts[g.k];
  g.rows.push({ show: q.show, set: q.x, measured: y });
  audit('cal', `Punto ${g.k + 1}: pedido ${fmt(q.show, 2)} → medido ${fmt(y, 3)}`, `Point ${g.k + 1}: set ${fmt(q.show, 2)} → measured ${fmt(y, 3)}`, { src: 'ui' });
  g.k++;
  if (g.k < g.pts.length) { guidedStep(); return true; }
  guidedFinish(); return true;
}
function guidedRestore(g) { send(`${g.saved.raw ? 'R' : 'S'}${g.id}=${Math.round(g.saved.sp * 1000)}`, 'V' + g.id); if (!g.saved.en) send(`E${g.id}=0`, 'E' + g.id); }
function guidedCancel(why) {
  const g = GCAL.run; if (!g) return;
  GCAL.run = null; clearInterval(GCAL.wd);
  if (LAB.state === 'RUNNING') { guidedRestore(g); setLab('IDLE', 'calibración cancelada', 'calibration cancelled'); }
  audit('cal', `Calibración guiada cancelada: ${why}`, `Guided calibration cancelled: ${why}`, { src: 'sys' });
  $('#aiConfirm').hidden = true;
  toast(L('Calibración cancelada: ', 'Calibration cancelled: ') + why, 'warn');
}
function guidedFinish() {
  const g = GCAL.run; GCAL.run = null; clearInterval(GCAL.wd);
  guidedRestore(g);
  setLab('IDLE', 'calibración medida', 'calibration measured');
  const cmd = { intent: 'calibrate', profile_hint: g.p.hint, cal: { basis: 'raw', unit: g.p.kind === 'mA' ? 'mA' : 'V', src: 'voice', points: g.rows.map(r => ({ set: r.set, measured: r.measured })) },
    rationale: L(`Calibración con multímetro: ${g.rows.length} puntos.`, `Multimeter calibration: ${g.rows.length} points.`) };
  const v = validate(cmd);
  showConfirm(cmd, v, L(`Calibración guiada de ${g.p.label}`, `Guided calibration of ${g.p.label}`), L('multímetro', 'multimeter'));
  if (v.ok) speak('Listo. Revisa la corrección y confirma para guardarla en la ESP32.', 'Done. Review the correction and confirm to store it on the ESP32.');
}

/* =====================================================================
   Temperatura NTC: ajuste fino con la temperatura real (no mueve ninguna salida)
   ===================================================================== */
function ntcCalValidate(cmd) {
  const e = PLC.map.find(isNtc);
  if (!e) return { ok: false, code: 'E_CAL_MAP', d: { prof: 'NTC' } };
  if (!plcOn()) return { ok: false, code: 'E_PLC_OFF' };
  const v = PLC.vals[e.key];
  if (!v || !isFinite(v.eng)) return { ok: false, code: 'E_CAL_NTC', d: { reg: plcName(e) } };
  const real = cmd.cal && cmd.cal.real != null ? +cmd.cal.real : NaN;
  if (!isFinite(real)) return { ok: false, code: 'E_MISSING', d: { what: L('la temperatura real medida (p. ej. «la temperatura real es 23.5 grados»)', 'the measured real temperature (e.g. "the real temperature is 23.5 degrees")') } };
  const old = +((e.ntc && e.ntc.off) || 0), nw = old + (real - v.eng);
  if (Math.abs(nw) > 15) return { ok: false, code: 'E_CAL_RANGE', d: { what: `${L('ajuste', 'offset')} ${nw >= 0 ? '+' : ''}${fmt(nw, 2)} °C`, lim: L('±15 °C: revisa el registro, β y R₂₅ en el mapa', '±15 °C: check the register, β and R₂₅ in the map') } };
  return { ok: true, plan: { kind: 'ntccal', e: e.key, reading: v.eng, real, old, off: nw } };
}
function ntcCalCardHtml(plan) {
  const e = PLC.map.find(x => x.key === plan.e);
  return `<div class="cf-big">${plan.off >= 0 ? '+' : ''}${fmt(plan.off, 2)} °C<small>${L('ajuste fino del NTC', 'NTC fine offset')}</small></div>
    <div class="cf-grid"><span>${L('Sensor', 'Sensor')}</span><b>${plcName(e)} · ${escapeHtml(e.name)}</b>
      <span>${L('La app lee', 'The app reads')}</span><b>${fmt(plan.reading, 2)} °C</b>
      <span>${L('Temperatura real', 'Real temperature')}</span><b>${fmt(plan.real, 2)} °C</b>
      <span>${L('Ajuste', 'Offset')}</span><b>${fmt(plan.old, 2)} → ${fmt(plan.off, 2)} °C</b></div>
    <div class="cf-note">${L('Solo corrige cómo se muestra la temperatura (se guarda en el mapa de registros); no mueve ninguna salida ni escribe en el PLC.', 'It only corrects how the temperature is shown (stored in the register map); it moves no output and writes nothing to the PLC.')}</div>`;
}
function applyNtcCal(plan) {
  const e = PLC.map.find(x => x.key === plan.e); if (!e) return;
  e.ntc = Object.assign({}, NTC_DEF, e.ntc || {}, { off: +plan.off.toFixed(3) });
  const v = PLC.vals[e.key]; if (v) v.eng = plcEng(e, v.raw);
  savePlcMap(); renderPlcRows(); renderPlcVals(); renderPlcMap();
  audit('exec', `Ajuste del NTC: ${fmt(plan.old, 2)} → ${fmt(plan.off, 2)} °C (real ${fmt(plan.real, 2)} °C)`, `NTC offset: ${fmt(plan.old, 2)} → ${fmt(plan.off, 2)} °C (real ${fmt(plan.real, 2)} °C)`, { src: 'ui' });
  toast(L('Ajuste del NTC guardado', 'NTC offset stored'), 'ok'); speak('Ajuste de temperatura guardado', 'Temperature offset stored');
}
