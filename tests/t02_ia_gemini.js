// Motor Gemini (API simulada): selección automática de modelo, respaldo si está saturado, telemetría y visión.
const T = require('./_util');
(async () => {
  const b = await T.launch(), p = await T.page(b);
  const cors = { 'Access-Control-Allow-Origin': '*' }, req = [];
  let mode = 'busy-main';
  await p.route(/v1beta\/models\?/, r => r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ models: ['gemini-3.8-flash', 'gemini-3.8-flash-lite', 'gemini-3.7-flash', 'gemini-3.9-pro-preview'].map(n => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) }) }));
  await p.route(/v1beta\/models\/.+:generateContent/, r => {
    const m = decodeURIComponent(r.request().url().match(/models\/([^:]+):/)[1]), body = r.request().postDataJSON(); req.push({ m, body });
    if (mode === 'busy-main' && !/lite/.test(m)) return r.fulfill({ status: 503, headers: cors, contentType: 'application/json', body: '{"error":{"code":503,"message":"high demand"}}' });
    const parts = body.contents[0].parts, img = parts.some(x => x.inlineData), t = parts.map(x => x.text || '').join(' ');
    const resp = img ? { answer: 'Falta el puente V0+–I0+.', findings: [{ severity: 'error', text: 'Falta el puente V0+–I0+ en CH0' }], wiring: [{ signal: '4–20 mA +', terminal: 'I0+', note: 'puentear con V0+' }] }
      : /diagn/i.test(t) ? { intent: 'answer', answer: 'Lecturas coherentes.', rationale: 'ok' }
      : { intent: 'set_output', value: 12, unit: 'mA', rationale: 'Doce miliamperios.' };
    r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(resp) }] } }] }) });
  });
  await p.click('#btnKey'); await p.click('.kd-tabs button[data-p="gemini"]'); await p.fill('#aiGmKey', 'AIzaPRUEBA'); await p.click('#aiSave');
  T.check('la key se guarda solo en el navegador (localStorage)', /AIzaPRUEBA/.test(await p.evaluate(() => localStorage.getItem('plcsl:ai'))));
  await p.click('#btnDemo'); await p.click('#labRearm');
  await p.fill('#aiText', 'doce miliamperios'); await p.press('#aiText', 'Enter');
  await p.waitForFunction(() => !document.querySelector('#aiConfirm').hidden && /set_output|E_/.test(document.querySelector('#aiConfirm').textContent), null, { timeout: 40000 }).catch(() => {});
  const c = await T.txt(p, '#aiConfirm');
  T.check('Flash saturado (503) → respaldo automático a Flash-lite', /lite/.test(c) && /set_output/.test(c), c);
  T.check('cada consulta incluye la telemetría (generador + PLC)', req.some(x => /Live telemetry/.test(JSON.stringify(x.body.systemInstruction || ''))));
  mode = 'ok';
  await p.fill('#aiText', 'hazme un diagnóstico'); await p.press('#aiText', 'Enter'); await p.waitForTimeout(2500);
  T.check('intent «answer» (diagnóstico) se muestra sin botón de confirmar', /Lecturas coherentes/.test(await T.txt(p, '#aiConfirm')) && !(await p.isVisible('#cfOk')));
  const png = require('path').join(__dirname, '..', 'docs', 'img', 'app_oscuro.jpg');
  await p.setInputFiles('#aiCamIn', png); await p.waitForTimeout(800);
  await p.fill('#aiText', 'revisa el cableado'); await p.press('#aiText', 'Enter'); await p.waitForTimeout(3000);
  const v = await T.txt(p, '#aiConfirm');
  T.check('Gemini Vision: foto enviada como inlineData', req.some(x => x.body.contents[0].parts.some(q => q.inlineData)));
  T.check('Gemini Vision: hallazgos y tabla de bornes', /puente/.test(v) && /I0\+/.test(v), v);
  T.check('sin errores de JavaScript', !p.errors.length, p.errors.join(' | '));
  await b.close(); T.done();
})();
