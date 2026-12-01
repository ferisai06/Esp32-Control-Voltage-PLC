// Regenera las capturas de docs/img con la app en modo demo y un PLC simulado por Web Serial.
// Uso (con el servidor local en el puerto 8765):  node tools/docs_capturas.js
const T = require('../tests/_util'), mock = require('../tests/_serial_mock'), path = require('path');
const IMG = path.join(__dirname, '..', 'docs', 'img');
const MAP = [
  { key: 'v1', name: 'Voltaje 1 · CH0', area: 'D', index: 7004, rmin: 0, rmax: 10000, emin: 0, emax: 10, unit: 'V', write: false, link: 'v10' },
  { key: 'v2', name: 'Voltaje 2 · CH1', area: 'D', index: 7005, rmin: 0, rmax: 10000, emin: 0, emax: 10, unit: 'V', write: false, link: 'v45' },
  { key: 'ma', name: 'Corriente 4-20 mA', area: 'D', index: 7003, rmin: 4, rmax: 20, emin: 4, emax: 20, unit: 'mA', write: false, link: 'ma' },
  { key: 'm0', name: 'Aux', area: 'M', index: 0, write: true, link: '' },
  { key: 'x1', name: 'Arranque', area: 'X', index: 1, write: false, link: '', latch: 'set' },
  { key: 'x0', name: 'Paro', area: 'X', index: 0, write: false, link: '', latch: 'reset' },
  { key: 'm2', name: 'Paro_MODBUS', area: 'M', index: 2, write: true, link: '', ev: 'reset' },
  { key: 'ntc', name: 'Temperatura NTC', area: 'D', index: 1110, rmin: 0, rmax: 2000, emin: 0, emax: 10, unit: '°C', write: false, link: '', conv: 'ntc', ntc: { vs: 10, rfix: 10000, r0: 10000, beta: 3950, t0: 25, pos: 'low' }, tmin: 0, tmax: 60 },
];
async function shot(p, sel, name, pad = 0) {
  await p.addStyleTag({ content: '.topbar,#estop{visibility:hidden!important}' });
  const b = await p.locator(sel).boundingBox();
  await p.screenshot({ path: path.join(IMG, name), type: 'jpeg', quality: 86, clip: { x: b.x - pad, y: Math.max(0, b.y - pad), width: b.width + pad * 2, height: b.height + pad * 2 } });
  console.log('✓', name);
}
(async () => {
  const b = await T.launch();
  for (const theme of ['dark', 'light']) {
    const p = await T.page(b, { colorScheme: theme, deviceScaleFactor: 2, viewport: { width: 1440, height: 900 }, init: { fn: (o) => { (new Function('return ' + o.mock))()(o.arg); localStorage.setItem('plcsl:plc_map', JSON.stringify(o.map)); localStorage.setItem('plcsl:plc_map_v', '5'); }, arg: { mock: mock.toString(), map: MAP, arg: { cfg: { transport: 'serial', mode: 'rtu', baud: 9600, fmt: '8E1', unit: 1, poll: 500 }, mode: 'rtu', dataBits: 8, parity: 'even', values: { 39772: 7470, 39773: 2490, 39771: 4, 5206: 930 }, wave: true } } } });
    // el navegador de pruebas no tiene Web Bluetooth: se oculta ese aviso para que la captura refleje Chrome / Edge
    await p.addStyleTag({ content: '#support{display:none!important}' });
    await p.click('#btnDemo'); await p.click('#labRearm');
    await p.evaluate(() => document.querySelector('#ch0 .chip[data-v="7.5"]')?.click());
    await p.evaluate(() => document.querySelector('#ch1 .chip[data-v="2.5"]')?.click());
    await p.click('#plcConn'); await p.waitForTimeout(400);
    await p.locator('#plcRows .plc-row[data-k="m0"] .track').click();
    await p.waitForTimeout(14000);
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(IMG, theme === 'dark' ? 'app_oscuro.jpg' : 'app_claro.jpg'), type: 'jpeg', quality: 82 }); console.log('✓ app', theme);
    if (theme === 'dark') {
      await p.evaluate(() => document.querySelector('#plcCard').scrollIntoView()); await p.waitForTimeout(300);
      const bx = await p.locator('#plcChart').boundingBox();
      await p.mouse.move(bx.x + bx.width * 0.78, bx.y + 70); await p.waitForTimeout(500);
      await shot(p, '#plcCard', 'plc_modbus.jpg');
      await p.mouse.move(5, 5);
      await p.evaluate(() => document.querySelector('#liveCard').scrollIntoView()); await p.waitForTimeout(300);
      const lb = await p.locator('#liveChart').boundingBox(); await p.mouse.move(lb.x + lb.width * 0.62, lb.y + lb.height * 0.4); await p.waitForTimeout(400);
      await shot(p, '#liveCard', 'senal_en_vivo.jpg');
      await p.mouse.move(5, 5);
      await p.evaluate(() => document.querySelector('#rtCard').scrollIntoView()); await p.click('#rtRun'); await p.waitForTimeout(7000);
      const rb = await p.locator('#rtMini').boundingBox(); await p.mouse.move(rb.x + rb.width * 0.7, rb.y + rb.height * 0.45); await p.waitForTimeout(400);
      await shot(p, '#rtCard', 'rutinas.jpg');
      await p.mouse.move(5, 5);
      await p.evaluate(() => { document.querySelector('.plc-mapbox').open = true; document.querySelector('.plc-mapbox').scrollIntoView(); }); await p.waitForTimeout(300);
      await shot(p, '.plc-mapbox', 'mapa_registros.jpg');
      await p.addStyleTag({ content: '.topbar,#estop{visibility:visible!important}' });
      await p.click('#langSw button[data-l="en"]'); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(600);
      await p.screenshot({ path: path.join(IMG, 'app_ingles.jpg'), type: 'jpeg', quality: 82 }); console.log('✓ app_ingles.jpg');
    }
    await p.close();
  }
  await b.close();
})();
