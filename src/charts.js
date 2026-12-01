/* =====================================================================
   Gráficas interactivas
   · tooltip único para gráficas (cruz que sigue al cursor) y para textos con data-tip
   · PLC: un carril por señal con su propio eje y unidad (nunca dos escalas en un eje),
     referencia del generador punteada, franjas ON/OFF para las bobinas, ventanas de tiempo,
     pausa y exportación CSV
   · Señal en vivo y rutina: cruz con valores
   Paleta categórica validada (daltonismo, contraste) para el tema claro y el oscuro.
   ===================================================================== */
const VZ_PAL = {
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#9887ef', '#0aac23', '#eb6263'],
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#6a4ce2', '#008a17', '#ec4647'],
};
const vzLight = () => document.documentElement.dataset.theme === 'light';
const seriesColor = k => (vzLight() ? VZ_PAL.light : VZ_PAL.dark)[k % 8];
const escAttr = s => escapeHtml(s).replace(/"/g, '&quot;');
function vzInk() {
  const cs = getComputedStyle(document.documentElement), v = (n, d) => cs.getPropertyValue(n).trim() || d;
  return {
    text: v('--text', '#E6EDF3'), muted: v('--muted', '#8B949E'), line: v('--line', '#262D36'), panel: v('--panel', '#161B22'),
    bad: v('--bad', '#F85149'), cu: v('--cu', '#D47A46'), blue: v('--blue', '#0097E6'), ok: v('--ok', '#3FB950'),
    mono: v('--mono', 'monospace'), ui: v('--ui', 'system-ui, sans-serif'),
  };
}
function vzCanvas(cv, hCss) {
  if (hCss && cv.style.height !== hCss + 'px') cv.style.height = hCss + 'px';
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return null;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  return { g, w, h };
}
const vzDec = span => (span >= 100 ? 0 : span >= 10 ? 1 : 2);
const vzNice = (range, maxTicks) => [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 15, 20, 30, 60, 120, 300, 600, 1200, 3600].find(c => range / c <= maxTicks) || 3600;
const vzAgo = s => (s < 0.05 ? L('ahora', 'now') : s >= 60 ? L(`hace ${fmt(s / 60, 1)} min`, `${fmt(s / 60, 1)} min ago`) : L(`hace ${fmt(s, 1)} s`, `${fmt(s, 1)} s ago`));
function vzDot(g, x, y, col, ring, r) { g.fillStyle = ring; g.beginPath(); g.arc(x, y, (r || 4) + 2, 0, Math.PI * 2); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, y, r || 4, 0, Math.PI * 2); g.fill(); }
function vzTri(g, x, y, up, col) { g.fillStyle = col; g.beginPath(); g.moveTo(x, y + (up ? 0 : 0)); g.lineTo(x - 4, y + (up ? 6 : -6)); g.lineTo(x + 4, y + (up ? 6 : -6)); g.closePath(); g.fill(); }

/* ---------- tooltip único ---------- */
function vtipEl() {
  let t = document.getElementById('vtip');
  if (!t) { t = document.createElement('div'); t.id = 'vtip'; t.className = 'vtip'; t.setAttribute('role', 'tooltip'); t.hidden = true; document.body.appendChild(t); }
  return t;
}
function tipShow(cx, cy, html) {
  const t = vtipEl();
  if (t._html !== html) { t.innerHTML = html; t._html = html; }
  t.hidden = false;
  const r = t.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
  let x = cx + 16, y = cy + 16;
  if (x + r.width > W - 8) x = cx - r.width - 16;
  if (y + r.height > H - 8) y = cy - r.height - 14;
  t.style.left = Math.max(8, x) + 'px'; t.style.top = Math.max(8, y) + 'px';
}
function tipHide() { const t = document.getElementById('vtip'); if (t) t.hidden = true; }
// textos con data-tip: cursor, toque o foco del teclado
let vzTipEl = null;
function tipFor(el) { vzTipEl = el; const r = el.getBoundingClientRect(); tipShow(r.left - 16, r.bottom - 10, `<div class="vt-txt">${escapeHtml(el.dataset.tip)}</div>`); }
document.addEventListener('pointerover', e => {
  const el = e.target && e.target.closest ? e.target.closest('[data-tip]') : null;
  if (el) { if (el !== vzTipEl) tipFor(el); }
  else if (vzTipEl) { vzTipEl = null; tipHide(); }
});
document.addEventListener('focusin', e => { const el = e.target && e.target.closest ? e.target.closest('[data-tip]') : null; if (el) tipFor(el); });
document.addEventListener('focusout', () => { if (vzTipEl) { vzTipEl = null; tipHide(); } });
window.addEventListener('scroll', () => { if (vzTipEl) { vzTipEl = null; tipHide(); } }, { passive: true, capture: true });

// cruz sobre un canvas: guarda la posición del cursor; la gráfica la dibuja en cada cuadro
function vzHover(cv) {
  if (cv._vz) return; cv._vz = true;
  cv.style.touchAction = 'pan-y';
  const set = ev => { const r = cv.getBoundingClientRect(); cv._hx = ev.clientX - r.left; cv._hy = ev.clientY - r.top; cv._cx = ev.clientX; cv._cy = ev.clientY; };
  cv.addEventListener('pointermove', set);
  cv.addEventListener('pointerdown', set);
  cv.addEventListener('pointerleave', () => { cv._hx = null; tipHide(); });
}
const vzRow = (col, val, name, sub, dashed) => `<div class="vt-r"><i class="${dashed ? 'dash' : ''}" style="--c:${col}"></i><b>${val}</b><span>${escapeHtml(name)}</span></div>${sub ? `<div class="vt-s">${sub}</div>` : ''}`;

/* =====================================================================
   PLC · carriles
   ===================================================================== */
const PLC_VIEW = Object.assign({ win: 60 }, store.get('plc_view', {}), { paused: false, tFreeze: 0 });
function plcGenSnap() {
  const g = {};
  PLC.map.forEach(e => { const p = e.link && PROFILES[e.link]; if (p && !isCoil(e)) g[e.key] = p.kind === 'V' ? S.ch[p.ch].out : modMA(S.ch[p.ch].out); });
  return g;
}
const fmtErr = err => (Math.abs(err) >= 1000 ? (err > 0 ? '> +999' : '< −999') : (err >= 0 ? '+' : '') + fmt(err, 1));
// muestra más cercana a i que tenga el canal k (las lecturas rápidas de entradas solo traen X)
function vzNear(H, i, k) { for (let d = 0; d < H.length; d++) { if (H[i - d] && H[i - d].v[k] !== undefined) return H[i - d]; if (H[i + d] && H[i + d].v[k] !== undefined) return H[i + d]; } return null; }
function plcErrPct(e, eng, sent) { const p = e.link && PROFILES[e.link]; if (!p || sent == null) return null; return (eng - sent) / ((p.max - p.min) / 1000) * 100; }
function drawPlc() {
  const cv = $('#plcChart'); if (!cv || !PLC_VIS.on || document.hidden) return;
  vzHover(cv);
  const A = [], C = [];
  PLC.map.forEach((e, k) => (isCoil(e) ? C : A).push({ e, k }));
  const LH = 86, CH = 32, AX = 22;
  const c = vzCanvas(cv, Math.max(110, 6 + A.length * LH + C.length * CH + AX)); if (!c) return;
  const { g, w, h } = c, ink = vzInk(), ring = ink.panel;
  const pad = { l: 56, r: 14 }, W = Math.max(40, w - pad.l - pad.r);
  const win = PLC_VIEW.win * 1000, tNow = PLC_VIEW.paused ? PLC_VIEW.tFreeze : performance.now();
  const X = t => pad.l + W * (1 - (tNow - t) / win);
  const H2 = PLC.hist.filter(s => s.t >= tNow - win - 1500 && s.t <= tNow + 1);
  // muestra bajo el cursor
  let hi = -1;
  if (cv._hx != null && cv._hx >= pad.l - 8 && cv._hx <= pad.l + W + 8 && H2.length) {
    const th = tNow - (1 - (cv._hx - pad.l) / W) * win; let best = Infinity;
    H2.forEach((s, i) => { const d = Math.abs(s.t - th); if (d < best) { best = d; hi = i; } });
  }
  const rows = [];
  let y = 6;
  A.forEach(({ e, k }) => {
    const col = seriesColor(k), [lo0, hi0] = plcRange(e), span = (hi0 - lo0) || 1, dec = vzDec(span), unit = plcUnit(e);
    const lo = lo0 - span * 0.06, hiV = hi0 + span * 0.06;
    const top = y + 22, bot = y + LH - 10, Y = v => bot - (bot - top) * (clamp(v, lo, hiV) - lo) / (hiV - lo);
    const cur = PLC.vals[e.key], over = v => v > hi0 + span * 0.002, under = v => v < lo0 - span * 0.002;
    const outNow = cur && isFinite(cur.eng) && (over(cur.eng) || under(cur.eng));
    // encabezado: nombre · registro · unidad  |  valor actual
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = `600 12.5px ${ink.ui}`; g.fillStyle = ink.text; g.fillText(e.name, pad.l, y + 12);
    const nw = g.measureText(e.name).width;
    g.font = `500 10.5px ${ink.mono}`; g.fillStyle = ink.muted; g.fillText(`${plcName(e)} · ${unit}`, pad.l + nw + 8, y + 12);
    g.fillStyle = col; g.fillRect(pad.l - 12, y + 4, 4, 10);
    g.textAlign = 'right'; g.font = `700 12.5px ${ink.mono}`; g.fillStyle = outNow ? ink.bad : ink.text;
    const vtxt = cur && isFinite(cur.eng) ? `${fmt(cur.eng, dec)} ${unit}` : '—'; g.fillText(vtxt, pad.l + W, y + 12);
    if (outNow) { const vw = g.measureText(vtxt).width; g.font = `600 10.5px ${ink.ui}`; g.fillText(L('fuera de escala', 'out of scale') + (over(cur.eng) ? ' ▲' : ' ▼'), pad.l + W - vw - 10, y + 12); }
    // rejilla y eje
    g.strokeStyle = ink.line; g.lineWidth = 1; g.font = `500 10px ${ink.mono}`; g.fillStyle = ink.muted; g.textAlign = 'right';
    [lo0, (lo0 + hi0) / 2, hi0].forEach(v => { const yy = Math.round(Y(v)) + 0.5; g.beginPath(); g.moveTo(pad.l, yy); g.lineTo(pad.l + W, yy); g.stroke(); g.fillText(fmt(v, dec), pad.l - 8, yy + 3.5); });
    if (!H2.length) { g.textAlign = 'center'; g.fillStyle = ink.muted; g.font = `500 11px ${ink.ui}`; g.fillText(L('sin lecturas en esta ventana', 'no readings in this window'), pad.l + W / 2, (top + bot) / 2 + 4); y += LH; return; }
    g.save(); g.beginPath(); g.rect(pad.l, top - 6, W, bot - top + 12); g.clip();
    // referencia del generador (misma unidad, mismo eje)
    g.strokeStyle = ink.muted; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.beginPath(); let st = false, prev = null;
    H2.forEach(s => { const v = s.g && s.g[e.key]; if (v == null) { st = false; return; } const xx = X(s.t); if (!st) { g.moveTo(xx, Y(v)); st = true; } else { g.lineTo(xx, Y(prev)); g.lineTo(xx, Y(v)); } prev = v; });
    g.stroke(); g.setLineDash([]);
    // señal del PLC
    g.strokeStyle = col; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); st = false;
    H2.forEach(s => { const v = s.v[e.key]; if (v === undefined) return; if (!isFinite(v)) { st = false; return; } const xx = X(s.t), yy = Y(v); if (st) g.lineTo(xx, yy); else { g.moveTo(xx, yy); st = true; } });
    g.stroke();
    // marcas fuera de escala en el borde
    let lastTri = -1e9;                                          // como máximo una marca cada 14 px
    H2.forEach(s => { const v = s.v[e.key]; if (v === undefined || !isFinite(v) || !(over(v) || under(v))) return; const xx = X(s.t); if (xx - lastTri < 14) return; lastTri = xx; if (over(v)) vzTri(g, xx, top - 4, true, ink.bad); else vzTri(g, xx, bot + 4, false, ink.bad); });
    const last = [...H2].reverse().find(s => s.v[e.key] !== undefined && isFinite(s.v[e.key])); if (last) vzDot(g, X(last.t), Y(last.v[e.key]), col, ring, 3);
    g.restore();
    const sk = hi >= 0 ? vzNear(H2, hi, e.key) : null;
    if (sk && isFinite(sk.v[e.key])) vzDot(g, X(sk.t), Y(sk.v[e.key]), col, ring, 4);
    if (hi >= 0) {
      const s = sk || H2[hi], v = s.v[e.key], sent = s.g ? s.g[e.key] : null, err = v === undefined ? null : plcErrPct(e, v, sent);
      const bad = v !== undefined && isFinite(v) && (over(v) || under(v));
      let sub = sent != null ? `${L('generador', 'generator')} ${fmt(sent, 2)} ${escapeHtml(unit)}${err != null ? ` · ${fmtErr(err)} % FS` : ''}` : '';
      if (bad) sub = `<em>${L('fuera de escala', 'out of scale')} (${fmt(lo0, dec)}–${fmt(hi0, dec)} ${escapeHtml(unit)})</em>${sub ? ' · ' + sub : ''}`;
      rows.push(vzRow(col, v === undefined || !isFinite(v) ? '—' : `${fmt(v, dec)} ${escapeHtml(unit)}`, `${e.name} · ${plcName(e)}`, sub));
    }
    y += LH;
  });
  C.forEach(({ e, k }) => {
    const col = seriesColor(k), cur = PLC.vals[e.key];
    g.textAlign = 'left'; g.font = `600 12px ${ink.ui}`; g.fillStyle = ink.text; g.fillText(e.name, pad.l, y + 11);
    const nw = g.measureText(e.name).width;
    g.font = `500 10.5px ${ink.mono}`; g.fillStyle = ink.muted; g.fillText(plcName(e), pad.l + nw + 8, y + 11);
    g.fillStyle = col; g.fillRect(pad.l - 12, y + 3, 4, 10);
    g.textAlign = 'right'; g.font = `700 12px ${ink.mono}`; const on = cur && (e.latch ? cur.eng : cur.raw); g.fillStyle = on ? col : ink.muted; g.fillText(cur ? (on ? 'ON' : 'OFF') + (e.latch ? L(' · enclavado', ' · latched') : '') : '—', pad.l + W, y + 11);
    const sy = y + 17;
    g.fillStyle = ink.line; g.fillRect(pad.l, sy + 5, W, 1);
    const P = H2.filter(s => s.v[e.key] !== undefined);
    P.forEach((s, i) => {
      if (!s.v[e.key]) return;
      const x0 = Math.max(pad.l, X(s.t)), x1 = Math.min(pad.l + W, X(i + 1 < P.length ? P[i + 1].t : tNow));
      if (x1 > x0) { g.fillStyle = col; g.fillRect(x0, sy, Math.max(2, x1 - x0), 10); }
    });
    if (hi >= 0) { const sk = vzNear(H2, hi, e.key), v = sk ? sk.v[e.key] : undefined, ed = PLC.edges[e.key]; rows.push(vzRow(col, v === undefined ? '—' : v ? 'ON' : 'OFF', `${e.name} · ${plcName(e)}`, ed ? `${ed.n} ${L('pulsos', 'presses')}` : '')); }
    y += CH;
  });
  // eje de tiempo
  const sec = PLC_VIEW.win, stp = sec <= 30 ? 5 : sec <= 60 ? 15 : 60;
  g.textAlign = 'center'; g.font = `500 10px ${ink.mono}`; g.fillStyle = ink.muted;
  for (let s = 0; s <= sec; s += stp) {
    const x = pad.l + W * (1 - s / sec);
    g.fillText(s === 0 ? (PLC_VIEW.paused ? L('pausa', 'paused') : L('ahora', 'now')) : sec >= 120 ? `-${s / 60} min` : `-${s} s`, Math.min(Math.max(x, pad.l + 14), pad.l + W - 14), h - 6);
  }
  // cruz + tooltip con todas las señales
  if (hi >= 0) {
    const s = H2[hi], x = Math.round(X(s.t)) + 0.5;
    g.strokeStyle = ink.muted; g.lineWidth = 1; g.beginPath(); g.moveTo(x, 4); g.lineTo(x, h - AX); g.stroke();
    tipShow(cv._cx, cv._cy, `<div class="vt-h">${vzAgo((tNow - s.t) / 1000)}${PLC_VIEW.paused ? ' · ' + L('en pausa', 'paused') : ''}</div>${rows.join('')}`);
  }
}
function plcCsv() {
  if (!PLC.hist.length) { toast(L('Aún no hay lecturas para exportar', 'No readings to export yet'), 'warn'); return; }
  const keys = PLC.map.map(e => e.key), t0 = PLC.hist[0].t, wall = Date.now() - performance.now();
  const head = ['fecha_hora', 't_s', ...PLC.map.map(e => `${plcName(e)} ${e.name}${isCoil(e) ? '' : ' (' + plcUnit(e) + ')'}`), ...PLC.map.filter(e => e.link && !isCoil(e)).map(e => `generador ${plcName(e)} (${e.unit})`)];
  const q = v => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [head.map(q).join(',')].concat(PLC.hist.map(s => [new Date(wall + s.t).toISOString(), fmt((s.t - t0) / 1000, 2), ...keys.map(k => (s.v[k] === undefined ? '' : s.v[k])), ...PLC.map.filter(e => e.link && !isCoil(e)).map(e => (s.g && s.g[e.key] != null ? fmt(s.g[e.key], 3) : ''))].join(',')));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  a.download = 'lecturas_plc.csv'; document.body.appendChild(a); a.click(); a.remove();
}
function renderPlcViz() {
  const bar = $('#plcVizBar'); if (!bar) return;
  $$('#plcWin button').forEach(b => b.classList.toggle('on', +b.dataset.w === PLC_VIEW.win));
  $('#plcPause').textContent = PLC_VIEW.paused ? L('Reanudar', 'Resume') : L('Pausar', 'Pause');
  $('#plcPause').classList.toggle('on', PLC_VIEW.paused);
  $('#plcPause').dataset.tip = L('Congela la gráfica para revisarla con el cursor; las lecturas siguen guardándose.', 'Freezes the chart to inspect it with the cursor; readings keep being stored.');
  $('#plcCsv').dataset.tip = L('Descarga las lecturas de los últimos 5 min (PLC y generador) en CSV.', 'Downloads the last 5 min of readings (PLC and generator) as CSV.');
  $('#plcLegS').textContent = L('PLC', 'PLC'); $('#plcLegG').textContent = L('Generador', 'Generator');
  $('#plcLeg').dataset.tip = L('Línea continua: lo que lee el PLC. Punteada: lo que manda el generador a esa entrada. ▲▼ en rojo: lectura fuera de la escala del mapa.', 'Solid line: what the PLC reads. Dashed: what the generator sends to that input. Red ▲▼: reading outside the map scale.');
}
function buildViz() {
  $$('#plcWin button').forEach(b => b.addEventListener('click', () => { PLC_VIEW.win = +b.dataset.w; store.set('plc_view', { win: PLC_VIEW.win }); renderPlcViz(); }));
  $('#plcPause').addEventListener('click', () => { PLC_VIEW.paused = !PLC_VIEW.paused; PLC_VIEW.tFreeze = performance.now(); renderPlcViz(); });
  $('#plcCsv').addEventListener('click', plcCsv);
  renderPlcViz();
  // los colores de las series siguen al tema
  new MutationObserver(() => { renderPlcRows(); renderPlcVals(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

/* =====================================================================
   Rutina · vista previa interactiva
   ===================================================================== */
function drawMini() {
  const cv = $('#rtMini'); if (!cv) return;
  vzHover(cv);
  const c = vzCanvas(cv); if (!c) return;
  const { g, w, h } = c, ink = vzInk(), ring = ink.panel;
  const run = LAB.run, plan = run ? run.plan : LAB.rtPlan, p = LAB.prof;
  const pad = { l: 50, r: 12, t: 12, b: 24 }, W = w - pad.l - pad.r, H = h - pad.t - pad.b;
  const span = p.max - p.min, lo = p.min - span * 0.08, hiV = p.max + span * 0.08, Y = r => pad.t + H * (1 - (r - lo) / (hiV - lo));
  const u = unitOf(p);
  // banda de la salida y eje Y
  g.fillStyle = vzLight() ? 'rgba(37,125,224,.06)' : 'rgba(51,140,237,.07)'; g.fillRect(pad.l, Y(p.max), W, Y(p.min) - Y(p.max));
  const stepY = vzNice(span / 1000, 4) * 1000;
  g.strokeStyle = ink.line; g.lineWidth = 1; g.font = `500 10px ${ink.mono}`; g.fillStyle = ink.muted; g.textAlign = 'right';
  for (let v = Math.ceil(p.min / stepY) * stepY; v <= p.max + 1; v += stepY) { const yy = Math.round(Y(v)) + 0.5; g.beginPath(); g.moveTo(pad.l, yy); g.lineTo(pad.l + W, yy); g.stroke(); g.fillText(`${fmt(v / 1000, (stepY / 1000) % 1 ? (((stepY / 100) % 1) ? 2 : 1) : 0)} ${u}`, pad.l - 7, yy + 3.5); }
  if (!plan) { g.textAlign = 'center'; g.font = `500 11px ${ink.ui}`; g.fillText(L('Corrige los datos de la rutina para ver la vista previa', 'Fix the routine values to see the preview'), pad.l + W / 2, pad.t + H / 2); return; }
  const s = plan.steps, n = s.length, dw = plan.dwell_ms / 1000, tot = n * dw, X = t => pad.l + W * t / tot;
  // eje X en segundos
  const stX = vzNice(tot, 6); g.textAlign = 'center';
  for (let t = 0; t <= tot + 1e-6; t += stX) g.fillText(t >= 120 ? `${fmt(t / 60, 1)} min` : `${fmt(t, t % 1 ? 1 : 0)} s`, Math.min(Math.max(X(t), pad.l + 10), pad.l + W - 12), h - 7);
  // progreso
  let cur = -1, frac = 0;
  if (run) { const left = run.paused ? run.remain : Math.max(0, run.tNext - now()); cur = run.i; frac = clamp((run.i + 1 - left / plan.dwell_ms) / n, 0, 1); }
  // paso bajo el cursor (o el resaltado desde los chips)
  let hk = cv._hiStep != null ? cv._hiStep : -1;
  if (cv._hx != null && cv._hx >= pad.l && cv._hx <= pad.l + W) hk = clamp(Math.floor((cv._hx - pad.l) / W * n), 0, n - 1);
  if (hk >= 0) { g.fillStyle = vzLight() ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.06)'; g.fillRect(X(hk * dw), pad.t, X((hk + 1) * dw) - X(hk * dw), H); }
  const col = seriesColor(0);
  const path = (from, to) => { g.beginPath(); for (let k = from; k <= to; k++) { const x0 = X(k * dw), x1 = X((k + 1) * dw), yy = Y(s[k]); if (k === from) g.moveTo(x0, yy); else g.lineTo(x0, yy); g.lineTo(x1, yy); } g.stroke(); };
  g.lineWidth = 2; g.lineJoin = 'round';
  if (run) {
    g.strokeStyle = col; g.globalAlpha = 0.35; path(0, n - 1); g.globalAlpha = 1;
    g.save(); g.beginPath(); g.rect(pad.l, 0, W * frac, h); g.clip(); g.strokeStyle = col; path(0, n - 1); g.restore();
  } else { g.strokeStyle = col; path(0, n - 1); }
  s.forEach((r, k) => { if (n <= 60 || k === hk || k === cur) vzDot(g, X(k * dw), Y(r), k === cur ? ink.cu : col, ring, k === hk || k === cur ? 4.5 : 2.5); });
  if (run) {
    const x = Math.round(pad.l + W * frac) + 0.5;
    g.strokeStyle = ink.cu; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, pad.t); g.lineTo(x, pad.t + H); g.stroke();
  }
  if (hk >= 0 && cv._hx != null) {
    const r = s[hk], state = !run ? '' : hk < cur ? L('completado', 'done') : hk === cur ? (run.paused ? L('en pausa', 'paused') : L('en curso', 'running')) : L('pendiente', 'pending');
    tipShow(cv._cx, cv._cy, `<div class="vt-h">${L('Paso', 'Step')} ${hk + 1} ${L('de', 'of')} ${n}${state ? ' · ' + state : ''}</div>`
      + vzRow(col, `${fmt(rawToEng(p, r), 2)} ${u}`, `${fmt(pctOf(p, r), 0)} % ${L('de la salida', 'of the output')} ${p.label}`)
      + `<div class="vt-s">${L('de', 'from')} ${fmt(hk * dw, 1)} s ${L('a', 'to')} ${fmt((hk + 1) * dw, 1)} s · ${L('dura', 'lasts')} ${fmt(dw, 1)} s</div>`);
  }
}
function rtSummaryHtml(plan) {
  const p = LAB.prof, s = plan.steps, dw = plan.dwell_ms / 1000, tot = s.length * dw, u = unitOf(p);
  const tile = (lab, val, tip, sub) => `<div class="rt-stat" tabindex="0" data-tip="${escAttr(tip)}"><small>${lab}</small><b>${val}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
  const mn = Math.min(...s), mx = Math.max(...s);
  return `<div class="rt-stats">
    ${tile(L('Pasos', 'Steps'), s.length, L('Número de valores que recorre la rutina.', 'Number of values the routine goes through.'))}
    ${tile(L('Duración', 'Duration'), `${fmt(tot, 1)} s`, L(`Pasos × tiempo entre saltos (${fmt(dw, 1)} s).`, `Steps × dwell time (${fmt(dw, 1)} s).`), plan.loop ? L('bucle', 'loop') : L('ciclo único', 'single cycle'))}
    ${tile(L('Recorrido', 'Span'), `${fmt(rawToEng(p, s[0]), 2)} → ${fmt(rawToEng(p, s[s.length - 1]), 2)} ${u}`, L(`Mínimo ${fmt(rawToEng(p, mn), 2)} ${u} · máximo ${fmt(rawToEng(p, mx), 2)} ${u}.`, `Minimum ${fmt(rawToEng(p, mn), 2)} ${u} · maximum ${fmt(rawToEng(p, mx), 2)} ${u}.`))}
    ${tile(L('Salida', 'Output'), p.label, L('Salida del generador que mueve la rutina; se cambia en el Comandante de seguridad o por voz.', 'Generator output the routine drives; change it in the Safety commander or by voice.'))}
  </div>
  <div class="rt-steps" id="rtSteps">${s.map((r, k) => `<span class="rt-st" tabindex="0" data-k="${k}" data-tip="${escAttr(L(`Paso ${k + 1}: ${fmt(rawToEng(p, r), 2)} ${u} (${fmt(pctOf(p, r), 0)} %) · de ${fmt(k * dw, 1)} a ${fmt((k + 1) * dw, 1)} s`, `Step ${k + 1}: ${fmt(rawToEng(p, r), 2)} ${u} (${fmt(pctOf(p, r), 0)} %) · from ${fmt(k * dw, 1)} to ${fmt((k + 1) * dw, 1)} s`))}">${fmt(rawToEng(p, r), 2)}</span>`).join('')}<em>${u}</em></div>`;
}
function rtChips() {
  const r = LAB.run;
  $$('#rtSteps .rt-st').forEach(el => { const k = +el.dataset.k; el.classList.toggle('done', !!r && k < r.i); el.classList.toggle('cur', !!r && k === r.i); });
}
function bindRtChips() {
  const cv = $('#rtMini');
  $$('#rtSteps .rt-st').forEach(el => {
    el.addEventListener('pointerenter', () => { cv._hiStep = +el.dataset.k; });
    el.addEventListener('pointerleave', () => { cv._hiStep = null; });
    el.addEventListener('focus', () => { cv._hiStep = +el.dataset.k; });
    el.addEventListener('blur', () => { cv._hiStep = null; });
  });
  rtChips();
}

/* =====================================================================
   Señal en vivo · cruz con valores
   ===================================================================== */
function liveHover(cv, g, ctx) {
  const { pad, W, H, X, Y, H2, p, ink } = ctx;
  if (cv._hx == null || cv._hx < pad.l - 6 || cv._hx > pad.l + W + 6 || H2.length < 2) return;
  const tNow = now(), th = tNow - (1 - (cv._hx - pad.l) / W) * 60000;
  let best = Infinity, s = null; H2.forEach(x => { const d = Math.abs(x.t - th); if (d < best) { best = d; s = x; } });
  if (!s) return;
  const x = Math.round(X(s.t)) + 0.5;
  g.strokeStyle = ink.muted; g.lineWidth = 1; g.beginPath(); g.moveTo(x, pad.t); g.lineTo(x, pad.t + H); g.stroke();
  vzDot(g, X(s.t), Y(s.v), ink.blue, ink.panel, 4);
  if (s.tg != null) vzDot(g, X(s.t), Y(s.tg), ink.cu, ink.panel, 3);
  const u = unitOf(p);
  tipShow(cv._cx, cv._cy, `<div class="vt-h">${vzAgo((tNow - s.t) / 1000)} · ${escapeHtml(stTxt(s.st))}</div>`
    + vzRow(ink.blue, `${fmt(rawToEng(p, s.v), 2)} ${u}`, L('Señal', 'Signal'), `${fmt(pctOf(p, s.v), 1)} % ${L('de', 'of')} ${p.label}`)
    + (s.tg != null ? vzRow(ink.cu, `${fmt(rawToEng(p, s.tg), 2)} ${u}`, L('Objetivo', 'Target'), `${L('diferencia', 'difference')} ${fmt(rawToEng(p, s.v - s.tg), 2)} ${u}`, true) : ''));
}
