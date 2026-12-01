// Tabla del mapa de registros: ningún campo se sale de su celda en pantallas grandes, medianas o de celular.
const T = require('./_util');
(async () => {
  const b = await T.launch();
  for (const w of [1440, 1100, 820, 390]) {
    const p = await T.page(b, { viewport: { width: w, height: 900 } });
    await p.evaluate(() => { document.querySelector('.plc-mapbox').open = true; });
    const r = await p.evaluate(() => {
      const bad = [];
      document.querySelectorAll('#plcMap td').forEach(td => td.querySelectorAll('input:not([type=checkbox]),select,button').forEach(el => { const a = el.getBoundingClientRect(), c = td.getBoundingClientRect(); if (a.right > c.right + 1 || a.left < c.left - 1) bad.push(el.dataset.f || el.textContent); }));
      return { bad, ox: getComputedStyle(document.querySelector('#plcMap')).overflowX };
    });
    T.check(`${w}px: sin traslapes en la tabla`, !r.bad.length && r.ox === 'auto', r.bad.join(','));
    await p.close();
  }
  await b.close(); T.done();
})();
