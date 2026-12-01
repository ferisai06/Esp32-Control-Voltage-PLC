// USB / serie con un puerto simulado: conexión, cierre ordenado, errores claros y página siempre fluida.
process.env.NO3D = process.env.NO3D || '1';                      // pruebas de tiempo real: sin el WebGL por software
const T = require('./_util'), mock = require('./_serial_mock');
async function caso(b, opts, fn) {
  const p = await T.page(b, { init: { fn: mock, arg: Object.assign({ cfg: { transport: 'serial', mode: 'ascii', baud: 9600, fmt: '7E1', unit: 1, poll: 500 }, values: { 39772: 5, 39771: 12 } }, opts) } });
  await p.evaluate(() => { window.__gap = 0; let l = performance.now(); setInterval(() => { const n = performance.now(); window.__gap = Math.max(window.__gap, n - l); l = n; }, 50); });
  await fn(p); await p.close();
}
const info = p => p.evaluate(() => document.querySelector('#plcChip').innerText + ' · ' + document.querySelector('#plcInfo').innerText);
(async () => {
  const b = await T.launch();
  await caso(b, {}, async p => {
    for (let k = 1; k <= 3; k++) {
      await p.click('#plcConn'); await p.waitForTimeout(1500);
      T.check(`ciclo ${k}: conecta (CH340 identificado)`, /En línea/.test(await info(p)) && /CH340/.test(await info(p)), await info(p));
      await p.click('#plcConn'); await p.waitForTimeout(700);
    }
    const s = await p.evaluate(() => __ser);
    T.check('cada desconexión cierra el puerto (aperturas = cierres)', s.opens === 3 && s.closes === 3, JSON.stringify(s));
  });
  await caso(b, { behavior: 'mute' }, async p => {
    await p.click('#plcConn'); await p.waitForTimeout(2200);
    T.check('PLC sin respuesta → error claro y no queda «En línea»', /Desconectado/.test(await info(p)) && /no respondió/.test(await info(p)), await info(p));
  });
  await caso(b, { behavior: 'busy' }, async p => {
    await p.click('#plcConn'); await p.waitForTimeout(1200);
    T.check('puerto ocupado → menciona ISPSoft / COMMGR', /ocupado/.test(await info(p)) && /ISPSoft/.test(await info(p)), await info(p));
  });
  await caso(b, { behavior: 'bt' }, async p => {
    await p.click('#plcConn'); await p.waitForTimeout(1200);
    T.check('puerto Bluetooth (SPP) rechazado con mensaje', /Bluetooth/.test(await info(p)), await info(p));
  });
  await caso(b, { behavior: 'hang' }, async p => {
    await p.click('#plcConn'); await p.waitForTimeout(7500);
    T.check('puerto que no abre → se suelta a los 6 s', /6 s/.test(await info(p)), await info(p));
    T.check('la página sigue respondiendo', await p.evaluate(() => 1 + 1) === 2);
  });
  await caso(b, { behavior: 'eof' }, async p => {
    await p.click('#plcConn'); await p.waitForTimeout(3000);
    T.check('stream que se cierra → sin congelar la página', await p.evaluate(() => 1 + 1) === 2 && /Desconectado/.test(await info(p)), await info(p));
  });
  await caso(b, { vid: 0x10C4, pid: 0xEA60 }, async p => {
    await p.click('#plcConn'); await p.waitForTimeout(1200);
    T.check('puerto CP210x (típico ESP32) pide confirmación y se cancela', /cancelada/.test(await info(p)), await info(p));
  });
  await caso(b, {}, async p => {
    await p.click('#plcConn'); await p.waitForTimeout(1500);
    await p.evaluate(() => { window.__dead = true; window.__ctrl.close(); });
    await p.waitForTimeout(4000);
    T.check('cable retirado a media sesión → se desconecta solo', /Desconectado/.test(await info(p)), await info(p));
    await p.evaluate(() => { window.__dead = false; }); await p.click('#plcConn'); await p.waitForTimeout(1800);
    T.check('reconecta después', /En línea/.test(await info(p)), await info(p));
  });
  await caso(b, {}, async p => {
    await p.click('#plcTx button[data-t="serial"]'); await p.evaluate(() => document.querySelector('.plc-cfg').open = true);
    await p.selectOption('#plcMode', 'rtu');
    const f = await p.evaluate(() => [plcFmt.value, [...plcFmt.options].filter(o => o.disabled).map(o => o.value).join(',')]);
    T.check('RTU fuerza 8 bits (8E1) y deshabilita 7E1/7O1', f[0] === '8E1' && f[1] === '7E1,7O1', f.join(' · '));
  });
  await b.close(); T.done();
})();
