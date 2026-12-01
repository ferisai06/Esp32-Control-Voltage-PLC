// PLC simulado y vía ESP32 (demo): mapa de ISPSoft, direcciones Modbus, escrituras validadas, voz y diagnóstico.
const T = require('./_util');
(async () => {
  const b = await T.launch();
  // mapa guardado por la versión anterior (v2: M1 Arranque, M2 Paro) con D7004 ya escalado ×1000 por el usuario
  const v2 = [{ key: 'v1', name: 'Voltaje 1 · CH0', area: 'D', index: 7004, rmin: 0, rmax: 10000, emin: 0, emax: 10, unit: 'V', write: false, link: 'v10' },
    { key: 'm1', name: 'Arranque', area: 'M', index: 1, write: true }, { key: 'm2', name: 'Paro', area: 'M', index: 2, write: true }];
  const p = await T.page(b, { init: { fn: m => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.setItem('plcsl:plc_map', JSON.stringify(m)); localStorage.setItem('plcsl:plc_map_v', '2'); } }, arg: v2 } });
  const names = await p.evaluate(() => [...document.querySelectorAll('#plcRows .plc-row .pr-name')].map(r => r.textContent.replace(/\s+/g, ' ').trim()));
  T.check('mapa = programa actual de ISPSoft (8 filas: D7004, D7005, D7003, M0, X1, X0, M2 y el NTC)', names.length === 8 && /D1110/.test(names[7]) && /D7004/.test(names[0]) && /D7005/.test(names[1]) && /D7003/.test(names[2]) && /M0/.test(names[3]) && /Arranque\s*X1/.test(names[4]) && /Paro\s*X0/.test(names[5]) && /Paro_MODBUS\s*M2/.test(names[6]), names.join(' | '));
  T.check('X0 y X1 son de solo lectura (FC02, 1024 y 1025) y M2 se puede escribir', /X1 · 1025/.test(names[4]) && !/escritura/.test(names[4]) && /X0 · 1024/.test(names[5]) && /M2 · 2050 · 0x802 · escritura/.test(names[6]));
  T.check('al actualizar desde la v2 se conserva la escala ×1000 de D7004', await p.evaluate(() => JSON.parse(localStorage.getItem('plcsl:plc_map')).find(e => e.key === 'v1').rmax) === 10000);
  const addr = async (a, n) => p.evaluate(([a, n]) => { const s = document.querySelector('#plcMap tbody tr [data-f=area]'); s.value = a; s.dispatchEvent(new Event('change')); const i = document.querySelector('#plcMap tbody tr [data-f=index]'); i.value = n; i.dispatchEvent(new Event('change')); return document.querySelector('#plcMap tbody tr .pm-addr').firstChild.textContent; }, [a, n]);
  const exp = [['D', 0, '4096'], ['D', 4095, '8191'], ['D', 4096, '36864'], ['D', 7004, '39772'], ['D', 9999, '42767'], ['M', 0, '2048'], ['M', 1535, '3583'], ['M', 1536, '45056'], ['X', 7, '1031'], ['Y', 10, '1288']];
  for (const [a, n, e] of exp) { const got = await addr(a, n); T.check(`dirección Modbus ${a}${n} = ${e}`, got === e, got); }
  T.check('D10000 se marca fuera de rango', /fuera de rango/.test(await addr('D', 10000)));
  await p.evaluate(() => { window.confirm = () => true; document.querySelector('#plcReset').click(); });
  await p.click('#plcTx button[data-t="sim"]'); await p.click('#plcConn'); await p.waitForTimeout(800);
  T.check('PLC simulado en línea', /En línea/.test(await T.txt(p, '#plcChip')));
  await p.locator('#plcRows .plc-row[data-k="m0"] .track').click(); await p.waitForTimeout(700);
  T.check('escritura de M0 bloqueada en PARO TOTAL', (await T.txt(p, '#plcRows .plc-row[data-k="m0"] .pv')) !== 'ON');
  T.check('entradas X0/X1 leídas por FC02 (en reposo: OFF)', await T.txt(p, '#plcRows .plc-row[data-k="x0"] .pv') === 'OFF' && await T.txt(p, '#plcRows .plc-row[data-k="x1"] .pv') === 'OFF' && !(await p.locator('#plcRows .plc-row[data-k="x1"] .plc-sw').count()));
  await p.click('#btnDemo'); await p.click('#labRearm');
  await p.evaluate(() => document.querySelector('#ch0 .chip[data-v="5"]')?.click()); await p.waitForTimeout(2600);
  T.check('D7004 lee la salida real de AO1 en mV (≈5 V, con el error simulado de la ESP32)', Math.abs(parseFloat(await T.txt(p, '#plcRows .plc-row[data-k="v1"] .pv')) - 5) < 0.1, await T.txt(p, '#plcRows .plc-row[data-k="v1"]'));
  await p.locator('#plcRows .plc-row[data-k="m0"] .track').click(); await p.waitForTimeout(900);
  T.check('escritura manual de M0 Aux (FC05)', await T.txt(p, '#plcRows .plc-row[data-k="m0"] .pv') === 'ON');
  const say = async t => { await p.fill('#aiText', t); await p.press('#aiText', 'Enter'); await p.waitForTimeout(700); return T.txt(p, '#aiConfirm'); };
  const c = await say('activa M2');
  T.check('voz «activa M2» → plan FC05 2050 ← FF00 con confirmación', /FC05/.test(c) && /2050/.test(c) && /FF00/.test(c), c);
  await p.click('#cfOk'); await p.waitForTimeout(900);
  T.check('M2 Paro_MODBUS activada tras confirmar', await T.txt(p, '#plcRows .plc-row[data-k="m2"] .pv') === 'ON');
  const rx = await say('activa X1');
  T.check('X1 (entrada física) no se puede escribir → E_PLC_RO', /E_PLC_RO/.test(rx), rx);
  const ro = await say('escribe 5 en D7004');
  T.check('D7004 es de solo lectura → E_PLC_RO', /E_PLC_RO/.test(ro), ro);
  const d = await say('diagnóstico');
  T.check('diagnóstico local compara PLC contra generador y avisa resolución', /generador/.test(d) && /resolución/.test(d), d);
  await p.click('#plcConn'); await p.click('#plcTx button[data-t="esp32"]'); await p.click('#plcConn');
  await p.waitForFunction(() => [...document.querySelectorAll('#log .rx')].some(e => /MBV,3,39771/.test(e.textContent)), null, { timeout: 8000 }).catch(() => {});
  const log = await p.evaluate(() => [...document.querySelectorAll('#log .tx, #log .rx')].map(e => e.textContent).filter(x => /MB[RV],3,39771/.test(x)).slice(-2).join(' | '));
  T.check('vía ESP32: MBR,3,39771,3 → MBV (D7003–D7005 en un bloque)', /MBR,3,39771,3/.test(log) && /MBV,3,39771/.test(log), log);
  T.check('sin errores de JavaScript', !p.errors.length, p.errors.join(' | '));
  await b.close(); T.done();
})();
