// Utilidades comunes para las pruebas de navegador (Playwright + Chromium).
// La app se sirve con:  python3 -m http.server 8765   (desde la raíz del repositorio)
const fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const URL = process.env.PLCSL_URL || 'http://localhost:8765/index.html';
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
let THREE = process.env.THREE_JS || '';
if (!THREE) { try { THREE = require.resolve('three/build/three.min.js'); } catch (e) { THREE = ''; } }

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  →  ' + String(detail).replace(/\s+/g, ' ').slice(0, 220) : ''}`);
}
function done() {
  const f = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - f}/${results.length} comprobaciones OK`);
  process.exitCode = f ? 1 : 0;
}
async function launch(extra = []) {
  // WebRtcHideLocalIpsWithMdns: sin esto, WebRTC entre pestañas del mismo equipo no encuentra ruta en un contenedor sin mDNS
  return chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=WebRtcHideLocalIpsWithMdns', ...extra] });
}
// página con three.js local (si está instalado), sin fuentes externas y con registro de errores
async function page(browser, opts = {}) {
  const { init, device, url, ...rest } = opts;
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'es-MX', ...(device ? devices[device] : {}), ...rest });
  // NO3D=1: sin visor 3D (el WebGL por software de un navegador sin GPU frena el hilo principal ~1 s por cuadro
  // y distorsiona las pruebas de tiempo real; la app sigue funcionando sin el visor)
  if (process.env.NO3D) await p.route('**/three.min.js', r => r.abort());
  else if (THREE) await p.route('**/three.min.js', r => r.fulfill({ path: THREE, contentType: 'application/javascript' }));
  await p.route('https://fonts.**', r => r.abort());
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  if (init) await p.addInitScript(init.fn || init, init.arg);
  // librerías que la app carga bajo demanda desde el CDN (sesión compartida): copias locales si están instaladas
  for (const [re, mod] of [[/peerjs@[^/]+\/dist\/peerjs\.min\.js/, 'peerjs/dist/peerjs.min.js'], [/qrcode-generator@[^/]+\/qrcode\.js/, 'qrcode-generator/qrcode.js']]) {
    let f = ''; try { f = require.resolve(mod); } catch (e) {}
    if (f) await p.route(re, r => r.fulfill({ path: f, contentType: 'application/javascript' }));
  }
  await p.goto(url || URL); await p.waitForTimeout(1200);
  return p;
}
const txt = async (p, sel) => (await p.locator(sel).innerText()).replace(/\s+/g, ' ').trim();
module.exports = { check, done, launch, page, txt, OUT, URL };
