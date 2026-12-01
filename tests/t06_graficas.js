// Gráficas interactivas: carriles del PLC, tooltips, sugerencia de escala, señal en vivo y rutina.
// Reproduce el caso real: el PLC manda voltaje1/voltaje2 en milésimas (8925, 3300) con RAW MAX = 10.
const T = require('./_util'), mock = require('./_serial_mock'), path = require('path');
// mapa con RAW 0–10 en D7004/D7005 (como antes de saber que el PLC manda mV) para probar «Escala ×1000»
const OLD = [
  { key: 'v1', name: 'Voltaje 1 · CH0', area: 'D', index: 7004, rmin: 0, rmax: 10, emin: 0, emax: 10, unit: 'V', write: false, link: 'v10' },
  { key: 'v2', name: 'Voltaje 2 · CH1', area: 'D', index: 7005, rmin: 0, rmax: 10, emin: 0, emax: 10, unit: 'V', write: false, link: 'v45' },
  { key: 'ma', name: 'Corriente 4-20 mA', area: 'D', index: 7003, rmin: 4, rmax: 20, emin: 4, emax: 20, unit: 'mA', write: false, link: 'ma' },
  { key: 'm0', name: 'Aux', area: 'M', index: 0, write: true, link: '' },
  { key: 'x1', name: 'Arranque', area: 'X', index: 1, write: false, link: '' },
  { key: 'x0', name: 'Paro', area: 'X', index: 0, write: false, link: '' },
  { key: 'm2', name: 'Paro_MODBUS', area: 'M', index: 2, write: true, link: '' },
];
const initOld = { fn: o => { (new Function('return ' + o.mock))()(o.arg); localStorage.setItem('plcsl:plc_map', JSON.stringify(o.map)); localStorage.setItem('plcsl:plc_map_v', '4'); } };
// espera a que el tooltip muestre el texto (las gráficas se redibujan cada ~0.1 s; bajo carga puede tardar más)
const tipWith = (p, re) => p.waitForFunction(r => { const t = document.getElementById('vtip'); return t && !t.hidden && new RegExp(r).test(t.textContent); }, re, { timeout: 3000 }).catch(() => {});
(async () => {
  const b = await T.launch();
  for (const theme of ['dark', 'light']) {
    const p = await T.page(b, { colorScheme: theme, init: { fn: initOld.fn, arg: { mock: mock.toString(), map: OLD, arg: { cfg: { transport: 'serial', mode: 'rtu', baud: 9600, fmt: '8E1', unit: 1, poll: 500 }, mode: 'rtu', dataBits: 8, parity: 'even', values: { 39772: 8925, 39773: 3300, 39771: 12 }, wave: true } } } });
    await p.click('#btnDemo'); await p.click('#labRearm');
    await p.evaluate(() => document.querySelector('#ch0 .chip[data-v="10"]')?.click());
    await p.click('#plcConn'); await p.waitForTimeout(9000);
    await p.evaluate(() => document.querySelector('#plcCard').scrollIntoView({ block: 'center' }));
    const bx = await p.locator('#plcChart').boundingBox();
    await p.mouse.move(bx.x + bx.width * 0.8, bx.y + 60); await tipWith(p, 'Voltaje 1');
    const tip = await T.txt(p, '#vtip');
    T.check(`[${theme}] cruz con tooltip de todas las señales`, /Voltaje 1/.test(tip) && /Corriente/.test(tip) && /Paro/.test(tip), tip);
    T.check(`[${theme}] lectura fuera de escala señalada`, /fuera de escala/.test(tip));
    T.check(`[${theme}] errores absurdos acotados (> +999 %)`, !/\d{4,}\.\d % FS/.test(tip));
    const fix = await p.locator('.plc-fix').allInnerTexts();
    T.check(`[${theme}] sugiere «Escala ×1000» en D7004 y D7005`, fix.length === 2 && fix.every(t => /×1000/.test(t)), fix.join(','));
    await p.screenshot({ path: path.join(T.OUT, `graficas_plc_${theme}.png`), clip: await p.locator('#plcCard').boundingBox() });
    await p.click('#plcRows .plc-row[data-k="v1"] .plc-fix'); await p.click('#plcRows .plc-row[data-k="v2"] .plc-fix'); await p.waitForTimeout(2500);
    const v1 = parseFloat(await T.txt(p, '#plcRows .plc-row[data-k="v1"] .pv'));
    T.check(`[${theme}] tras escalar, D7004 se lee en volts (≈8.9 V)`, v1 > 7 && v1 < 10, v1);
    await p.hover('#plcRows .plc-row[data-k="v1"] .pr-name small'); await tipWith(p, '36864');
    T.check(`[${theme}] texto con información al pasar el cursor`, /36864 \+ \(7004 − 4096\)/.test(await T.txt(p, '#vtip')));
    await p.click('#plcWin button[data-w="30"]'); await p.click('#plcPause');
    T.check(`[${theme}] ventana 30 s y pausa`, /Reanudar/.test(await T.txt(p, '#plcPause')));
    await p.evaluate(() => document.querySelector('#liveCard').scrollIntoView({ block: 'center' }));
    const lb = await p.locator('#liveChart').boundingBox(); await p.mouse.move(lb.x + lb.width * 0.8, lb.y + lb.height / 2); await tipWith(p, 'Señal');
    const lt = await p.evaluate(() => { const t = document.getElementById('vtip'), cv = document.querySelector('#liveChart'), r = cv.getBoundingClientRect(); return `${t.hidden ? 'oculto' : 'visible'} · hx=${cv._hx} · top=${Math.round(r.top)} · ${t.textContent.slice(0, 90)}`; });
    T.check(`[${theme}] señal en vivo con tooltip`, /visible/.test(lt) && /Señal/.test(lt), lt);
    await p.evaluate(() => document.querySelector('#rtCard').scrollIntoView({ block: 'center' }));
    await p.click('#rtRun'); await p.waitForTimeout(3000);
    const rb = await p.locator('#rtMini').boundingBox(); await p.mouse.move(rb.x + rb.width * 0.6, rb.y + rb.height / 2); await tipWith(p, 'Paso');
    T.check(`[${theme}] rutina: tooltip por paso con estado`, /Paso \d+ de \d+/.test(await T.txt(p, '#vtip')), await T.txt(p, '#vtip'));
    T.check(`[${theme}] rutina: chip del paso actual resaltado`, await p.locator('#rtSteps .rt-st.cur').count() === 1);
    await p.screenshot({ path: path.join(T.OUT, `rutina_${theme}.png`), clip: await p.locator('#rtCard').boundingBox() });
    T.check(`[${theme}] sin errores de JavaScript`, !p.errors.length, p.errors.join(' | '));
    await p.close();
  }
  const m = await T.page(b, { device: 'Pixel 7' });
  T.check('celular: sin desplazamiento horizontal', !(await m.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  await b.close(); T.done();
})();
