// PLC simulado y vía ESP32 (demo): mapa de ISPSoft, direcciones Modbus, escrituras validadas, voz y diagnóstico.
const T = require('./_util');
(async () => {
  const b = await T.launch();
  const p = await T.page(b, { init: () => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.setItem('plcsl:plc_map', JSON.stringify([{ key: 'viejo', name: 'Viejo', area: 'D', index: 1110, rmin: 0, rmax: 1, emin: 0, emax: 1, unit: 'V' }])); } } });
  const names = await p.evaluate(() => [...document.querySelectorAll('#plcRows .plc-row .pr-name')].map(r => r.textContent.replace(/\s+/g, ' ').trim()));
  T.check('mapa por defecto = programa de ISPSoft (6 filas)', names.length === 6 && /D7004/.test(names[0]) && /D7005/.test(names[1]) && /D7003/.test(names[2]) && /M2/.test(names[5]), names.join(' | '));
  T.check('un mapa guardado de la v3.3 se reemplaza una vez', !names.some(n => /Viejo/.test(n)));
  const addr = async (a, n) => p.evaluate(([a, n]) => { const s = document.querySelector('#plcMap tbody tr [data-f=area]'); s.value = a; s.dispatchEvent(new Event('change')); const i = document.querySelector('#plcMap tbody tr [data-f=index]'); i.value = n; i.dispatchEvent(new Event('change')); return document.querySelector('#plcMap tbody tr .pm-addr').firstChild.textContent; }, [a, n]);
  const exp = [['D', 0, '4096'], ['D', 4095, '8191'], ['D', 4096, '36864'], ['D', 7004, '39772'], ['D', 9999, '42767'], ['M', 0, '2048'], ['M', 1535, '3583'], ['M', 1536, '45056'], ['X', 7, '1031'], ['Y', 10, '1288']];
  for (const [a, n, e] of exp) { const got = await addr(a, n); T.check(`dirección Modbus ${a}${n} = ${e}`, got === e, got); }
  T.check('D10000 se marca fuera de rango', /fuera de rango/.test(await addr('D', 10000)));
  await p.evaluate(() => { window.confirm = () => true; document.querySelector('#plcReset').click(); });
  await p.click('#plcTx button[data-t="sim"]'); await p.click('#plcConn'); await p.waitForTimeout(800);
  T.check('PLC simulado en línea', /En línea/.test(await T.txt(p, '#plcChip')));
  await p.locator('#plcRows .plc-row[data-k="m1"] .track').click(); await p.waitForTimeout(700);
  T.check('escritura de M1 bloqueada en PARO TOTAL', (await T.txt(p, '#plcRows .plc-row[data-k="m1"] .pv')) !== 'ON');
  await p.click('#btnDemo'); await p.click('#labRearm');
  await p.evaluate(() => document.querySelector('#ch0 .chip[data-v="5"]')?.click()); await p.waitForTimeout(2600);
  T.check('D7004 lee la salida AO1 (≈5 V)', /^5\.00$/.test(await T.txt(p, '#plcRows .plc-row[data-k="v1"] .pv')), await T.txt(p, '#plcRows .plc-row[data-k="v1"]'));
  await p.locator('#plcRows .plc-row[data-k="m1"] .track').click(); await p.waitForTimeout(900);
  T.check('escritura manual de M1 Arranque (FC05)', await T.txt(p, '#plcRows .plc-row[data-k="m1"] .pv') === 'ON');
  const say = async t => { await p.fill('#aiText', t); await p.press('#aiText', 'Enter'); await p.waitForTimeout(700); return T.txt(p, '#aiConfirm'); };
  const c = await say('activa M2');
  T.check('voz «activa M2» → plan FC05 2050 ← FF00 con confirmación', /FC05/.test(c) && /2050/.test(c) && /FF00/.test(c), c);
  await p.click('#cfOk'); await p.waitForTimeout(900);
  T.check('M2 activada tras confirmar', await T.txt(p, '#plcRows .plc-row[data-k="m2"] .pv') === 'ON');
  const ro = await say('escribe 5 en D7004');
  T.check('D7004 es de solo lectura → E_PLC_RO', /E_PLC_RO/.test(ro), ro);
  const d = await say('diagnóstico');
  T.check('diagnóstico local compara PLC contra generador y avisa resolución', /generador/.test(d) && /resolución/.test(d), d);
  await p.click('#plcConn'); await p.click('#plcTx button[data-t="esp32"]'); await p.click('#plcConn'); await p.waitForTimeout(1800);
  const log = await p.evaluate(() => [...document.querySelectorAll('#log .tx, #log .rx')].slice(-6).map(e => e.textContent).join(' | '));
  T.check('vía ESP32: MBR,3,39771,3 → MBV (D7003–D7005 en un bloque)', /MBR,3,39771,3/.test(log) && /MBV,3,39771/.test(log), log);
  T.check('sin errores de JavaScript', !p.errors.length, p.errors.join(' | '));
  await b.close(); T.done();
})();
