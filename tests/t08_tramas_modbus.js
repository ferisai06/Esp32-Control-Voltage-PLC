// Las tramas Modbus de la app (src/plc.js) coinciden con valores de referencia y con firmware/modbus_gw.py.
const T = require('./_util'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'plc.js'), 'utf8');
const a = src.indexOf('/* ---------- tramas Modbus'), z = src.indexOf('/* ---------- transporte Web Serial');
const L = (es) => es;                                              // eslint-disable-line no-unused-vars
const f = new Function('L', src.slice(a, z) + '; return { mbFrame, mbPdu, mbParse, mbDecode };')(L);
const asc = x => new TextDecoder().decode(x).trim(), hex = x => Buffer.from(x).toString('hex').toUpperCase();
T.check('ASCII lectura D1110 ×2 = :01031456000290', asc(f.mbFrame('ascii', 1, f.mbPdu(3, 5206, 2))) === ':01031456000290');
T.check('ASCII escritura D1116 ← 3000 = :0106145C0BB8C6', asc(f.mbFrame('ascii', 1, f.mbPdu(6, 5212, 3000))) === ':0106145C0BB8C6');
T.check('RTU lectura 0 ×1 con CRC 840A (vector estándar)', hex(f.mbFrame('rtu', 1, f.mbPdu(3, 0, 1))) === '010300000001840A');
T.check('RTU D7003–D7005 (39771 ×3)', hex(f.mbFrame('rtu', 1, f.mbPdu(3, 39771, 3))).startsWith('01039B5B0003'));
const pdu = f.mbParse('rtu', 1, 3, (() => { const r = [1, 3, 4, 0x22, 0xDD, 0xFF, 0xFF]; let c = 0xFFFF; for (const x of r) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >> 1) ^ 0xA001 : c >> 1; } return Uint8Array.from(r.concat([c & 255, c >> 8])); })());
T.check('decodifica enteros con signo (8925, −1)', JSON.stringify(f.mbDecode(3, 2, pdu)) === '[8925,-1]');
let py = '';
try { py = execFileSync('python3', ['-I', path.join(__dirname, 'test_modbus_gw.py')], { encoding: 'utf8' }); } catch (e) { py = (e.stdout || '') + (e.stderr || ''); }
T.check('firmware/modbus_gw.py (MicroPython simulado)', /TODO OK/.test(py), py.trim().split('\n').pop());
T.done();
