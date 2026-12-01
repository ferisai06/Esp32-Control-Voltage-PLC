// «Detectar parámetros»: encuentra el formato del PLC o explica por qué no responde.
const T = require('./_util'), mock = require('./_serial_mock');
(async () => {
  const b = await T.launch();
  const cfg = { transport: 'serial', mode: 'ascii', baud: 9600, fmt: '7E1', unit: 1, poll: 500 };
  let p = await T.page(b, { init: { fn: mock, arg: { cfg, mode: 'rtu', baud: 9600, dataBits: 8, parity: 'even', values: { 39772: 8925 } } } });
  T.check('botón visible con transporte USB / serie', await p.isVisible('#plcScan'));
  await p.click('#plcScan');
  await p.waitForFunction(() => /En línea/.test(document.querySelector('#plcChip').innerText), null, { timeout: 90000 }).catch(() => {});
  const i = await T.txt(p, '#plcInfo');
  T.check('encuentra RTU 9600 8E1 (configuración real del PLC del autor) y conecta', /RTU 9600 8E1/.test(i), i);
  T.check('guarda los parámetros encontrados', await p.evaluate(() => JSON.parse(localStorage.getItem('plcsl:plc_cfg')).mode) === 'rtu');
  await p.close();
  p = await T.page(b, { init: { fn: mock, arg: { cfg, behavior: 'mute' } } });
  await p.click('#plcScan');
  await p.waitForFunction(() => !/Probando/.test(document.querySelector('#plcInfo').textContent) && document.querySelector('#plcScan').textContent.includes('Detectar'), null, { timeout: 120000 });
  T.check('sin respuesta → indica que no llegó ningún byte (puerto o cableado)', /ningún byte/.test(await T.txt(p, '#plcInfo')), await T.txt(p, '#plcInfo'));
  await b.close(); T.done();
})();
