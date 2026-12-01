/* =====================================================================
   PLC Delta DVP-20SX2 · Modbus (reemplaza al VI de LabVIEW)
   ---------------------------------------------------------------------
   Transportes:
   · serial : Web Serial (Chrome / Edge en la laptop) → USB del PLC o adaptador RS-485/232
   · esp32  : a través de la ESP32 por BLE (celular y laptop); la ESP32 hace de maestro Modbus por RS-485
   · sim    : DVP-20SX2 virtual que lee las salidas del generador (demo)
   Direcciones Modbus Delta: D n → 4096 + n (0x1000) · M n → 2048 + n (0x0800) · X n → 1024 + n · Y n → 1280 + n
   (X / Y se numeran en octal, como en ISPSoft).
   ===================================================================== */
const PLC_BASE = { D: 0x1000, M: 0x0800, X: 0x0400, Y: 0x0500 };
// mapa por defecto = variables del programa de ISPSoft (SenalesModbusNTC):
//   D7000 AD_CH0 crudo · D7001 AD_CH1 crudo · D7002 AD_CH3 crudo
//   D7003 amp4_20 (mA) · D7004 voltaje1 (V) · D7005 voltaje2 (V)
//   M0 Aux · X0 Paro (entrada física) · X1 Arranque (entrada física) · M2 Paro_MODBUS (paro por Modbus)
const PLC_MAP_VER = 5;
// NTC en divisor de voltaje: NTC a GND y resistencia fija a Vs (o al revés). Ecuación Beta.
// Por defecto, la misma fórmula del VI de LabVIEW: T = 1 / (0.003354 + ln(D1110 / (2000 − D1110)) / 3950) − 273.15
// (divisor con R fija = R₂₅ y 2000 cuentas = Vs: RAW 0–2000 = 0–10 V con Vs 10 V). «off» es el ajuste fino en °C.
const NTC_DEF = { vs: 10, rfix: 10000, r0: 10000, beta: 3950, t0: 25, pos: 'low', off: 0 };
const NTC_ROW = { key: 'ntc', name: 'Temperatura NTC', area: 'D', index: 1110, rmin: 0, rmax: 2000, emin: 0, emax: 10, unit: '°C', write: false, link: '', conv: 'ntc', ntc: { ...NTC_DEF }, tmin: 0, tmax: 60 };
const PLC_DEF_MAP = [
  // voltaje1 / voltaje2 llegan en mV (el VI de LabVIEW los graficaba como «Voltaje 1 (mV)» 0–10000): RAW 0–10000 = 0–10 V
  { key: 'v1', name: 'Voltaje 1 · CH0', area: 'D', index: 7004, rmin: 0, rmax: 10000, emin: 0, emax: 10, unit: 'V', write: false, link: 'v10' },
  { key: 'v2', name: 'Voltaje 2 · CH1', area: 'D', index: 7005, rmin: 0, rmax: 10000, emin: 0, emax: 10, unit: 'V', write: false, link: 'v45' },
  { key: 'ma', name: 'Corriente 4-20 mA', area: 'D', index: 7003, rmin: 4, rmax: 20, emin: 4, emax: 20, unit: 'mA', write: false, link: 'ma' },
  { key: 'm0', name: 'Aux', area: 'M', index: 0, write: true, link: '' },
  // Arranque / Paro son botones de pulso, pero el programa los enclava: el último que se presiona queda activo y
  // desenclava al otro. «latch» reproduce ese enclavamiento en la pantalla; Paro_MODBUS también cuenta como paro.
  { key: 'x1', name: 'Arranque', area: 'X', index: 1, write: false, link: '', latch: 'set' },
  { key: 'x0', name: 'Paro', area: 'X', index: 0, write: false, link: '', latch: 'reset' },
  { key: 'm2', name: 'Paro_MODBUS', area: 'M', index: 2, write: true, link: '', ev: 'reset' },
  NTC_ROW,
];
// Mapa inicial: el guardado si es de esta versión. Si es de la versión 2 (M1 Arranque / M2 Paro), se cambia al
// programa actual, pero se conservan las escalas que el usuario ya ajustó en D7003–D7005 (p. ej. «Escala ×1000»).
function plcInitMapV4(map) {                                   // aplica v4 → v5 a un mapa ya migrado a v4
  store.set('plc_map', map); store.set('plc_map_v', 4); return plcInitMap();
}
function plcInitMap() {
  const saved = store.get('plc_map', null), ver = store.get('plc_map_v', 1);
  if (saved && ver === PLC_MAP_VER) return saved;
  if (saved && ver === 4) {                                       // v4 → v5: NTC con la fórmula del VI y botones enclavados
    const map = saved.slice();
    map.forEach(e => {
      if (e.conv === 'ntc' && +e.index === 1112 && (!e.ntc || +e.ntc.vs === 5)) { e.index = 1110; e.ntc = Object.assign({}, NTC_DEF, e.ntc || {}, { vs: 10 }); }
      if (e.area === 'X' && +e.index === 1 && !e.latch) e.latch = 'set';
      if (e.area === 'X' && +e.index === 0 && !e.latch) e.latch = 'reset';
      if (e.area === 'M' && +e.index === 2 && /paro/i.test(e.name) && !e.ev) e.ev = 'reset';
    });
    store.set('plc_map', map); store.set('plc_map_v', PLC_MAP_VER); return map;
  }
  if (saved && ver === 3) {                                       // v3 → v4: se agrega la fila del NTC, sin tocar lo demás
    const map = saved.slice(); if (!map.some(e => e.conv === 'ntc')) map.push(JSON.parse(JSON.stringify(NTC_ROW)));
    map.forEach(e => { if ((e.key === 'v1' || e.key === 'v2') && e.area === 'D' && +e.rmax === 10 && +e.emax === 10) e.rmax = 10000; });   // mV
    return plcInitMapV4(map);
  }
  const map = JSON.parse(JSON.stringify(PLC_DEF_MAP));
  if (saved && ver === 2) map.forEach(e => {
    const o = saved.find(x => x.key === e.key && x.area === e.area && +x.index === +e.index);
    if (o && e.area === 'D') ['rmin', 'rmax', 'emin', 'emax', 'unit', 'wmin', 'wmax', 'link'].forEach(f => { if (o[f] !== undefined) e[f] = o[f]; });
  });
  if (saved) { store.set('plc_map', map); store.set('plc_map_v', PLC_MAP_VER); }
  return map;
}
const PLC = {
  cfg: Object.assign({ transport: 'sim', mode: 'ascii', baud: 9600, fmt: '7E1', unit: 1, poll: 500 }, store.get('plc_cfg', {})),
  map: plcInitMap(),
  st: 'off', err: '', vals: {}, hist: [], lastOk: 0, ok: 0, fail: 0, timer: null, busy: false,
  edges: {}, ftimer: null, fbusy: false, qn: 0, latch: null, latchT: 0,
};
// Delta DVP-20SX2: D0–D4095 → 0x1000 + n · D4096–D9999 → 0x9000 + (n − 4096)
//                  M0–M1535 → 0x0800 + n · M1536–M4095 → 0xB000 + (n − 1536)
//                  X / Y en octal → 0x0400 / 0x0500 + n
const PLC_MAX = { D: 9999, M: 4095, X: 255, Y: 255 };
const plcAddr = (area, index) => {
  let n = area === 'X' || area === 'Y' ? parseInt(String(index), 8) : Math.trunc(+index);
  if (!Number.isFinite(n) || n < 0 || n > PLC_MAX[area]) return NaN;
  if (area === 'D') return n < 4096 ? 0x1000 + n : 0x9000 + (n - 4096);
  if (area === 'M') return n < 1536 ? 0x0800 + n : 0xB000 + (n - 1536);
  return PLC_BASE[area] + n;
};
// inversa (la usa el PLC simulado): dirección Modbus → número de D / M
const plcFromAddr = (area, addr) => {
  if (area === 'D') return addr >= 0x9000 ? 4096 + addr - 0x9000 : addr - 0x1000;
  if (area === 'M') return addr >= 0xB000 ? 1536 + addr - 0xB000 : addr - 0x0800;
  return addr - PLC_BASE[area];
};
// resolución de un registro en unidades de ingeniería (1 cuenta del PLC)
const plcRes = e => Math.abs((e.emax - e.emin) / ((e.rmax - e.rmin) || 1));
const plcName = e => `${e.area}${e.index}`;
const isCoil = e => e.area === 'M' || e.area === 'Y' || e.area === 'X';
const plcLin = (e, raw) => e.emin + (raw - e.rmin) * (e.emax - e.emin) / ((e.rmax - e.rmin) || 1);
const isNtc = e => e && e.conv === 'ntc';
// volts del divisor → resistencia del NTC → °C (Beta). NaN si el voltaje no es físico (cable abierto o en corto).
function ntcTemp(e, v) {
  const n = Object.assign({}, NTC_DEF, e.ntc || {});
  if (!(v > 0.001 && v < n.vs - 0.001)) return NaN;
  const r = n.pos === 'high' ? n.rfix * (n.vs - v) / v : n.rfix * v / (n.vs - v);
  return 1 / (1 / (n.t0 + 273.15) + Math.log(r / n.r0) / n.beta) - 273.15 + (+n.off || 0);
}
function ntcVolts(e, tC) {                                       // inversa (la usa el PLC simulado; sin el ajuste fino)
  const n = Object.assign({}, NTC_DEF, e.ntc || {}), r = n.r0 * Math.exp(n.beta * (1 / (tC + 273.15) - 1 / (n.t0 + 273.15)));
  return n.pos === 'high' ? n.vs * n.rfix / (r + n.rfix) : n.vs * r / (r + n.rfix);
}
const plcEng = (e, raw) => (isCoil(e) ? raw : isNtc(e) ? ntcTemp(e, plcLin(e, raw)) : plcLin(e, raw));
const plcRange = e => (isNtc(e) ? [e.tmin ?? 0, e.tmax ?? 60] : [Math.min(e.emin, e.emax), Math.max(e.emin, e.emax)]);
const plcUnit = e => (isNtc(e) ? '°C' : e.unit || '');
const plcRaw = (e, eng) => Math.round(e.rmin + (eng - e.emin) * (e.rmax - e.rmin) / ((e.emax - e.emin) || 1));
const plcOn = () => PLC.st === 'on';

/* ---------- tramas Modbus (ASCII / RTU) ---------- */
function mbPdu(fc, addr, a2) { return [fc, addr >> 8 & 255, addr & 255, a2 >> 8 & 255, a2 & 255]; }
function lrc(bytes) { let s = 0; bytes.forEach(b => { s = (s + b) & 255; }); return (-s) & 255; }
function crc16(bytes) { let c = 0xFFFF; for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = c & 1 ? (c >> 1) ^ 0xA001 : c >> 1; } return c; }
const hex2 = b => b.toString(16).toUpperCase().padStart(2, '0');
function mbFrame(mode, unit, pdu) {
  const adu = [unit, ...pdu];
  if (mode === 'ascii') return new TextEncoder().encode(':' + adu.concat(lrc(adu)).map(hex2).join('') + '\r\n');
  const c = crc16(adu); return new Uint8Array(adu.concat([c & 255, c >> 8]));
}
// interpreta la respuesta → bytes de la PDU (sin estación ni chequeo) o error
function mbParse(mode, unit, fc, buf) {
  let adu;
  if (mode === 'ascii') {
    const s = new TextDecoder().decode(buf); const a = s.indexOf(':'), b = s.indexOf('\r\n', a);
    if (a < 0 || b < 0) return null;
    const h = s.slice(a + 1, b); adu = []; for (let k = 0; k + 1 < h.length; k += 2) adu.push(parseInt(h.substr(k, 2), 16));
    const chk = adu.pop(); if (lrc(adu) !== chk) throw new Error('LRC');
  } else {
    if (buf.length < 5) return null;
    const isExc = buf[1] & 0x80, n = isExc ? 5 : (fc === 5 || fc === 6) ? 8 : 5 + buf[2];
    if (buf.length < n) return null;
    adu = Array.from(buf.slice(0, n)); const c = adu.splice(-2); const cc = crc16(adu);
    if ((cc & 255) !== c[0] || (cc >> 8) !== c[1]) throw new Error('CRC');
  }
  if (adu[0] !== unit) throw new Error(L('respuesta de otra estación', 'answer from another station'));
  if (adu[1] & 0x80) { const e = new Error(L('excepción Modbus ', 'Modbus exception ') + adu[2]); e.mbx = adu[2]; throw e; }
  return adu.slice(1);
}
function mbDecode(fc, qty, pdu) {
  if (fc === 3 || fc === 4) { const out = []; for (let k = 0; k < qty; k++) { let v = (pdu[2 + 2 * k] << 8) | pdu[3 + 2 * k]; if (v > 32767) v -= 65536; out.push(v); } return out; }
  if (fc === 1 || fc === 2) { const out = []; for (let k = 0; k < qty; k++) out.push((pdu[2 + (k >> 3)] >> (k & 7)) & 1); return out; }
  return [];
}

/* ---------- transporte Web Serial ---------- */
// Un solo lector por puerto, cierre ordenado (cancelar lector → esperar al ciclo → cerrar) y
// el ciclo de lectura siempre cede el hilo: si el stream termina o falla en seguida, espera y,
// tras varios intentos vacíos, da el puerto por perdido en vez de girar sin fin (congelaba la página).
const SER = { port: null, reader: null, rx: [], wait: null, loop: null, closing: false };
const SER_RX_MAX = 2048;
const FMT = { '7E1': [7, 'even', 1], '7O1': [7, 'odd', 1], '8E1': [8, 'even', 1], '8O1': [8, 'odd', 1], '8N1': [8, 'none', 1], '8N2': [8, 'none', 2] };
// fabricantes USB-serie frecuentes (Web Serial no expone el nombre COMx; se identifica por VID/PID)
const USB_VENDORS = { 0x10C4: 'Silicon Labs CP210x', 0x1A86: 'WCH CH340/CH9102', 0x0403: 'FTDI', 0x067B: 'Prolific PL2303', 0x303A: 'Espressif (USB nativo)', 0x2341: 'Arduino' };
const ESP_LIKE = [0x10C4, 0x303A];                               // CP210x y USB nativo de Espressif: casi siempre una placa ESP32
// (el CH340, 0x1A86, también está en la mayoría de los adaptadores USB-RS485/RS232: no se advierte)
function serialDesc(port) {
  let i = {}; try { i = port.getInfo() || {}; } catch (e) {}
  if (i.bluetoothServiceClassId) return { txt: 'Bluetooth', vid: 0, bt: true };
  if (!i.usbVendorId) return { txt: L('puerto serie (sin datos USB)', 'serial port (no USB data)'), vid: 0 };
  const h = n => n.toString(16).toUpperCase().padStart(4, '0');
  return { txt: `${USB_VENDORS[i.usbVendorId] || 'USB'} · VID ${h(i.usbVendorId)} PID ${h(i.usbProductId || 0)}`, vid: i.usbVendorId };
}
// combinación válida de modo y formato: Modbus RTU exige 8 bits de datos
function plcFmtCheck() {
  if (PLC.cfg.mode === 'rtu' && /^7/.test(PLC.cfg.fmt)) throw new Error(L('Modbus RTU necesita 8 bits de datos: elige 8E1, 8O1, 8N1 u 8N2 (el valor de fábrica de Delta es ASCII 7E1).', 'Modbus RTU needs 8 data bits: pick 8E1, 8O1, 8N1 or 8N2 (Delta factory default is ASCII 7E1).'));
  if (!FMT[PLC.cfg.fmt]) throw new Error(L('formato de puerto no válido', 'invalid port format'));
}
function serialOpenError(e) {
  const n = e && e.name, m = (e && e.message) || String(e);
  if (n === 'NetworkError' || /failed to open/i.test(m)) return new Error(L('el puerto está ocupado o no se pudo abrir: cierra ISPSoft (o ponlo Offline), COMMGR, LabVIEW, el monitor serie o la otra pestaña que lo use, y vuelve a intentar', 'the port is busy or could not be opened: close ISPSoft (or set it Offline), COMMGR, LabVIEW, the serial monitor or the other tab using it, and try again'));
  if (n === 'SecurityError') return new Error(L('el navegador bloqueó el acceso al puerto serie (revisa los permisos del sitio en Edge)', 'the browser blocked serial access (check the site permissions in Edge)'));
  if (n === 'InvalidStateError') return new Error(L('el puerto sigue abierto por esta u otra pestaña: cierra la otra pestaña o desconecta y conecta el cable', 'the port is still open in this or another tab: close the other tab or unplug and replug the cable'));
  return e;
}
async function serialPick() {
  if (!('serial' in navigator)) throw new Error(L('este navegador no tiene Web Serial (usa Chrome o Edge en la laptop, o el transporte vía ESP32)', 'this browser has no Web Serial (use Chrome or Edge on a laptop, or the via-ESP32 transport)'));
  if (SER.port) await serialClose();                             // restos de una conexión anterior
  const port = await navigator.serial.requestPort();             // NotFoundError = el usuario cerró el selector
  const d = serialDesc(port);
  if (d.bt) throw new Error(L('elegiste un puerto Bluetooth (Serie estándar sobre el vínculo Bluetooth): el PLC está en un puerto USB (por ejemplo USB-SERIAL CH340). Vuelve a conectar y elige ese.', 'you picked a Bluetooth port (Standard Serial over Bluetooth link): the PLC is on a USB port (e.g. USB-SERIAL CH340). Connect again and pick that one.'));
  if (ESP_LIKE.includes(d.vid) && !confirm(L(
    `El puerto elegido parece el USB de una placa ESP32 (${d.txt}), no el del PLC.\n\nSi es tu ESP32: al abrirlo se reinicia, se corta el Bluetooth y no responderá Modbus. Elige el puerto del PLC o de tu adaptador RS-485.\n\n¿Abrirlo de todos modos?`,
    `The chosen port looks like the USB of an ESP32 board (${d.txt}), not the PLC.\n\nIf it is your ESP32: opening it resets it, drops Bluetooth and it will not answer Modbus. Pick the PLC or RS-485 adapter port.\n\nOpen it anyway?`))) {
    const err = new Error(L('conexión cancelada: elige el puerto del PLC', 'connection cancelled: pick the PLC port')); err.name = 'AbortError'; throw err;
  }
  SER.desc = d.txt;
  return port;
}
async function serialOpenPort(port, cfg) {
  const [dataBits, parity, stopBits] = FMT[cfg.fmt];
  const opts = { baudRate: +cfg.baud, dataBits, parity, stopBits, flowControl: 'none', bufferSize: 4096 };
  const openT = () => {
    let to; const p = port.open(opts);
    return Promise.race([p, new Promise((_, rej) => { to = setTimeout(() => {
      p.then(() => port.close().catch(() => {}), () => {});        // si abre tarde, se cierra para no dejarlo tomado
      rej(new Error(L('el puerto no abrió en 6 s (¿es un puerto Bluetooth o un driver colgado?): desconecta y conecta el cable y elige el USB-SERIAL del PLC', 'the port did not open within 6 s (Bluetooth port or stuck driver?): replug the cable and pick the PLC USB-SERIAL port')));
    }, 6000); })]).finally(() => clearTimeout(to));
  };
  try { await openT(); }
  catch (e) {
    if (e && e.name === 'InvalidStateError') {                   // quedó abierto (cierre fallido): ciérralo y reabre
      try { await port.close(); await port.open(opts); } catch (e2) { throw serialOpenError(e2); }
    } else throw serialOpenError(e);
  }
  SER.port = port; SER.rx = []; SER.closing = false;
  SER.loop = serialReadLoop(port);
}
async function serialOpen(port) {
  plcFmtCheck();
  port = port || await serialPick();
  await serialOpenPort(port, PLC.cfg);
}
async function serialReadLoop(port) {
  let empty = 0;
  while (!SER.closing && SER.port === port && port.readable) {
    let reader, got = false;
    const t0 = performance.now();
    try {
      reader = port.readable.getReader(); SER.reader = reader;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value && value.length) {
          got = true;
          for (const b of value) SER.rx.push(b);
          if (SER.rx.length > SER_RX_MAX) SER.rx.splice(0, SER.rx.length - SER_RX_MAX);
          if (SER.wait) SER.wait();
        }
      }
    } catch (e) {
      if (SER.closing) break;
      PLC.err = L('error de lectura del puerto: ', 'serial read error: ') + (e.message || e.name);   // paridad / trama: no fatal, se reintenta
    } finally {
      try { reader && reader.releaseLock(); } catch (e) {}
      if (SER.reader === reader) SER.reader = null;
    }
    if (SER.closing) break;
    empty = got || performance.now() - t0 > 1000 ? 0 : empty + 1;
    if (empty >= 5) {                                            // el stream termina una y otra vez: puerto perdido
      if (plcLive()) plcLost(new Error(L('se perdió el puerto serie (¿cable USB desconectado?)', 'the serial port was lost (USB cable unplugged?)')));
      break;
    }
    await sleep(150);                                            // siempre ceder el hilo antes de reintentar
  }
}
if ('serial' in navigator && navigator.serial.addEventListener) navigator.serial.addEventListener('disconnect', ev => {
  if (SER.port && ev.target === SER.port && plcLive()) plcLost(new Error(L('se desconectó el cable USB del PLC', 'the PLC USB cable was unplugged')));
});
// al cerrar o recargar la pestaña se libera el puerto (Windows lo deja libre para ISPSoft)
window.addEventListener('pagehide', () => { if (!SER.port) return; SER.closing = true; try { SER.reader && SER.reader.cancel(); } catch (e) {} SER.port.close().catch(() => {}); });
async function serialClose() {
  const port = SER.port; if (!port) return;
  SER.closing = true;
  if (SER.wait) SER.wait();
  try { if (SER.reader) await SER.reader.cancel(); } catch (e) {}
  if (SER.loop) await Promise.race([SER.loop, sleep(1000)]);
  try { await port.close(); } catch (e) {}
  SER.port = null; SER.reader = null; SER.loop = null; SER.rx = []; SER.wait = null;
  return port;
}
async function serialXfer(fc, addr, a2, tmoMs, cfg) {
  const port = SER.port;
  if (!port || SER.closing || !port.writable) throw new Error(L('el puerto serie está cerrado', 'the serial port is closed'));
  cfg = cfg || PLC.cfg;
  const mode = cfg.mode, unit = +cfg.unit;
  SER.rx = [];
  const w = port.writable.getWriter();
  try { await w.write(mbFrame(mode, unit, mbPdu(fc, addr, a2))); } finally { w.releaseLock(); }
  const t0 = performance.now(), tmo = tmoMs || 1000;
  for (;;) {
    if (SER.closing) throw new Error(L('el puerto serie se cerró', 'the serial port was closed'));
    const r = mbParse(mode, unit, fc, Uint8Array.from(SER.rx));
    if (r) return r;
    if (performance.now() - t0 > tmo) {
      const got = SER.rx.length, cs = `${mode.toUpperCase()} ${cfg.baud} ${cfg.fmt} · ${L('estación', 'station')} ${unit}`;
      SER.lastGot = got;
      throw new Error(got
        ? L(`llegaron ${got} bytes que no son una respuesta Modbus válida con ${cs}: el cable funciona pero los parámetros no coinciden; usa «Detectar parámetros»`, `${got} bytes arrived that are not a valid Modbus answer with ${cs}: the cable works but the settings do not match; use "Detect settings"`)
        : L(`el PLC no respondió en 1 s con ${cs}: prueba «Detectar parámetros» o el otro puerto USB-SERIAL, y revisa el cable`, `the PLC did not answer within 1 s with ${cs}: try "Detect settings" or the other USB-SERIAL port, and check the cable`));
    }
    await new Promise(res => { SER.wait = res; setTimeout(res, 30); });
  }
}

/* ---------- transporte vía ESP32 (BLE): MBR / MBW → MBV / MBK / MBE ---------- */
const GW = { seq: 0, pend: null };
function gwXfer(fc, addr, a2) {
  return new Promise((res, rej) => {
    const isW = fc === 5 || fc === 6;
    const cmd = isW ? `MBW,${fc},${addr},${a2}` : `MBR,${fc},${addr},${a2}`;
    const to = setTimeout(() => { GW.pend = null; rej(new Error(L('la ESP32 no respondió al comando Modbus (¿firmware con modbus_gw.py?)', 'the ESP32 did not answer the Modbus command (firmware with modbus_gw.py?)'))); }, 2500);
    GW.pend = { fc, addr, res: v => { clearTimeout(to); GW.pend = null; res(v); }, rej: e => { clearTimeout(to); GW.pend = null; rej(e); } };
    send(cmd, 'MB' + (++GW.seq));
  });
}
function plcOnLine(l) {                                          // respuestas de la ESP32 (o del simulador del modo demo)
  const p = GW.pend; if (!p) return;
  const m = l.split(',');
  if (/^ERR/.test(m[0])) { p.rej(new Error(L('la ESP32 respondió ERR: su firmware no tiene la pasarela modbus_gw.py', 'the ESP32 answered ERR: its firmware has no modbus_gw.py gateway'))); return; }
  if (+m[1] !== p.fc || +m[2] !== p.addr) return;               // respuesta tardía de otra petición
  if (m[0] === 'MBE') { p.rej(new Error(L('error Modbus en la ESP32: ', 'Modbus error on the ESP32: ') + (m[3] || '?'))); return; }
  if (m[0] === 'MBV') p.res((m[3] || '').split(';').filter(x => x !== '').map(Number));
  else if (m[0] === 'MBK') p.res([]);
}

/* ---------- PLC virtual (DVP-20SX2 simulado) ---------- */
const VPLC = { D: new Int16Array(10000), M: new Uint8Array(4096), X: new Uint8Array(256), t0: performance.now() };
function vplcTick() {                                            // replica el programa de ISPSoft
  // en modo demo el PLC "mide" la salida real de la ESP32 virtual (con su error de ganancia y desfase), como un multímetro
  const out = i => (S.mode === 'demo' ? sim.measure(i) : S.ch[i].out);
  const noise = k => Math.round((Math.random() - 0.5) * k);
  const ma = linkUp() ? (S.mode === 'demo' ? sim.measureMA() : modMA(out(2))) : 0;
  VPLC.D[7000] = clamp(Math.round(out(0) / 10 * 2000) + noise(3), -2000, 2000);  // AD_CH0 crudo (±10 V = ±2000)
  VPLC.D[7001] = clamp(Math.round(out(1) / 10 * 2000) + noise(3), -2000, 2000);  // AD_CH1 crudo
  VPLC.D[7002] = clamp(Math.round(ma / 20 * 1000) + noise(2), -1000, 1000);      // AD_CH3 crudo (±20 mA = ±1000)
  VPLC.D[7004] = clamp(Math.round(out(0) * 1000), -32768, 32767);                 // voltaje1 (mV)
  VPLC.D[7005] = clamp(Math.round(out(1) * 1000), -32768, 32767);                 // voltaje2 (mV)
  VPLC.D[7003] = Math.round(VPLC.D[7002] * 20 / 1000);                            // amp4_20 (mA)
  const tC = 24.5 + 1.2 * Math.sin((performance.now() - VPLC.t0) / 40000) + (Math.random() - 0.5) * 0.1;
  const en = PLC.map.find(isNtc) || NTC_ROW;                                       // NTC en el registro del mapa (D1110)
  if (en.area === 'D') VPLC.D[en.index] = clamp(Math.round(plcRaw(en, ntcVolts(en, tC))), -2000, 2000);
}
function vplcXfer(fc, addr, a2) {
  vplcTick();
  const reg = a => plcFromAddr('D', a), coil = a => plcFromAddr('M', a);
  if (fc === 3) { const o = []; for (let k = 0; k < a2; k++) o.push(VPLC.D[reg(addr + k)] || 0); return o; }
  if (fc === 1) { const o = []; for (let k = 0; k < a2; k++) o.push(VPLC.M[coil(addr + k)] || 0); return o; }
  if (fc === 2) { const o = []; for (let k = 0; k < a2; k++) o.push(VPLC.X[addr - PLC_BASE.X + k] || 0); return o; }
  if (fc === 6) { VPLC.D[reg(addr)] = a2 > 32767 ? a2 - 65536 : a2; return []; }
  if (fc === 5) { VPLC.M[coil(addr)] = a2 ? 1 : 0; return []; }
  throw new Error('fc ' + fc);
}
// el simulador de la ESP32 (modo demo) también responde MBR / MBW como lo haría modbus_gw.py
function simModbus(line) {
  const m = line.split(','), fc = +m[1], addr = +m[2], a2 = +m[3];
  try { const v = vplcXfer(fc, addr, a2); return [m[0] === 'MBW' ? `MBK,${fc},${addr}` : `MBV,${fc},${addr},${v.join(';')}`]; }
  catch (e) { return [`MBE,${fc},${addr},1`]; }
}

/* ---------- operaciones ---------- */
let plcQ = Promise.resolve();
function plcXfer(fc, addr, a2) {                                 // una petición a la vez
  const run = async () => {
    const t = PLC.cfg.transport;
    if (t === 'sim') return vplcXfer(fc, addr, a2);
    if (t === 'esp32') { if (!linkUp()) throw new Error(errMsg('E_NO_LINK')); return gwXfer(fc, addr, a2); }
    const pdu = await serialXfer(fc, addr, a2);
    return mbDecode(fc, a2, pdu);
  };
  PLC.qn++;
  const p = plcQ.then(run, run); plcQ = p.catch(() => {}); p.then(() => { PLC.qn--; }, () => { PLC.qn--; }); return p;
}
function plcBlocks() {                                           // agrupa registros/bobinas contiguos para leerlos juntos
  const groups = [];
  const by = {};
  PLC.map.forEach(e => { const a = plcAddr(e.area, e.index); if (Number.isNaN(a)) return; const fc = e.area === 'D' ? 3 : e.area === 'X' ? 2 : 1; (by[fc] = by[fc] || []).push({ e, a }); });
  Object.entries(by).forEach(([fc, arr]) => {
    arr.sort((x, y) => x.a - y.a);
    let g = null;
    arr.forEach(it => {
      if (g && it.a - g.a0 < (fc == 3 ? 24 : 64) && it.a - g.last <= 8) { g.items.push(it); g.last = it.a; }
      else { g = { fc: +fc, a0: it.a, last: it.a, items: [it] }; groups.push(g); }
    });
  });
  return groups;
}
const plcLive = () => PLC.st === 'on' || PLC.st === 'error';
// guarda una lectura; en bobinas y entradas cuenta los flancos de subida (pulsos de los botones)
function plcSet(e, raw, snap) {
  let eng = plcEng(e, raw);
  const prev = PLC.vals[e.key], rise = prev && !prev.raw && raw;
  // pulsos: solo en entradas físicas X (botones)
  if (e.area === 'X' && rise) { const g = PLC.edges[e.key] || (PLC.edges[e.key] = { n: 0, t: 0 }); g.n++; g.t = Date.now(); }
  // enclavamiento Arranque / Paro: el flanco de subida fija el estado (marcha o paro) hasta que se presione el otro
  const ev = e.latch || e.ev;
  if (ev && rise) { PLC.latch = ev === 'set' ? 1 : 0; PLC.latchT = Date.now(); plcLatchRefresh(snap); }
  if (e.latch) eng = PLC.latch === (e.latch === 'set' ? 1 : 0) ? 1 : 0;
  PLC.vals[e.key] = { raw, eng, t: Date.now() };
  if (snap) snap[e.key] = eng;
}
// al cambiar el enclavamiento se actualizan todas las filas enclavadas (la otra se apaga)
function plcLatchRefresh(snap) {
  PLC.map.forEach(x => { if (!x.latch) return; const v = PLC.vals[x.key]; if (!v) return; v.eng = PLC.latch === (x.latch === 'set' ? 1 : 0) ? 1 : 0; if (snap) snap[x.key] = v.eng; });
}
const plcOnOff = (e, v) => ((e.latch ? v.eng : v.raw) ? 'ON' : 'OFF');
// lectura rápida de las entradas X (botones): cada 150 ms (300 ms vía ESP32), sin apilarse con el sondeo normal
async function plcFastPoll() {
  if (!plcLive() || PLC.fbusy || PLC.qn > 1) return;
  const gs = plcBlocks().filter(g => g.fc === 2); if (!gs.length) return;
  PLC.fbusy = true;
  try {
    const snap = {}; let changed = false;
    for (const g of gs) {
      const v = await plcXfer(2, g.a0, g.last - g.a0 + 1);
      g.items.forEach(it => { const raw = v[it.a - g.a0]; if (raw === undefined) return; if (!PLC.vals[it.e.key] || PLC.vals[it.e.key].raw !== raw) changed = true; plcSet(it.e, raw, snap); });
    }
    if (changed) { PLC.hist.push({ t: performance.now(), v: snap }); renderPlcVals(); }
  } catch (e) { /* el sondeo normal informa los errores */ }
  finally { PLC.fbusy = false; }
}
function plcFastSchedule() {
  clearTimeout(PLC.ftimer); PLC.ftimer = null;
  if (!plcLive() || !PLC.map.some(e => e.area === 'X')) return;
  PLC.ftimer = setTimeout(async () => { await plcFastPoll(); plcFastSchedule(); }, document.hidden ? 2000 : PLC.cfg.transport === 'esp32' ? 300 : 150);
}
async function plcPoll(strict) {
  if (!plcLive() || PLC.busy) return;
  PLC.busy = true;
  try {
    const snap = {};
    for (const g of plcBlocks()) {
      if (!plcLive()) return;                                    // desconectado a media lectura
      const qty = g.last - g.a0 + 1;
      const v = await plcXfer(g.fc, g.a0, qty);
      g.items.forEach(it => { const raw = v[it.a - g.a0]; if (raw === undefined) return; plcSet(it.e, raw, snap); });
    }
    PLC.hist.push({ t: performance.now(), v: snap, g: plcGenSnap() }); const cut = performance.now() - 300000; while (PLC.hist.length && PLC.hist[0].t < cut) PLC.hist.shift();
    const wasErr = PLC.st === 'error';
    PLC.lastOk = Date.now(); PLC.ok++; PLC.fail = 0; PLC.err = '';
    if (wasErr) { PLC.st = 'on'; renderPlcRows(); }
    renderPlcVals();
  } catch (e) { if (strict) throw e; if (plcLive()) plcFail(e); }       // tras desconectar no se sobrescribe el motivo
  finally { PLC.busy = false; }
}
// siguiente lectura cuando termina la anterior (nunca se apilan); si falla, espera más (hasta 5 s)
function plcSchedule() {
  clearTimeout(PLC.timer); PLC.timer = null;
  if (PLC.st !== 'on' && PLC.st !== 'error') return;
  const base = Math.max(200, +PLC.cfg.poll || 500);
  const wait = PLC.fail ? Math.min(5000, base * 2 ** Math.min(PLC.fail, 4)) : base;
  PLC.timer = setTimeout(async () => { await plcPoll(); plcSchedule(); }, document.hidden ? Math.max(wait, 2000) : wait);
}
function plcFail(e) {
  PLC.fail++; PLC.err = e.message || String(e);
  if (PLC.st === 'on' && PLC.fail >= 3 && Date.now() - PLC.lastOk > 4000) {
    PLC.st = 'error';                                            // sigue reintentando con espera creciente
    audit('state', `PLC sin respuesta: ${PLC.err}`, `PLC not answering: ${PLC.err}`, { src: 'sys' });
    renderPlcVals();
  }
  renderPlcStatus();
}
function plcLost(e) {                                            // transporte perdido: se desconecta y se avisa una vez
  PLC.err = e.message || String(e);
  toast(L('PLC desconectado: ', 'PLC disconnected: ') + PLC.err, 'bad', 5200);
  plcDisconnect(true);
}
async function plcConnect(port) {
  if (port instanceof Event) port = null;
  if (PLC.st === 'connecting' || PLC.scan) return;               // evita dobles clics
  if (PLC.st === 'on' || PLC.st === 'error') { await plcDisconnect(); return; }
  PLC.st = 'connecting'; PLC.err = ''; PLC.fail = 0; PLC.ok = 0; renderPlc();
  try {
    if (PLC.cfg.transport === 'serial') await serialOpen(port);
    if (PLC.cfg.transport === 'esp32' && !linkUp()) throw new Error(errMsg('E_NO_LINK'));
    PLC.st = 'on'; PLC.hist = []; PLC.vals = {}; PLC.lastOk = Date.now();
    await plcPoll(true);                                         // la primera lectura debe responder
    PLC.edges = {}; PLC.latch = null; plcSchedule(); plcFastSchedule();
    audit('state', `PLC conectado (${plcTxName()})`, `PLC connected (${plcTxName()})`, { src: 'ui' });
    toast(L('PLC conectado: ', 'PLC connected: ') + plcTxName(), 'ok');
  } catch (e) {
    clearTimeout(PLC.timer); PLC.timer = null;
    PLC.st = 'off'; PLC.err = e.message || String(e);
    if (PLC.cfg.transport === 'serial') await serialClose();
    if (e && (e.name === 'NotFoundError' || e.name === 'AbortError')) PLC.err = e.name === 'AbortError' ? PLC.err : '';          // el usuario cerró el selector de puertos
    else toast(L('No se pudo conectar al PLC: ', 'Could not connect to the PLC: ') + PLC.err, 'bad', 5200);
  }
  renderPlc();
}
async function plcDisconnect(quiet) {
  clearTimeout(PLC.timer); PLC.timer = null; clearTimeout(PLC.ftimer); PLC.ftimer = null;
  const was = PLC.st; PLC.st = 'off';                            // primero se detiene el sondeo…
  if (SER.port) { SER.closing = true; if (SER.wait) SER.wait(); }  // la lectura en curso se corta sin esperar su tiempo límite
  await Promise.race([plcQ, sleep(2500)]);                        // …se espera la petición en curso…
  if (PLC.cfg.transport === 'serial') await serialClose();       // …y luego se cierra el puerto
  if (GW.pend) GW.pend.rej(new Error('disconnected'));
  renderPlc();
  if (was !== 'off' && !quiet) audit('state', 'PLC desconectado', 'PLC disconnected', { src: 'ui' });
  else if (quiet) audit('state', `PLC desconectado: ${PLC.err}`, `PLC disconnected: ${PLC.err}`, { src: 'sys' });
}
// Prueba velocidades, modos y formatos en el puerto elegido y se conecta con el primero que responde.
// Una excepción Modbus también cuenta: el PLC contestó, así que los parámetros son correctos.
async function plcScan() {
  if (PLC.scan) { PLC.scan.stop = true; return; }
  if (plcLive() || PLC.st === 'connecting') return;
  let port;
  try { port = await serialPick(); }
  catch (e) { if (e.name !== 'NotFoundError') toast(e.message, 'bad', 5200); return; }
  const units = [...new Set([+PLC.cfg.unit || 1, 1])];
  const fmts = [['ascii', '7E1'], ['rtu', '8E1'], ['rtu', '8N1'], ['ascii', '8E1'], ['ascii', '8N1'], ['rtu', '8N2'], ['ascii', '7O1'], ['rtu', '8O1'], ['ascii', '8O1'], ['ascii', '8N2']];
  const bauds = [9600, 19200, 38400, 57600, 115200, 4800];
  const tries = [];
  tries.push({ mode: PLC.cfg.mode, baud: +PLC.cfg.baud, fmt: PLC.cfg.fmt, unit: +PLC.cfg.unit || 1 });
  bauds.forEach(baud => fmts.forEach(([mode, fmt]) => units.forEach(unit => tries.push({ mode, baud, fmt, unit }))));
  const seen = new Set(), list = tries.filter(t => { const k = `${t.mode}${t.baud}${t.fmt}${t.unit}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const d0 = PLC.map.find(e => e.area === 'D' && !Number.isNaN(plcAddr(e.area, e.index)));
  const addr = d0 ? plcAddr('D', d0.index) : 0x1000;
  PLC.scan = { stop: false }; PLC.err = ''; renderPlc();
  let found = null, bytes = 0, k = 0, lastErr = '';
  try {
    for (const t of list) {
      if (PLC.scan.stop) break;
      k++;
      $('#plcInfo').textContent = L(`Probando ${t.mode.toUpperCase()} ${t.baud} ${t.fmt} · estación ${t.unit} (${k}/${list.length})…`, `Trying ${t.mode.toUpperCase()} ${t.baud} ${t.fmt} · station ${t.unit} (${k}/${list.length})…`);
      try { await serialOpenPort(port, t); }
      catch (e) { lastErr = e.message; if (/ocupado|busy|6 s/.test(e.message)) throw e; continue; }
      try { await serialXfer(3, addr, 1, Math.max(350, Math.round(4e6 / t.baud)), t); found = t; }
      catch (e) { if (e.mbx) found = t; else bytes += SER.rx.length; }
      await serialClose();
      if (found) break;
    }
  } catch (e) { lastErr = e.message; try { await serialClose(); } catch (e2) {} }
  const stopped = PLC.scan.stop; PLC.scan = null;
  if (found) {
    Object.assign(PLC.cfg, { mode: found.mode, baud: found.baud, fmt: found.fmt, unit: found.unit, transport: 'serial' });
    store.set('plc_cfg', PLC.cfg);
    audit('state', `PLC detectado: ${found.mode.toUpperCase()} ${found.baud} ${found.fmt} · estación ${found.unit}`, `PLC detected: ${found.mode.toUpperCase()} ${found.baud} ${found.fmt} · station ${found.unit}`, { src: 'ui' });
    toast(L(`El PLC respondió con ${found.mode.toUpperCase()} ${found.baud} ${found.fmt} · estación ${found.unit}`, `The PLC answered with ${found.mode.toUpperCase()} ${found.baud} ${found.fmt} · station ${found.unit}`), 'ok', 5200);
    renderPlc();
    await plcConnect(port);
    return;
  }
  PLC.err = stopped ? L('búsqueda detenida', 'search stopped')
    : /ocupado|busy|6 s/.test(lastErr) ? lastErr
    : bytes ? L(`ninguna combinación respondió, pero llegaron ${bytes} bytes: el cable recibe algo. Revisa la estación (D1121 en el PLC), que el puerto del PLC sea esclavo Modbus y no maestro (MODRW), y el sentido A/B del RS-485.`, `no combination answered, but ${bytes} bytes arrived: the cable receives something. Check the station (D1121 in the PLC), that the PLC port is a Modbus slave and not a master (MODRW), and the RS-485 A/B polarity.`)
    : L(`ninguna combinación respondió y no llegó ningún byte: lo más probable es que ese COM no sea el del PLC (prueba el otro USB-SERIAL) o que el cable no esté bien (TX/RX en RS-232, A/B y GND en RS-485).`, `no combination answered and not a single byte arrived: most likely that COM is not the PLC (try the other USB-SERIAL) or the wiring is wrong (TX/RX on RS-232, A/B and GND on RS-485).`);
  if (!stopped) toast(L('Detección sin respuesta: ', 'Detection without answer: ') + PLC.err, 'bad', 8000);
  renderPlc();
}
const plcTxName = () => (PLC.cfg.transport === 'remote' ? L('sesión compartida', 'shared session') + (SHARE.tx ? ' · ' + ({ serial: L('USB / serie en la laptop', 'USB / serial on the laptop'), esp32: L('vía ESP32', 'via ESP32'), sim: L('PLC simulado', 'simulated PLC') }[SHARE.tx] || '') : '')
  : { serial: L('USB / serie', 'USB / serial'), esp32: L('vía ESP32', 'via ESP32'), sim: L('PLC simulado', 'simulated PLC') }[PLC.cfg.transport]);

/* ---------- escritura validada (UI y comandos de IA) ---------- */
function plcFind(area, index) { return PLC.map.find(e => e.area === String(area).toUpperCase() && +e.index === +index); }
function validatePlc(w) {
  if (!w || !w.area || w.index == null || !isFinite(+w.index)) return { ok: false, code: 'E_PARSE' };
  if (LAB.state === 'SAFE_STOP') return { ok: false, code: 'E_LATCHED' };
  if (!plcOn()) return { ok: false, code: 'E_PLC_OFF' };
  const e = plcFind(w.area, w.index);
  if (!e || !e.write || isNtc(e)) return { ok: false, code: 'E_PLC_RO', d: { reg: `${String(w.area).toUpperCase()}${w.index}` } };
  if (Number.isNaN(plcAddr(e.area, e.index))) return { ok: false, code: 'E_HW_LIMIT', d: { lim: L('dirección fuera del rango del DVP-20SX2', 'address outside the DVP-20SX2 range') } };
  if (isCoil(e)) {
    const v = w.value === true || +w.value >= 1 || /^(on|true|1)$/i.test(String(w.value)) ? 1 : 0;
    return { ok: true, plan: { kind: 'plc', e: e.key, raw: v, eng: v } };
  }
  const eng = +w.value;
  if (!isFinite(eng)) return { ok: false, code: 'E_PARSE' };
  const lo = e.wmin != null ? +e.wmin : Math.min(e.emin, e.emax), hi = e.wmax != null ? +e.wmax : Math.max(e.emin, e.emax);
  if (eng < lo || eng > hi) return { ok: false, code: 'E_OUT_OF_RANGE', d: { prof: `${plcName(e)} (${e.name})`, what: `${fmt(eng, 2)} ${e.unit}`, lim: `${lo} – ${hi} ${e.unit}` } };
  const raw = plcRaw(e, eng);
  if (raw < -32768 || raw > 32767) return { ok: false, code: 'E_HW_LIMIT', d: { lim: '16 bit' } };
  return { ok: true, plan: { kind: 'plc', e: e.key, raw, eng } };
}
async function plcWrite(plan, src) {
  const e = PLC.map.find(x => x.key === plan.e);
  if (PLC.cfg.transport === 'remote') { shareSend({ t: 'plcw', key: plan.e, value: plan.eng }); return true; }   // invitado: escribe la laptop
  const v = validatePlc({ area: e.area, index: e.index, value: plan.eng });
  if (!v.ok) { toast(`${v.code}: ${errMsg(v.code, v.d)}`, 'bad', 4200); return false; }
  try {
    const a = plcAddr(e.area, e.index);
    if (isCoil(e)) await plcXfer(5, a, plan.raw ? 0xFF00 : 0); else await plcXfer(6, a, plan.raw & 0xFFFF);
    audit('exec', `PLC ${plcName(e)} (${e.name}) ← ${isCoil(e) ? (plan.raw ? 'ON' : 'OFF') : fmt(plan.eng, 2) + ' ' + e.unit + ' (' + plan.raw + ')'}`,
      `PLC ${plcName(e)} (${e.name}) ← ${isCoil(e) ? (plan.raw ? 'ON' : 'OFF') : fmt(plan.eng, 2) + ' ' + e.unit + ' (' + plan.raw + ')'}`, { src: src || 'ui' });
    toast(L('Escrito en el PLC: ', 'Written to the PLC: ') + plcName(e), 'ok');
    setTimeout(() => { if (plcOn()) plcPoll(); }, 120);
    return true;
  } catch (err) { toast(L('No se pudo escribir en el PLC: ', 'Could not write to the PLC: ') + err.message, 'bad', 4200); return false; }
}
function plcPlanText(plan) {
  const e = PLC.map.find(x => x.key === plan.e);
  return `${plcName(e)} · ${e.name} ← ${isCoil(e) ? (plan.raw ? 'ON' : 'OFF') : `${fmt(plan.eng, 2)} ${e.unit} (raw ${plan.raw})`}`;
}

/* ---------- telemetría para la IA ---------- */
function plcTelemetry() {
  const gen = {
    link: S.mode, state: LAB.state, active_output: LAB.prof.label,
    outputs: { AO1_0_10V: +fmt(S.ch[0].out, 3), AO2_0_5_4_5V: +fmt(S.ch[1].out, 3), AO3_0_5V: +fmt(S.ch[2].out, 3), loop_4_20mA: +fmt(modMA(S.ch[2].out), 3) },
    setpoints: { AO1: S.ch[0].sp, AO2: S.ch[1].sp, AO3: S.ch[2].sp }, enabled: S.ch.map(c => c.en),
  };
  const plc = { connected: plcOn(), transport: PLC.cfg.transport, error: PLC.err || null, readings: PLC.map.map(e => {
    const v = PLC.vals[e.key];
    const ed = PLC.edges[e.key];
    return { reg: plcName(e), modbus: plcAddr(e.area, e.index), name: e.name, value: v && isFinite(v.eng) ? +fmt(v.eng, 3) : null, unit: isCoil(e) ? 'bool' : plcUnit(e), raw: v ? v.raw : null,
      writable: !!e.write && !isNtc(e), kind: e.area === 'X' ? 'physical input' : isCoil(e) ? 'coil' : isNtc(e) ? 'NTC temperature (Beta)' : 'register',
      range: isCoil(e) ? null : isNtc(e) ? plcRange(e) : [e.wmin ?? e.emin, e.wmax ?? e.emax], resolution: isCoil(e) || isNtc(e) ? null : +fmt(plcRes(e), 4), linked_to: e.link || null,
      presses: ed ? { count: ed.n, last_s_ago: +fmt((Date.now() - ed.t) / 1000, 1) } : undefined };
  }) };
  return { generator: gen, plc };
}
// diagnóstico local (sin IA): compara lo que manda el generador contra lo que lee el PLC
function localDiagnose() {
  const lines = [], esp = [];
  if (!plcOn()) return L('El PLC no está conectado: conéctalo en la tarjeta PLC Delta para poder comparar lecturas.', 'The PLC is not connected: connect it in the Delta PLC card to compare readings.');
  PLC.map.forEach(e => {
    const v = PLC.vals[e.key]; if (!v) return;
    if (isCoil(e)) { const ed = PLC.edges[e.key]; lines.push(`${plcName(e)} ${e.name}: ${plcOnOff(e, v)}${e.latch ? L(' (enclavado)', ' (latched)') : ''}${ed ? L(` · ${ed.n} pulsos, el último hace ${fmt((Date.now() - ed.t) / 1000, 0)} s`, ` · ${ed.n} presses, last ${fmt((Date.now() - ed.t) / 1000, 0)} s ago`) : ''}`); return; }
    if (isNtc(e)) { lines.push(`${plcName(e)} ${e.name}: ${isFinite(v.eng) ? fmt(v.eng, 1) + ' °C' : L('sin lectura válida (¿NTC desconectado?)', 'no valid reading (NTC disconnected?)')}`); if (!isFinite(v.eng)) esp.push(L(`El NTC en ${plcName(e)} da un voltaje fuera del divisor: revisa el cableado o los parámetros (Vs, R fija) en el mapa.`, `The NTC on ${plcName(e)} gives a voltage outside the divider: check the wiring or the parameters (Vs, fixed R) in the map.`)); return; }
    let s = `${plcName(e)} ${e.name}: ${fmt(v.eng, 2)} ${e.unit}`;
    const p = e.link && PROFILES[e.link];
    if (p) {
      const sent = p.kind === 'V' ? S.ch[p.ch].out : modMA(S.ch[p.ch].out);
      const span = (p.max - p.min) / 1000, err = (v.eng - sent) / span * 100;
      s += L(` · generador ${fmt(sent, 2)} ${e.unit} · error ${err >= 0 ? '+' : ''}${fmt(err, 1)} % FS`, ` · generator ${fmt(sent, 2)} ${e.unit} · error ${err >= 0 ? '+' : ''}${fmt(err, 1)} % FS`);
      const tol = plcRes(e) / 2 / span * 100 + 2, res = plcRes(e);
      if (res > span / 100) esp.push(L(`${plcName(e)} tiene resolución de ${fmt(res, 2)} ${e.unit} por cuenta: para ver decimales escala el valor en el PLC (p. ej. ×100) y ajusta RAW MAX en el mapa.`, `${plcName(e)} has a resolution of ${fmt(res, 2)} ${e.unit} per count: to see decimals scale the value in the PLC (e.g. ×100) and adjust RAW MAX in the map.`));
      if (Math.abs(err) > tol) esp.push(L(`${e.name} difiere ${fmt(Math.abs(err), 1)} % del valor enviado: revisa calibración, escala del canal o cableado.`, `${e.name} differs ${fmt(Math.abs(err), 1)} % from the value sent: check calibration, channel scaling or wiring.`));
      if (p.kind === 'mA' && v.eng < 3.5) esp.push(L('La corriente leída está bajo 4 mA: lazo abierto, falta el puente V+ ↔ I+ o el canal no está en modo corriente.', 'The current read is below 4 mA: open loop, missing V+ ↔ I+ jumper or the channel is not in current mode.'));
    }
    lines.push(s);
  });
  return lines.join('\n') + '\n' + (esp.length ? esp.join('\n') : L('Sin desviaciones relevantes (dentro de ±½ cuenta del registro + 2 % de escala).', 'No relevant deviations (within ±½ register count + 2 % of full scale).'));
}

/* ---------- interfaz ---------- */
function renderPlcStatus() {
  const chip = $('#plcChip'); if (!chip) return;
  chip.dataset.s = PLC.st;
  chip.querySelector('span').textContent = { off: L('Desconectado', 'Disconnected'), connecting: L('Conectando…', 'Connecting…'), on: L('En línea', 'Online'), error: L('Error', 'Error') }[PLC.st];
  $('#plcConn').textContent = plcLive() ? L('Desconectar', 'Disconnect') : L('Conectar PLC', 'Connect PLC');
  $('#plcConn').classList.toggle('on', plcLive());
  const sc = $('#plcScan');
  if (sc) {
    sc.hidden = PLC.cfg.transport !== 'serial' || plcLive();
    sc.textContent = PLC.scan ? L('Detener búsqueda', 'Stop search') : L('Detectar parámetros', 'Detect settings');
    sc.title = L('Prueba velocidades, ASCII/RTU y formatos en el puerto que elijas y se conecta con el que responda', 'Tries baud rates, ASCII/RTU and formats on the port you pick and connects with the one that answers');
  }
  $('#plcConn').disabled = !!PLC.scan;
  const age = PLC.lastOk ? ((Date.now() - PLC.lastOk) / 1000).toFixed(1) : '—';
  $('#plcInfo').textContent = plcLive()
    ? L(`${plcTxName()}${PLC.cfg.transport === 'serial' && SER.desc ? ' (' + SER.desc + ')' : ''} · ${PLC.cfg.mode.toUpperCase()} ${PLC.cfg.baud} ${PLC.cfg.fmt} · estación ${PLC.cfg.unit} · lecturas ${PLC.ok} · última hace ${age} s${PLC.err ? ' · ' + PLC.err : ''}`,
        `${plcTxName()}${PLC.cfg.transport === 'serial' && SER.desc ? ' (' + SER.desc + ')' : ''} · ${PLC.cfg.mode.toUpperCase()} ${PLC.cfg.baud} ${PLC.cfg.fmt} · station ${PLC.cfg.unit} · reads ${PLC.ok} · last ${age} s ago${PLC.err ? ' · ' + PLC.err : ''}`)
    : PLC.err ? PLC.err : L('Elige el transporte y pulsa Conectar PLC.', 'Pick the transport and press Connect PLC.');
}
function renderPlc() {
  if (!$('#plcCard')) return;
  const txN = { serial: L('USB / serie', 'USB / serial'), esp32: L('Vía ESP32', 'Via ESP32'), sim: L('PLC simulado', 'Simulated PLC') };
  $$('#plcTx button').forEach(b => { b.textContent = txN[b.dataset.t]; b.classList.toggle('on', b.dataset.t === PLC.cfg.transport); b.disabled = plcLive() || PLC.st === 'connecting'; });
  [...$('#plcFmt').options].forEach(o => { o.disabled = PLC.cfg.mode === 'rtu' && /^7/.test(o.value); });
  $('#plcMode').value = PLC.cfg.mode; $('#plcBaud').value = String(PLC.cfg.baud); $('#plcFmt').value = PLC.cfg.fmt; $('#plcUnit').value = PLC.cfg.unit; $('#plcPoll').value = PLC.cfg.poll;
  ['#plcMode', '#plcBaud', '#plcFmt', '#plcUnit'].forEach(s => { $(s).disabled = plcLive() || PLC.cfg.transport === 'sim'; });
  const txHint = { serial: L('Laptop con Chrome o Edge: cable USB del DVP-20SX2 (puerto virtual COM) o adaptador USB-RS485/232. Reemplaza al VI de LabVIEW.', 'Laptop with Chrome or Edge: DVP-20SX2 USB cable (virtual COM port) or a USB-RS485/232 adapter. Replaces the LabVIEW VI.'),
    esp32: L('Celular o laptop: la ESP32 hace de maestro Modbus por RS-485 (módulo MAX485 al COM2 del PLC) con firmware/modbus_gw.py.', 'Phone or laptop: the ESP32 acts as Modbus master over RS-485 (MAX485 module to PLC COM2) with firmware/modbus_gw.py.'),
    sim: L('DVP-20SX2 virtual con el programa de ISPSoft: mide las salidas del generador y las escala en D7003–D7005. Ideal para la demo.', 'Virtual DVP-20SX2 running the ISPSoft program: measures the generator outputs and scales them into D7003–D7005. Ideal for the demo.') }[PLC.cfg.transport];
  $('#plcTxHint').textContent = txHint;
  renderPlcStatus(); renderPlcRows(); renderPlcVals(); renderPlcMap(); renderPlcViz();
}
function renderPlcRows() {
  const box = $('#plcRows');
  box.innerHTML = PLC.map.map((e, k) => {
    const addr = plcAddr(e.area, e.index), col = seriesColor(k);
    const how = e.area === 'D' ? (e.index < 4096 ? `4096 + ${e.index}` : `36864 + (${e.index} − 4096)`) : e.area === 'M' ? (e.index < 1536 ? `2048 + ${e.index}` : `45056 + (${e.index} − 1536)`) : `${e.area === 'X' ? 1024 : 1280} + ${e.index}₈`;
    const fc = e.area === 'D' ? (e.write ? 'FC03 / FC06' : 'FC03') : e.area === 'X' ? 'FC02' : e.write ? 'FC01 / FC05' : 'FC01';
    const tipA = L(`Dirección Modbus ${addr} = ${how} · ${fc}${e.write ? ' · se puede escribir (con validación)' : ' · solo lectura'}`, `Modbus address ${addr} = ${how} · ${fc}${e.write ? ' · writable (validated)' : ' · read only'}`);
    const acal = !e.write && !isCoil(e) && !isNtc(e) && e.link && PROFILES[e.link] && plcRes(e) <= (PROFILES[e.link].max - PROFILES[e.link].min) / 1000 * 0.005
      ? `<button class="btn sm ghost plc-acal" type="button" data-k="${e.key}" data-tip="${escAttr(L(`Recorre la salida ${PROFILES[e.link].label} en 5 puntos, compara con lo que lee ${plcName(e)} y propone la corrección (C=a,b) para que coincidan. Pide confirmación antes de mover la salida y antes de guardar.`, `Steps the ${PROFILES[e.link].label} output through 5 points, compares with what ${plcName(e)} reads and proposes the correction (C=a,b) so they match. Asks for confirmation before moving the output and before storing.`))}">${L('Calibrar con el PLC', 'Calibrate with the PLC')}</button>` : '';
    const ctl = !e.write ? acal : isCoil(e)
      ? `<label class="switch plc-sw" style="--c:${col}"><input type="checkbox" data-k="${e.key}"><span class="track"><span class="knob"></span></span></label>`
      : `<div class="plc-w"><input type="text" inputmode="decimal" data-k="${e.key}" placeholder="${e.wmin ?? e.emin}–${e.wmax ?? e.emax}"><button class="btn sm" type="button" data-k="${e.key}">${L('Escribir', 'Write')}</button></div>`;
    return `<div class="plc-row" data-k="${e.key}" style="--c:${col}">
      <div class="pr-name"><i></i><b>${escapeHtml(e.name)}</b><small tabindex="0" data-tip="${escAttr(tipA)}">${plcName(e)} · ${addr} · 0x${addr.toString(16).toUpperCase()}${e.write ? ' · ' + L('escritura', 'write') : ''}</small></div>
      <div class="pr-val" tabindex="0"><b class="pv">—</b><span class="pu">${isCoil(e) ? '' : escapeHtml(plcUnit(e))}</span><small class="pr">raw —</small></div>
      <div class="pr-cmp"><span class="cmp-t"></span><span class="cmp-fix"></span></div>${ctl}</div>`;
  }).join('');
  $$('#plcRows .plc-w button').forEach(b => b.addEventListener('click', () => {
    const inp = b.parentElement.querySelector('input'), e = PLC.map.find(x => x.key === b.dataset.k), val = parseNum(inp.value);
    const v = validatePlc({ area: e.area, index: e.index, value: val });
    if (!v.ok) { toast(`${v.code}: ${errMsg(v.code, v.d)}`, 'bad', 4200); return; }
    plcWrite(v.plan, 'ui');
  }));
  $$('#plcRows .plc-sw input').forEach(c => c.addEventListener('change', () => {
    const e = PLC.map.find(x => x.key === c.dataset.k);
    const v = validatePlc({ area: e.area, index: e.index, value: c.checked ? 1 : 0 });
    if (!v.ok) { c.checked = !c.checked; toast(`${v.code}: ${errMsg(v.code, v.d)}`, 'bad', 4200); return; }
    plcWrite(v.plan, 'ui');
  }));
  $$('#plcRows .plc-acal').forEach(b => b.addEventListener('click', () => {
    const e = PLC.map.find(x => x.key === b.dataset.k), p = PROFILES[e.link];
    const cmd = { intent: 'auto_calibrate', profile_hint: p.hint, rationale: L(`Calibración automática de ${p.label} con ${plcName(e)}.`, `Automatic calibration of ${p.label} with ${plcName(e)}.`) };
    showConfirm(cmd, validate(cmd), L(`Calibrar ${p.label} con el PLC`, `Calibrate ${p.label} with the PLC`), 'UI');
    $('#aiCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));
  $$('#plcRows .pr-cmp').forEach(cm => cm.addEventListener('click', ev => {   // sugerencia de escala (×10ⁿ)
    const b = ev.target.closest('.plc-fix'); if (!b) return;
    const e = PLC.map.find(x => x.key === b.dataset.k), f = +b.dataset.f; if (!e || !f) return;
    e.rmin *= f; e.rmax *= f; savePlcMap();
    audit('state', `Escala de ${plcName(e)}: RAW ${e.rmin}–${e.rmax} → ${e.emin}–${e.emax} ${e.unit}`, `Scale of ${plcName(e)}: RAW ${e.rmin}–${e.rmax} → ${e.emin}–${e.emax} ${e.unit}`, { src: 'ui' });
    toast(L(`${plcName(e)}: RAW ${e.rmin}–${e.rmax} = ${e.emin}–${e.emax} ${e.unit}`, `${plcName(e)}: RAW ${e.rmin}–${e.rmax} = ${e.emin}–${e.emax} ${e.unit}`), 'ok');
    PLC.vals[e.key] && (PLC.vals[e.key].eng = plcEng(e, PLC.vals[e.key].raw));
    PLC.hist = []; renderPlc();
  }));
}
const setHtml = (el, html) => { if (el._h !== html) { el.innerHTML = html; el._h = html; } };
function renderPlcVals() {
  PLC.map.forEach(e => {
    const row = $(`#plcRows .plc-row[data-k="${e.key}"]`); if (!row) return;
    const v = PLC.vals[e.key];
    row.querySelector('.pv').textContent = v ? (isCoil(e) ? plcOnOff(e, v) : isFinite(v.eng) ? fmt(v.eng, isNtc(e) ? 1 : 2) : '—') : '—';
    row.querySelector('.pr').textContent = e.latch ? L('enclavado · botón ', 'latched · button ') + (v ? (v.raw ? L('presionado', 'pressed') : L('suelto', 'released')) : '—') : 'raw ' + (v ? v.raw : '—');
    row.classList.toggle('stale', !plcOn());
    const sw = row.querySelector('.plc-sw input'); if (sw && v && document.activeElement !== sw) sw.checked = !!v.raw;
    const cmp = row.querySelector('.pr-cmp'), p = e.link && PROFILES[e.link], val = row.querySelector('.pr-val');
    if (v && isNtc(e)) { const n = Object.assign({}, NTC_DEF, e.ntc || {}), vv = plcLin(e, v.raw); val.dataset.tip = L(`raw ${v.raw} → ${fmt(vv, 3)} V en el divisor (Vs ${n.vs} V, R fija ${n.rfix} Ω, NTC a ${n.pos === 'high' ? 'Vs' : 'GND'}) → R₂₅ ${n.r0} Ω, β ${n.beta} → ${isFinite(v.eng) ? fmt(v.eng, 2) + ' °C' : 'fuera del divisor'}`, `raw ${v.raw} → ${fmt(vv, 3)} V at the divider (Vs ${n.vs} V, fixed R ${n.rfix} Ω, NTC to ${n.pos === 'high' ? 'Vs' : 'GND'}) → R₂₅ ${n.r0} Ω, β ${n.beta} → ${isFinite(v.eng) ? fmt(v.eng, 2) + ' °C' : 'outside the divider'}`); }
    else if (v && !isCoil(e)) val.dataset.tip = L(`raw ${v.raw} → ${e.emin} + (${v.raw} − ${e.rmin}) × (${e.emax} − ${e.emin}) / (${e.rmax} − ${e.rmin}) = ${fmt(v.eng, 3)} ${e.unit} · resolución ${fmt(plcRes(e), 4)} ${e.unit} por cuenta`, `raw ${v.raw} → ${e.emin} + (${v.raw} − ${e.rmin}) × (${e.emax} − ${e.emin}) / (${e.rmax} − ${e.rmin}) = ${fmt(v.eng, 3)} ${e.unit} · resolution ${fmt(plcRes(e), 4)} ${e.unit} per count`);
    else if (v) val.dataset.tip = L(`Bobina ${plcName(e)}: ${v.raw ? 'activada (1)' : 'desactivada (0)'}`, `Coil ${plcName(e)}: ${v.raw ? 'on (1)' : 'off (0)'}`);
    // valor muy fuera de la escala del mapa: sugiere multiplicar RAW MIN/MAX por 10ⁿ (un clic, el usuario decide)
    let fix = '';
    if (v && !isCoil(e) && !isNtc(e)) {
      const ref = Math.max(Math.abs(e.rmin), Math.abs(e.rmax)) || 1, ratio = Math.abs(v.raw) / ref;
      if (ratio >= 5) {
        const f = 10 ** Math.ceil(Math.log10(ratio) - 0.02);        // potencia de 10 que deja el valor dentro de la escala
        fix = `<button class="btn xs plc-fix" type="button" data-k="${e.key}" data-f="${f}" data-tip="${escAttr(L(`El PLC manda valores unas ${f} veces mayores que la escala del mapa (RAW ${e.rmin}–${e.rmax}). Un clic cambia RAW a ${e.rmin * f}–${e.rmax * f} = ${e.emin}–${e.emax} ${e.unit}. Se puede revertir en el Mapa de registros.`, `The PLC sends values about ${f} times larger than the map scale (RAW ${e.rmin}–${e.rmax}). One click changes RAW to ${e.rmin * f}–${e.rmax * f} = ${e.emin}–${e.emax} ${e.unit}. It can be undone in the Register map.`))}">${L('Escala', 'Scale')} ×${f}</button>`;
      }
    }
    if (p && v) {
      const sent = p.kind === 'V' ? S.ch[p.ch].out : modMA(S.ch[p.ch].out), span = (p.max - p.min) / 1000, err = (v.eng - sent) / span * 100;
      const tol = plcRes(e) / 2 / span * 100 + 1;                // ±½ cuenta del registro + 1 %
      cmp.querySelector('.cmp-t').dataset.tip = L(`Diferencia entre lo que lee el PLC y lo que manda el generador (${p.label}), en % de la escala de la salida. Verde: dentro de ±½ cuenta del registro + 1 %.`, `Difference between what the PLC reads and what the generator sends (${p.label}), in % of the output scale. Green: within ±½ register count + 1 %.`);
      setHtml(cmp.querySelector('.cmp-t'), `${L('generador', 'generator')} <b>${fmt(sent, 2)} ${p.kind === 'V' ? 'V' : 'mA'}</b> · <b class="${Math.abs(err) < tol ? 'e-ok' : Math.abs(err) < tol + 1.5 ? 'e-mid' : 'e-bad'}">${Math.abs(err) >= 1000 ? (err > 0 ? '>' : '<') + ' ' + (err > 0 ? '+' : '−') + '999' : (err >= 0 ? '+' : '') + fmt(err, 1)} % FS</b>`);
    } else if (isCoil(e) && PLC.edges[e.key]) {                 // botones: pulsos detectados aunque sean breves
      const ed = PLC.edges[e.key], ago = (Date.now() - ed.t) / 1000;
      cmp.querySelector('.cmp-t').dataset.tip = L('Flancos de subida detectados (OFF → ON) desde que se conectó el PLC. Las entradas X se leen cada 150 ms.', 'Rising edges detected (OFF → ON) since the PLC was connected. X inputs are read every 150 ms.');
      setHtml(cmp.querySelector('.cmp-t'), `<span class="${ago < 2 ? 'e-ok' : ''}">${L('pulsado', 'pressed')} <b>${ed.n}</b> ${ed.n === 1 ? L('vez', 'time') : L('veces', 'times')} · ${L('último hace', 'last')} <b>${ago < 60 ? fmt(ago, 1) + ' s' : fmt(ago / 60, 0) + ' min'}</b>${L('', ' ago')}</span>`);
    } else { delete cmp.querySelector('.cmp-t').dataset.tip; setHtml(cmp.querySelector('.cmp-t'), ''); }
    setHtml(cmp.querySelector('.cmp-fix'), fix);
  });
  renderPlcStatus();
}
const PLC_VIS = { on: true };
function renderPlcMap() {
  const box = $('#plcMap'); if (!box) return;
  const A = ['D', 'M', 'X', 'Y'];
  const head = [['name', L('Nombre', 'Name')], ['area', L('Área', 'Area')], ['idx', '#'], ['addr', 'Modbus'], ['num', 'raw min'], ['num', 'raw max'],
    ['num', L('ing. min', 'eng. min')], ['num', L('ing. max', 'eng. max')], ['unit', L('Unidad', 'Unit')], ['wr', L('Escritura · rango', 'Write · range')], ['link', L('Vínculo', 'Link')], ['conv', L('Conversión', 'Conversion')], ['del', '']];
  box.innerHTML = `<table class="plc-map"><colgroup>${head.map(([c]) => `<col class="c-${c}">`).join('')}</colgroup>
    <thead><tr>${head.map(([c, t]) => `<th class="c-${c}">${t}</th>`).join('')}</tr></thead><tbody>${
    PLC.map.map((e, k) => {
      const addr = plcAddr(e.area, e.index), coil = isCoil(e), dis = coil ? 'disabled' : '';
      return `<tr data-i="${k}">
      <td><input data-f="name" value="${escapeHtml(e.name)}" aria-label="${L('Nombre', 'Name')}"></td>
      <td><select data-f="area" aria-label="${L('Área', 'Area')}">${A.map(a => `<option ${a === e.area ? 'selected' : ''}>${a}</option>`).join('')}</select></td>
      <td><input data-f="index" value="${e.index}" inputmode="numeric" aria-label="#"></td>
      <td class="pm-addr${Number.isNaN(addr) ? ' bad' : ''}">${Number.isNaN(addr) ? L('fuera de rango', 'out of range') : `${addr}<small>0x${addr.toString(16).toUpperCase()}</small>`}</td>
      ${['rmin', 'rmax', 'emin', 'emax'].map(f => `<td><input data-f="${f}" value="${coil ? '' : e[f] ?? ''}" inputmode="decimal" ${dis} aria-label="${f}"></td>`).join('')}
      <td><input data-f="unit" value="${coil ? '' : escapeHtml(e.unit || '')}" ${dis} aria-label="${L('Unidad', 'Unit')}"></td>
      <td><div class="pm-wr"><label class="pm-chk"><input type="checkbox" data-f="write" ${e.write ? 'checked' : ''} ${/[XY]/.test(e.area) ? 'disabled' : ''}><span>${L('sí', 'yes')}</span></label>${coil ? '' : `<input data-f="wmin" value="${e.wmin ?? ''}" inputmode="decimal" placeholder="min" ${e.write ? '' : 'disabled'} aria-label="min"><em>–</em><input data-f="wmax" value="${e.wmax ?? ''}" inputmode="decimal" placeholder="max" ${e.write ? '' : 'disabled'} aria-label="max">`}</div></td>
      <td><select data-f="link" ${coil ? 'disabled' : ''} aria-label="${L('Vínculo', 'Link')}"><option value="">—</option>${Object.values(PROFILES).map(p => `<option value="${p.id}" ${e.link === p.id ? 'selected' : ''}>${p.label}</option>`).join('')}</select></td>
      <td>${e.area === 'X' ? `<select data-f="latch" aria-label="${L('Conversión', 'Conversion')}" data-tip="${escAttr(L('Cómo se muestra el botón: tal cual (solo mientras se presiona), o enclavado como en el programa (Arranque enclava, Paro desenclava)', 'How the button is shown: as is (only while pressed), or latched like the program (Start latches, Stop releases)'))}"><option value="">${L('pulso', 'pulse')}</option><option value="set" ${e.latch === 'set' ? 'selected' : ''}>${L('enclava (arranque)', 'latch (start)')}</option><option value="reset" ${e.latch === 'reset' ? 'selected' : ''}>${L('desenclava (paro)', 'unlatch (stop)')}</option></select>`
        : `<select data-f="conv" ${e.area !== 'D' ? 'disabled' : ''} aria-label="${L('Conversión', 'Conversion')}"><option value="">${L('lineal', 'linear')}</option><option value="ntc" ${isNtc(e) ? 'selected' : ''}>NTC (β) → °C</option></select>`}</td>
      <td><button class="pm-del" type="button" data-del="${k}" aria-label="${L('Eliminar', 'Delete')}" title="${L('Eliminar', 'Delete')}">✕</button></td></tr>${isNtc(e) ? (() => { const n = Object.assign({}, NTC_DEF, e.ntc || {}), f = (key, lab, val, tip) => `<label data-tip="${escAttr(tip)}"><span>${lab}</span><input data-n="${key}" value="${val}" inputmode="decimal"></label>`; return `<tr class="pm-ntc" data-i="${k}"><td colspan="13"><div class="pm-ntc-grid">
        <b>${L('NTC', 'NTC')} · ${escapeHtml(e.name)}</b>
        ${f('vs', 'Vs (V)', n.vs, L('Voltaje que alimenta el divisor del NTC', 'Voltage feeding the NTC divider'))}
        ${f('rfix', L('R fija (Ω)', 'Fixed R (Ω)'), n.rfix, L('Resistencia fija del divisor', 'Fixed resistor of the divider'))}
        ${f('r0', 'R₂₅ (Ω)', n.r0, L('Resistencia del NTC a la temperatura de referencia (hoja de datos)', 'NTC resistance at the reference temperature (datasheet)'))}
        ${f('beta', 'β (K)', n.beta, L('Constante Beta del NTC (hoja de datos, p. ej. 3950)', 'NTC Beta constant (datasheet, e.g. 3950)'))}
        ${f('t0', 'T₀ (°C)', n.t0, L('Temperatura de referencia de R₂₅', 'Reference temperature of R₂₅'))}
        <label data-tip="${escAttr(L('Dónde está el NTC en el divisor: entre la entrada y GND, o entre Vs y la entrada', 'Where the NTC sits in the divider: between the input and GND, or between Vs and the input'))}"><span>${L('NTC a', 'NTC to')}</span><select data-n="pos"><option value="low" ${n.pos !== 'high' ? 'selected' : ''}>GND</option><option value="high" ${n.pos === 'high' ? 'selected' : ''}>Vs</option></select></label>
        ${f('tmin', L('Gráfica mín (°C)', 'Chart min (°C)'), e.tmin ?? 0, L('Límite inferior del carril de la gráfica', 'Lower limit of the chart lane'))}
        ${f('tmax', L('Gráfica máx (°C)', 'Chart max (°C)'), e.tmax ?? 60, L('Límite superior del carril de la gráfica', 'Upper limit of the chart lane'))}
        ${f('off', L('Ajuste (°C)', 'Offset (°C)'), n.off ?? 0, L('Corrección fina que se suma a la temperatura; también se fija por voz: «la temperatura real es 23.5 grados»', 'Fine correction added to the temperature; can also be set by voice: "the real temperature is 23.5 degrees"'))}
        <small>${L('RAW → volts con raw min/max e ing. min/max (DVP: ±10 V = ±2000); luego divisor → resistencia → °C con la ecuación Beta.', 'RAW → volts with raw/eng min/max (DVP: ±10 V = ±2000); then divider → resistance → °C with the Beta equation.')}</small>
      </div></td></tr>`; })() : ''}`;
    }).join('')}</tbody></table>`;
  box.querySelectorAll('[data-n]').forEach(inp => inp.addEventListener('change', () => {
    const e = PLC.map[+inp.closest('tr').dataset.i], k = inp.dataset.n;
    if (k === 'tmin' || k === 'tmax') e[k] = parseNum(inp.value);
    else { e.ntc = Object.assign({}, NTC_DEF, e.ntc || {}); e.ntc[k] = k === 'pos' ? inp.value : parseNum(inp.value); }
    const v = PLC.vals[e.key]; if (v) v.eng = plcEng(e, v.raw);
    savePlcMap(); renderPlcRows(); renderPlcVals();
  }));
  box.querySelectorAll('[data-f]').forEach(inp => inp.addEventListener('change', () => {
    const tr = inp.closest('tr'), e = PLC.map[+tr.dataset.i], f = inp.dataset.f;
    let v = inp.type === 'checkbox' ? inp.checked : inp.value;
    if (['index', 'rmin', 'rmax', 'emin', 'emax', 'wmin', 'wmax'].includes(f)) v = v === '' ? null : parseNum(v);
    if (f === 'area' && /[XY]/.test(v)) e.write = false;
    e[f] = v; if (f === 'area' && v !== 'D') { e.link = ''; e.conv = ''; }
    if (f === 'conv' && v === 'ntc') { e.ntc = Object.assign({}, NTC_DEF, e.ntc || {}); e.unit = '°C'; e.write = false; e.link = ''; if (e.rmax === e.emax) { e.rmin = 0; e.rmax = 2000; e.emin = 0; e.emax = 10; } }
    if (f === 'conv' && !v && e.unit === '°C') e.unit = '';
    if (f === 'latch') { if (!v) delete e.latch; else e.latch = v; plcLatchRefresh(); }
    savePlcMap(); renderPlcRows(); renderPlcVals();
    if (['area', 'write', 'index', 'rmin', 'rmax', 'emin', 'emax', 'conv'].includes(f)) renderPlcMap();
  }));
  box.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => { PLC.map.splice(+b.dataset.del, 1); savePlcMap(); renderPlc(); }));
}
function savePlcMap() { PLC.map.forEach((e, k) => { if (!e.key) e.key = 'r' + Date.now() + k; }); store.set('plc_map', PLC.map); store.set('plc_map_v', PLC_MAP_VER); }
function buildPlc() {
  $$('#plcTx button').forEach(b => b.addEventListener('click', () => { PLC.cfg.transport = b.dataset.t; store.set('plc_cfg', PLC.cfg); renderPlc(); }));
  [['#plcMode', 'mode'], ['#plcBaud', 'baud'], ['#plcFmt', 'fmt'], ['#plcUnit', 'unit'], ['#plcPoll', 'poll']].forEach(([s, k]) => $(s).addEventListener('change', () => {
    PLC.cfg[k] = k === 'mode' || k === 'fmt' ? $(s).value : +$(s).value;
    if (k === 'mode') PLC.cfg.fmt = PLC.cfg.mode === 'rtu' ? (/^7/.test(PLC.cfg.fmt) ? '8E1' : PLC.cfg.fmt) : (/^7/.test(PLC.cfg.fmt) ? PLC.cfg.fmt : '7E1');
    store.set('plc_cfg', PLC.cfg); renderPlc();
    if (k === 'poll' && plcLive()) plcSchedule();
    renderPlcStatus();
  }));
  $('#plcConn').addEventListener('click', () => plcConnect());
  $('#plcScan').addEventListener('click', plcScan);
  $('#plcAdd').addEventListener('click', () => { PLC.map.push({ key: 'r' + Date.now(), name: L('Nuevo registro', 'New register'), area: 'D', index: 0, rmin: 0, rmax: 1000, emin: 0, emax: 1000, unit: '' }); savePlcMap(); renderPlc(); });
  $('#plcReset').addEventListener('click', () => { if (!confirm(L('¿Restaurar el mapa de registros de fábrica?', 'Restore the default register map?'))) return; PLC.map = JSON.parse(JSON.stringify(PLC_DEF_MAP)); savePlcMap(); renderPlc(); });
  $('#plcExport').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ cfg: PLC.cfg, map: PLC.map }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'mapa_plc_dvp20sx2.json'; document.body.appendChild(a); a.click(); a.remove();
  });
  $('#plcImport').addEventListener('change', async ev => {
    const f = ev.target.files[0]; if (!f) return;
    try { const j = JSON.parse(await f.text()); if (Array.isArray(j.map)) PLC.map = j.map; if (j.cfg) Object.assign(PLC.cfg, j.cfg); savePlcMap(); store.set('plc_cfg', PLC.cfg); renderPlc(); toast(L('Mapa importado', 'Map imported'), 'ok'); }
    catch (e) { toast(L('Archivo no válido', 'Invalid file'), 'bad'); }
    ev.target.value = '';
  });
  if (!('serial' in navigator)) $('#plcTx button[data-t="serial"]').title = L('Web Serial no disponible en este navegador', 'Web Serial not available in this browser');
  renderPlc();
  if ('IntersectionObserver' in window) new IntersectionObserver(en => { PLC_VIS.on = en[0].isIntersecting; }).observe($('#plcCard'));
  if ('IntersectionObserver' in window && $('#stage')) new IntersectionObserver(en => { V3.vis = en[0].isIntersecting; }).observe($('#stage'));
  buildViz();
  (function anim() { drawPlc(); setTimeout(() => requestAnimationFrame(anim), plcLive() || $('#plcChart')._hx != null ? 120 : 1000); })();
  setInterval(() => { if (plcLive()) renderPlcStatus(); }, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && plcLive() && !PLC.busy) plcSchedule(); });
}
