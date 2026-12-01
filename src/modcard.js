/* ---------- Canal 4-20 mA (transmisor V→I alimentado por AO3) ---------- */
const MA_PRESETS = [4, 8, 12, 16, 20];
const maPct = ma => (ma - 4) / 16 * 100;
const maOfV = v => modMA(v);
const vOfMA = ma => (ma - S.mod.c) / (S.mod.m || 1);              // voltaje de AO3 que produce esa corriente
function modTargetMA() {                                          // corriente que se está pidiendo (según el valor fijo de AO3)
  const c = S.ch[2];
  return maOfV(c.en ? c.sp : CH[2].safe);
}
function parseMA(s) {
  const t = String(s).trim().replace(',', '.');
  let m;
  if ((m = /^([-+]?(\d+\.?\d*|\.\d+))\s*%$/.exec(t))) return { ma: 4 + 16 * parseFloat(m[1]) / 100, pct: true };
  if ((m = /^([-+]?(\d+\.?\d*|\.\d+))\s*(ma)?$/i.exec(t))) return { ma: parseFloat(m[1]), pct: false };
  return { ma: NaN };
}

function modCardHTML() {
  return `<article class="card ch mod" id="modCard" style="--c:${MODC.color};--cg:${MODC.glow};animation-delay:.36s">
    <header class="ch-head">
      <div class="ch-tag">4-20</div>
      <div class="ch-title"><b>4 – 20 mA</b><span>Transmisor V→I · entrada AO3 (0-5 V) · bornera 4-20 mA → PLC</span></div>
      <span class="badge" id="modSrc">LAZO</span>
    </header>
    <div class="ch-body">
      ${gaugeSVG(MAG)}
      <div class="readout">
        <div class="lbl">Corriente pedida</div>
        <button class="value" id="modVal" type="button" aria-label="Escribir corriente en mA o en %"><span class="num" id="modNum">4.00</span><span class="unit">mA</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg></button>
        <div class="edit" id="modEdit" hidden><input id="modIn" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="4-20 mA o 0-100 %" aria-label="Corriente en mA o porcentaje"><button class="btn primary" id="modOk" type="button">OK</button></div>
        <div class="meta"><b id="modPct">0.0 %</b> del lazo · AO3 = <b id="modV">0.000 V</b></div>
        <div class="state" id="modState"></div>
      </div>
    </div>
    <div class="mbar" id="modBar"><div class="zone"></div><div class="fill" id="modFill"></div></div>
    <div class="mticks"><span>0</span><span>4</span><span>8</span><span>12</span><span>16</span><span>20</span><span>24 mA</span></div>
    <div class="slider-row">
      <button class="step minus" id="modMinus" type="button" aria-label="Bajar 0.1 mA">−</button>
      <input class="slider" id="modSlider" type="range" min="4" max="20" step="0.01" value="4" aria-label="Corriente 4 a 20 mA">
      <button class="step plus" id="modPlus" type="button" aria-label="Subir 0.1 mA">+</button>
    </div>
    <div class="scale pscale"><span>4 mA · 0 %</span><span>12 mA · 50 %</span><span>20 mA · 100 %</span></div>
    <div class="chips" id="modChips">${MA_PRESETS.map(v => `<button class="chip" type="button" data-ma="${v}">${v} mA<small>${maPct(v)} %</small></button>`).join('')}</div>
    <div class="mod-foot"><span>I = <b id="modEq">3.2000 · V + 4.000</b> mA</span><span>Medido en vivo ≈ <b id="modLive">4.00 mA</b></span><button class="btn sm" id="modCal" type="button">Calibrar transmisor</button></div>
    <div class="meta" style="position:relative;z-index:1;margin-top:8px">La corriente se fija moviendo AO3 con tu calibración <b>I = m·V + c</b>. Escribe <b>12</b> (mA) o <b>50%</b>. Compruébala con el multímetro en serie con el lazo.</div>
  </article>`;
}

const modCache = {};
const setTxt = (id, v) => { if (modCache[id] !== v) { modCache[id] = v; const el = document.getElementById(id); if (el) el.textContent = v; } };
function renderMod(bump) {
  const el = $('#modCard'); if (!el) return;
  const c = S.ch[2], ma = modTargetMA(), f = modFault(ma);
  const txt = fmt(ma, 2);
  const num = $('#modNum');
  if (num.textContent !== txt) { num.textContent = txt; if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } }
  setTxt('modPct', f ? 'fuera' : fmt(clamp(maPct(ma), 0, 100), 1) + ' %');
  setTxt('modV', fmt(c.en ? c.sp : CH[2].safe, 3) + ' V');
  setTxt('modEq', `${S.mod.m.toFixed(4)} · V ${S.mod.c >= 0 ? '+' : '−'} ${Math.abs(S.mod.c).toFixed(3)}`);
  const slider = $('#modSlider'), sv = clamp(ma, 4, 20);
  if (document.activeElement !== slider || !canSend()) slider.value = sv;
  slider.style.setProperty('--p', ((sv - 4) / 16 * 100) + '%');
  $$('#modChips .chip').forEach(b => b.classList.toggle('on', !c.raw && Math.abs(+b.dataset.ma - ma) < 0.006));
  let st = !c.en ? '<span class="badge offb">AO3 APAGADA → lazo en mínimo</span>'
    : f === 'low' ? '<span class="badge badb">BAJO 4 mA · revisa el lazo</span>'
    : f === 'high' ? '<span class="badge badb">SOBRE 20 mA</span>' : '<span class="badge okb">LAZO VÁLIDO</span>';
  if (S.mod.m !== 3.2 || S.mod.c !== 4) st += '<span class="badge">CALIBRADO</span>';
  if (modCache.st !== st) { modCache.st = st; $('#modState').innerHTML = st; }
}
function updateModule() {
  const v = S.ch[2].out, ma = modMA(v), f = modFault(ma);
  setTxt('modLive', fmt(ma, 2) + ' mA');
  const w = (clamp(ma / 24, 0, 1) * 100).toFixed(1) + '%';
  if (modCache.w !== w) { modCache.w = w; $('#modFill').style.width = w; }
  if (modCache.bad !== !!f) { modCache.bad = !!f; $('#modBar').classList.toggle('bad', !!f); }
  const card = $('#modCard'), a = angOf(ma, MAG.gmax).toFixed(1), gt = fmt(ma, 2) + ' mA';
  if (modCache.ga !== a) { modCache.ga = a; card.querySelector('.needle').setAttribute('transform', `rotate(${a} 100 100)`); card.querySelector('.g-fill').setAttribute('stroke-dasharray', (clamp(ma / MAG.gmax, 0, 1) * 100).toFixed(2) + ' 100'); }
  if (modCache.gt !== gt) { modCache.gt = gt; card.querySelector('.g-val').textContent = gt; }
  const el = document.querySelector('#ch2 .ma'), t = fmt(ma, 2) + ' mA';
  if (el && modCache.ma3 !== t) { modCache.ma3 = t; el.textContent = t; }
}

function setMA(ma, src) {
  if (!canSend()) { toast('Conéctate a la ESP32 o activa el modo demo', 'warn'); renderMod(); return; }
  ma = clamp(ma, 4, 20);
  let v = vOfMA(ma);
  if (v < -0.0005 || v > CH[2].max + 0.0005) {
    v = clamp(v, CH[2].min, CH[2].max);
    toast(`Con la calibración actual, ${fmt(ma, 2)} mA pide AO3 fuera de 0-5 V. Se limitó a ${fmt(maOfV(v), 2)} mA.`, 'warn', 4200);
  }
  const c = S.ch[2];
  if (!c.en) { c.en = true; send('E3=1', 'E3'); renderCh(2); }
  setSP(2, v, src);
  renderMod(src !== 'slider');
}
function openModEditor() {
  if (!canSend()) { toast('Conéctate a la ESP32 o activa el modo demo', 'warn'); return; }
  const inp = $('#modIn');
  $('#modVal').hidden = true; $('#modEdit').hidden = false;
  inp.value = fmt(modTargetMA(), 2); inp.focus(); inp.select();
}
function closeModEditor(apply, soft) {
  const box = $('#modEdit'), inp = $('#modIn');
  if (box.hidden) return true;
  if (apply) {
    const r = parseMA(inp.value);
    if (!isFinite(r.ma) || r.ma < 4 - 1e-9 || r.ma > 20 + 1e-9) {
      toast('Fuera de rango: escribe de 4 a 20 mA, o de 0 a 100 %', 'bad');
      if (!soft) { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); inp.focus(); return false; }
    } else setMA(r.ma, 'edit');
  }
  box.hidden = true; $('#modVal').hidden = false;
  return true;
}
function bindModCard() {
  const card = $('#modCard');
  card.addEventListener('pointerdown', () => selectChannel(3, false, true));
  $('#modCal').addEventListener('click', () => {
    if (cal.phase) { toast('Termina o cancela la medición actual', 'warn'); return; }
    cal.i = 3; $('#fitbox').hidden = true; renderCal();
    $('#calCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  const slider = $('#modSlider');
  slider.addEventListener('input', () => {
    if (!canSend()) { renderMod(); return; }
    slider.style.setProperty('--p', ((+slider.value - 4) / 16 * 100) + '%');
    setMA(+slider.value, 'slider');
  });
  holdRepeat($('#modMinus'), () => setMA(Math.round((modTargetMA() - 0.1) * 100) / 100, 'step'));
  holdRepeat($('#modPlus'), () => setMA(Math.round((modTargetMA() + 0.1) * 100) / 100, 'step'));
  $$('#modChips .chip').forEach(b => b.addEventListener('click', () => setMA(+b.dataset.ma, 'preset')));
  $('#modVal').addEventListener('click', openModEditor);
  const inp = $('#modIn');
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); closeModEditor(true, false); }
    if (e.key === 'Escape') closeModEditor(false);
  });
  inp.addEventListener('blur', () => setTimeout(() => closeModEditor(true, true), 150));
  $('#modOk').addEventListener('pointerdown', e => { e.preventDefault(); closeModEditor(true, false); });
  renderMod();
}
