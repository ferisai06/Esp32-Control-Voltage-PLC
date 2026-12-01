// Sesión compartida: laptop anfitrión + celulares invitados por WebRTC (servidor PeerJS local).
// Requiere los paquetes «peer», «peerjs» y «qrcode-generator» (npm install --no-save peer peerjs@1.5.4 qrcode-generator@1.4.4).
process.env.NO3D = process.env.NO3D || '1';
const T = require('./_util'), path = require('path');
let express, ExpressPeerServer;
try { express = require('express'); ({ ExpressPeerServer } = require('peer')); } catch (e) {
  console.log('SKIP  sin el paquete «peer» instalado: npm install --no-save peer peerjs@1.5.4 qrcode-generator@1.4.4'); process.exit(0);
}
(async () => {
  const app = express(), srv = await new Promise(r => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  app.use('/', ExpressPeerServer(srv, { path: '/' }));
  const peer = `127.0.0.1:${srv.address().port}`, base = T.URL + (T.URL.includes('?') ? '&' : '?') + 'peer=' + peer;
  const b = await T.launch();
  // ---------------- anfitrión: demo + PLC simulado + Gemini simulado
  const host = await T.page(b, { url: base });
  const cors = { 'Access-Control-Allow-Origin': '*' };
  await host.route(/v1beta\/models\?/, r => r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] }) }));
  await host.route(/v1beta\/models\/.+:generateContent/, r => {
    const img = r.request().postDataJSON().contents[0].parts.some(x => x.inlineData);
    const resp = img ? { answer: 'Falta el puente V3+ ↔ I3+ en el canal de corriente.', findings: [{ severity: 'error', text: 'Falta el puente V3+–I3+' }], wiring: [{ signal: '4–20 mA +', terminal: 'I3+', note: 'puentear con V3+' }] }
      : { intent: 'set_output', value: 12, unit: 'mA', rationale: 'Doce miliamperios.' };
    r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(resp) }] } }] }) });
  });
  await host.click('#btnKey'); await host.click('.kd-tabs button[data-p="gemini"]'); await host.fill('#aiGmKey', 'AIzaPRUEBA'); await host.click('#aiSave');
  await host.click('#btnDemo'); await host.click('#labRearm');
  await host.click('#plcTx button[data-t="sim"]'); await host.click('#plcConn'); await host.waitForTimeout(800);
  T.check('botón de sesión compartida en la barra superior', await host.isVisible('#btnShare'));
  await host.click('#btnShare'); await host.click('#shStart');
  await host.waitForFunction(() => document.querySelector('#shLink'), null, { timeout: 15000 });
  const link = await host.inputValue('#shLink');
  await host.waitForFunction(() => document.querySelector('#shQr svg'), null, { timeout: 8000 }).catch(() => {});
  T.check('sesión iniciada con enlace y código QR', /[?&]s=plcsl-[a-z0-9]{12}/.test(link) && await host.locator('#shQr svg').count() === 1, link);
  await host.click('#shClose');
  // ---------------- invitado: celular
  const ctx = await b.newContext({ ...require('playwright').devices['Pixel 7'], locale: 'es-MX' });
  const phone = await ctx.newPage(); phone.errors = []; phone.on('pageerror', e => phone.errors.push(e.message));
  for (const [re, mod] of [[/peerjs@[^/]+\/dist\/peerjs\.min\.js/, 'peerjs/dist/peerjs.min.js'], [/qrcode-generator@[^/]+\/qrcode\.js/, 'qrcode-generator/qrcode.js']]) await phone.route(re, r => r.fulfill({ path: require.resolve(mod), contentType: 'application/javascript' }));
  await phone.route('**/three.min.js', r => r.abort()); await phone.route('https://fonts.**', r => r.abort());
  await phone.goto(link);
  await phone.waitForFunction(() => document.querySelector('#shareGuest').dataset.s === 'connected', null, { timeout: 20000 }).catch(() => {});
  T.check('el celular se conecta a la laptop', (await T.txt(phone, '#shareGuest')).includes('Conectado a la laptop'), await T.txt(phone, '#shareGuest'));
  T.check('el celular ve los controles del generador y las rutinas, pero no la conexión de la ESP32 ni los ajustes de la laptop', await phone.isVisible('#cards') && await phone.isVisible('#rtCard') && !(await phone.isVisible('#btnConn')) && !(await phone.isVisible('#setCard')));
  await phone.waitForTimeout(1500);
  const rows = await phone.evaluate(() => [...document.querySelectorAll('#plcRows .plc-row')].map(r => r.querySelector('b').textContent + '=' + r.querySelector('.pv').textContent).join(' | '));
  T.check('el celular ve las lecturas del PLC en vivo (incluido el NTC)', /Voltaje 1 · CH0=\d/.test(rows) && /Temperatura NTC=2\d\.\d/.test(rows), rows);
  T.check('el celular ve el estado LISTO de la laptop', (await T.txt(phone, '#labStateTxt')) === 'LISTO');
  await host.waitForTimeout(600);
  T.check('la laptop lista el dispositivo conectado', /Android/.test(await host.evaluate(() => { const d = document.querySelector('#shareDlg'); return d.innerHTML; })) || await host.evaluate(() => document.querySelector('#btnShare em').textContent) === '1');
  await phone.screenshot({ path: path.join(T.OUT, 'sesion_celular.png'), fullPage: false });
  await host.click('#btnShare'); await host.waitForTimeout(800);
  await host.locator('#shareDlg').screenshot({ path: path.join(T.OUT, 'sesion_laptop.png') }); await host.click('#shClose');
  // comando por texto desde el celular → Gemini en la laptop → tarjeta en ambos → confirmación desde el celular
  await phone.fill('#aiText', 'pon doce miliamperios'); await phone.press('#aiText', 'Enter');
  await phone.waitForFunction(() => !document.querySelector('#aiConfirm').hidden && /set_output/.test(document.querySelector('#aiConfirm').textContent), null, { timeout: 15000 }).catch(() => {});
  T.check('el comando del celular se interpreta en la laptop (Gemini) y la tarjeta llega al celular', /VALIDADO/.test(await T.txt(phone, '#aiConfirm')) && /Gemini/.test(await T.txt(phone, '#aiConfirm')), await T.txt(phone, '#aiConfirm'));
  await phone.click('#cfOk'); await host.waitForTimeout(1500);
  T.check('confirmado desde el celular → la laptop lleva el lazo a 12 mA', /12\.\d/.test(await host.evaluate(() => document.querySelector('#modNum').textContent)), await host.evaluate(() => document.querySelector('#modNum').textContent));
  // foto desde el celular → Gemini Vision con la key de la laptop
  await phone.setInputFiles('#aiCamIn', path.join(__dirname, '..', 'docs', 'img', 'app_claro.jpg')); await phone.waitForTimeout(600);
  await phone.fill('#aiText', 'revisa el lazo de corriente'); await phone.press('#aiText', 'Enter');
  await phone.waitForFunction(() => /puente/.test(document.querySelector('#aiConfirm').textContent), null, { timeout: 20000 }).catch(() => {});
  T.check('foto del celular revisada por Gemini Vision en la laptop', /I3\+/.test(await T.txt(phone, '#aiConfirm')) && await phone.locator('#aiConfirm img.cf-photo').count() === 1, (await T.txt(phone, '#aiConfirm')).slice(0, 160));
  // escritura al PLC desde el celular (pasa por el validador de la laptop)
  await phone.evaluate(() => document.querySelector('#plcRows .plc-row[data-k="m0"]').scrollIntoView({ block: 'center' }));
  await phone.locator('#plcRows .plc-row[data-k="m0"] .track').click(); await host.waitForTimeout(1500);
  T.check('el celular escribe M0 en el PLC a través de la laptop', await T.txt(host, '#plcRows .plc-row[data-k="m0"] .pv') === 'ON');
  // controles del generador desde el celular (la laptop valida y ejecuta; la respuesta de la ESP32 llega a todos)
  const num = (pg, i) => pg.evaluate(i => document.querySelector('#ch' + i + ' .num').textContent, i);
  await phone.evaluate(() => document.querySelector('#ch0 .chip[data-v="7.5"]').click()); await host.waitForTimeout(1500);
  T.check('atajo 7.5 V de AO1 en el celular → la laptop pone AO1 en 7.50 V', await num(host, 0) === '7.50', await num(host, 0));
  await host.evaluate(() => document.querySelector('#ch1 .chip[data-v="3.5"]').click()); await phone.waitForTimeout(1500);
  T.check('la laptop mueve AO2 a 3.5 V → el celular lo ve', await num(phone, 1) === '3.50', await num(phone, 1));
  await phone.evaluate(() => { const r = document.querySelector('#ch2 input[type=range]'); r.value = '2.5'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await host.waitForTimeout(1500);
  T.check('deslizador de AO3 en el celular → la laptop lo aplica (2.50 V)', await num(host, 2) === '2.50', await num(host, 2));
  await phone.evaluate(() => document.querySelector('#rtCard').scrollIntoView({ block: 'center' }));
  await phone.click('#rtRun'); await host.waitForTimeout(1500);
  T.check('rutina iniciada desde el celular → la laptop la ejecuta (EJECUTANDO)', await host.evaluate(() => document.body.dataset.lab) === 'RUNNING', await phone.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' // ') + ' | rt: ' + document.querySelector('#rtErr').textContent + ' | ' + document.querySelector('#rtUnitInfo').textContent));
  await phone.waitForTimeout(1200);
  T.check('el celular muestra el avance de la rutina', /Paso \d+ de \d+/.test(await T.txt(phone, '#rtProgTxt')), await T.txt(phone, '#rtProgTxt'));
  // PARO TOTAL desde el celular
  await phone.click('#estop'); await host.waitForTimeout(1200);
  T.check('PARO TOTAL desde el celular detiene la laptop', await host.evaluate(() => document.body.dataset.lab) === 'SAFE_STOP');
  await phone.waitForTimeout(1200);
  T.check('el celular muestra PARO TOTAL', (await T.txt(phone, '#labStateTxt')) === 'PARO TOTAL');
  await phone.locator('#plcRows .plc-row[data-k="m2"] .track').click(); await phone.waitForTimeout(1200);
  T.check('con PARO TOTAL la laptop rechaza la escritura pedida desde el celular', await T.txt(host, '#plcRows .plc-row[data-k="m2"] .pv') === 'OFF');
  await phone.evaluate(() => document.querySelector('#ch0 .chip[data-v="5"]').click()); await host.waitForTimeout(1200);
  T.check('con PARO TOTAL el atajo del celular no mueve la salida (AO1 sigue en 0 V)', await num(host, 0) === '0.00', await num(host, 0));
  phone.once('dialog', dg => dg.accept());
  await phone.evaluate(() => document.querySelector('#labCard').scrollIntoView({ block: 'center' }));
  await phone.click('#labRearm'); await host.waitForTimeout(1200);
  T.check('Rearmar desde el celular (con confirmación) → la laptop vuelve a LISTO', await host.evaluate(() => document.body.dataset.lab) === 'IDLE');
  // límite de dispositivos: 5 invitados; el sexto recibe «sesión llena»
  const extra = [];
  for (let k = 0; k < 5; k++) {
    const pg = await b.newPage(); await pg.route('**/three.min.js', r => r.abort()); await pg.route('https://fonts.**', r => r.abort());
    for (const [re, mod] of [[/peerjs@[^/]+\/dist\/peerjs\.min\.js/, 'peerjs/dist/peerjs.min.js']]) await pg.route(re, r => r.fulfill({ path: require.resolve(mod), contentType: 'application/javascript' }));
    await pg.goto(link); extra.push(pg);
  }
  await extra[4].waitForFunction(() => ['full', 'connected'].includes(document.querySelector('#shareGuest').dataset.s), null, { timeout: 20000 }).catch(() => {});
  await host.waitForTimeout(1500);
  const states = await Promise.all(extra.map(pg => pg.evaluate(() => document.querySelector('#shareGuest').dataset.s)));
  T.check('máximo 6 dispositivos: el sexto invitado recibe «sesión llena»', states.filter(s => s === 'connected').length === 4 && states.filter(s => s === 'full').length === 1, states.join(','));
  // fin de la sesión
  await host.click('#btnShare'); await host.click('#shStop'); await phone.waitForTimeout(1500);
  T.check('al terminar la sesión el celular lo indica', (await phone.evaluate(() => document.querySelector('#shareGuest').dataset.s)) === 'ended');
  T.check('sin errores de JavaScript (laptop y celular)', !host.errors.length && !phone.errors.length, host.errors.concat(phone.errors).join(' | '));
  await b.close(); T.done();
  srv.closeAllConnections && srv.closeAllConnections(); srv.close(); setTimeout(() => process.exit(process.exitCode), 200);   // el servidor PeerJS deja WebSockets abiertos
})();
