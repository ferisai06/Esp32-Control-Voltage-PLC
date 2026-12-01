// Botones físicos (X0/X1) con pulsos breves y enclavamiento, temperatura del NTC (fórmula del VI de LabVIEW) y calibración
// (por voz, guiada con multímetro y automática con el PLC).
// Sin visor 3D: el WebGL por software de un navegador sin GPU frena el hilo principal y falsea los tiempos.
process.env.NO3D = process.env.NO3D || '1';
const T = require('./_util'), mock = require('./_serial_mock');
// fórmula del VI de LabVIEW: T = 1 / (0.003354 + ln(D1110 / (2000 − D1110)) / 3950) − 273.15
const labview = d => 1 / (0.003354 + Math.log(d / (2000 - d)) / 3950) - 273.15;
(async () => {
  const b = await T.launch();
  // ---------------- entradas X y NTC por USB / serie (PLC en RTU, D1110 = 800)
  let p = await T.page(b, { init: { fn: mock, arg: { cfg: { transport: 'serial', mode: 'rtu', baud: 9600, fmt: '8E1', unit: 1, poll: 500 }, mode: 'rtu', dataBits: 8, parity: 'even', values: { 39772: 5000, 5206: 800 } } } });
  await p.click('#plcConn'); await p.waitForTimeout(1500);
  for (let k = 0; k < 3; k++) { await p.evaluate(() => { __bits[1025] = 1; setTimeout(() => { __bits[1025] = 0; }, 200); }); await p.waitForTimeout(700); }
  await p.evaluate(() => { __bits[1024] = 1; setTimeout(() => { __bits[1024] = 0; }, 250); }); await p.waitForTimeout(900);
  const x1 = await T.txt(p, '#plcRows .plc-row[data-k="x1"]'), x0 = await T.txt(p, '#plcRows .plc-row[data-k="x0"]');
  T.check('Arranque (X1): 3 pulsos de 200 ms detectados', /pulsado 3 veces/.test(x1), x1);
  T.check('Paro (X0): pulso de 250 ms detectado', /pulsado 1 vez/.test(x0), x0);
  T.check('enclavamiento: el último pulso (Paro) queda ON y apaga Arranque, con los botones ya sueltos', /Paro X0 · 1024 · 0x400 ON/.test(x0) && /Arranque X1 · 1025 · 0x401 OFF/.test(x1) && /enclavado · botón suelto/.test(x0), x0 + ' || ' + x1);
  await p.evaluate(() => { __bits[1025] = 1; setTimeout(() => { __bits[1025] = 0; }, 200); }); await p.waitForTimeout(800);
  T.check('pulso de Arranque: Arranque queda ON y Paro se desenclava', await T.txt(p, '#plcRows .plc-row[data-k="x1"] .pv') === 'ON' && await T.txt(p, '#plcRows .plc-row[data-k="x0"] .pv') === 'OFF');
  const t = parseFloat(await T.txt(p, '#plcRows .plc-row[data-k="ntc"] .pv'));
  T.check(`NTC en D1110 = 800 → igual que la fórmula del VI (${labview(800).toFixed(2)} °C)`, Math.abs(t - labview(800)) < 0.06, t);
  await p.evaluate(() => { document.querySelector('.plc-mapbox').open = true; });
  await p.fill('.pm-ntc input[data-n="beta"]', '3435'); await p.press('.pm-ntc input[data-n="beta"]', 'Tab'); await p.waitForTimeout(1200);
  const t2 = parseFloat(await T.txt(p, '#plcRows .plc-row[data-k="ntc"] .pv'));
  T.check('cambiar β en el mapa recalcula la temperatura', Math.abs(t2 - t) > 0.05, `${t} → ${t2}`);
  const say0 = async q => { await p.fill('#aiText', q); await p.press('#aiText', 'Enter'); await p.waitForTimeout(700); return T.txt(p, '#aiConfirm'); };
  await p.click('#btnDemo'); await p.click('#labRearm');            // fuera de PARO TOTAL para que el validador llegue a revisar el mapa
  T.check('«activa X1» → E_PLC_RO (entrada física)', /E_PLC_RO/.test(await say0('activa X1')));
  const tc = await say0('corrige la temperatura para que coincida, la temperatura real es 36 grados');
  T.check('«corrige la temperatura para que…» no dispara PARO y propone solo un ajuste del NTC', await p.evaluate(() => document.body.dataset.lab) === 'IDLE' && /ajuste fino del NTC/.test(tc) && /Guardar ajuste de temperatura/.test(tc), tc.slice(0, 160));
  await p.click('#cfOk'); await p.waitForTimeout(1200);
  T.check('ajuste del NTC guardado: la fila marca la temperatura real (36 °C)', Math.abs(parseFloat(await T.txt(p, '#plcRows .plc-row[data-k="ntc"] .pv')) - 36) < 0.15);
  T.check('«para» sola sí es PARO TOTAL', await (async () => { await say0('para'); return p.evaluate(() => document.body.dataset.lab); })() === 'SAFE_STOP');
  await p.close();
  // ---------------- calibración (modo demo: la ESP32 virtual tiene error de ganancia y desfase reales)
  p = await T.page(b);
  const say = async q => { await p.fill('#aiText', q); await p.press('#aiText', 'Enter'); await p.waitForTimeout(700); return T.txt(p, '#aiConfirm'); };
  await p.click('#btnDemo'); await p.click('#labRearm');
  await p.click('#plcTx button[data-t="sim"]'); await p.click('#plcConn'); await p.waitForTimeout(1200);
  let c = await say('calibra la salida de 0 a 10');
  T.check('«calibra la salida» sin decir cómo → elegir: con el PLC o con el multímetro', /Con lo que mide el PLC/.test(c) && /Con mi multímetro/.test(c), c.slice(0, 200));
  await say('con el multímetro');
  T.check('guiada: la app pone el primer punto y espera el valor (EJECUTANDO)', /1\/3/.test(await T.txt(p, '#aiConfirm')) && await p.evaluate(() => document.body.dataset.lab) === 'RUNNING');
  await say('marca 1.98'); await say('4.97 volts'); await p.fill('#gcalIn', '7.96'); await p.press('#gcalIn', 'Enter'); await p.waitForTimeout(800);
  c = await T.txt(p, '#aiConfirm');
  T.check('guiada: 3 valores dictados → recta a = 0.9967, b = −0.013 y vuelve a LISTO', /a 0\.9967 · b -0\.013/.test(c) && await p.evaluate(() => document.body.dataset.lab) === 'IDLE', c.slice(0, 160));
  T.check('guiada: mandó 2, 5 y 8 V sin corrección y restauró la salida', /R1=2000 \| → R1=5000 \| → R1=8000/.test(await p.evaluate(() => [...document.querySelectorAll('#log .tx')].map(e => e.textContent).join(' | '))));
  await p.click('#cfNo');
  c = await say('pedí 5 volts en la salida de 0 a 10 y el multímetro marca 4.87');
  T.check('voz, 1 punto: solo desfase (b = −0.130 V)', /a 1\.0000 · b -0\.130/.test(c) && /Guardar calibración/.test(c), c.slice(0, 200));
  c = await say('calibra la salida de 0 a 10: a 2 volts mide 1.95 y a 8 volts mide 7.82');
  T.check('voz, 2 puntos: recta a = 0.9783, b = −0.007', /a 0\.9783 · b -0\.007/.test(c), c.slice(0, 200));
  c = await say('calibra: pedí 5 volts y marca 9');
  T.check('corrección imposible → E_CAL_RANGE', /E_CAL_RANGE/.test(c));
  c = await say('calibra la de corriente con el PLC');
  T.check('4–20 mA con amp4_20 en mA enteros → E_CAL_RES (resolución insuficiente)', /E_CAL_RES/.test(c));
  await p.evaluate(() => document.querySelector('#ch0 .chip[data-v="5"]')?.click()); await p.waitForTimeout(1500);
  const before = parseFloat(await T.txt(p, '#plcRows .plc-row[data-k="v1"] .pv'));
  c = await say('calibra la salida de 0 a 10 con el PLC');
  T.check('«calibra … con el PLC» → plan de 5 puntos que pide confirmación', /5 puntos/.test(c) && /Iniciar calibración automática/.test(c), c.slice(0, 160));
  await p.click('#cfOk'); await p.waitForTimeout(1500);
  T.check('durante la calibración el estado es EJECUTANDO', await p.evaluate(() => document.body.dataset.lab) === 'RUNNING');
  await p.waitForFunction(() => /Guardar calibración/.test(document.querySelector('#aiConfirm').textContent), null, { timeout: 60000 }).catch(() => {});
  c = await T.txt(p, '#aiConfirm');
  const m = c.match(/a (\d\.\d{4}) · b (-?\d\.\d{3})/);
  T.check('calibración automática: ganancia ≈ 1.011 (error simulado) y vuelve a LISTO', m && Math.abs(+m[1] - 1.011) < 0.01 && await p.evaluate(() => document.body.dataset.lab) === 'IDLE', m ? m[0] : c.slice(0, 200));
  await p.click('#cfOk'); await p.waitForTimeout(800);
  T.check('al confirmar se envía C1=a,b a la ESP32', /C1=1\.0\d+,/.test(await p.evaluate(() => [...document.querySelectorAll('#log .tx')].slice(-3).map(e => e.textContent).join(' '))));
  await p.evaluate(() => document.querySelector('#ch0 .chip[data-v="7.5"]')?.click()); await p.waitForTimeout(2500);
  const after = parseFloat(await T.txt(p, '#plcRows .plc-row[data-k="v1"] .pv'));
  T.check('después de calibrar, el PLC lee lo que manda el generador (7.50 V ± 0.02)', Math.abs(after - 7.5) < 0.02, `antes 5.00 → ${before} · después 7.50 → ${after}`);
  await say('calibra la salida de 0 a 10 con el PLC'); await p.click('#cfOk'); await p.waitForTimeout(2500);
  await p.click('#estop'); await p.waitForTimeout(800);
  T.check('PARO durante la calibración la cancela y deja PARO TOTAL', await p.evaluate(() => document.body.dataset.lab) === 'SAFE_STOP' && !/Guardar calibración/.test(await T.txt(p, '#aiConfirm')));
  T.check('sin errores de JavaScript', !p.errors.length, p.errors.join(' | '));
  await b.close(); T.done();
})();
