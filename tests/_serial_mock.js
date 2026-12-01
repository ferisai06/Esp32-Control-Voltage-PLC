// Puerto Web Serial simulado con un PLC Delta falso (Modbus ASCII o RTU) para las pruebas.
// Se inyecta con page.addInitScript(serialMock, opciones).
module.exports = function serialMock(o) {
  o = Object.assign({ mode: 'ascii', baud: 9600, dataBits: 7, parity: 'even', vid: 0x1A86, pid: 0x7523, behavior: 'ok', values: {}, wave: false }, o || {});
  const lrc = a => (-a.reduce((s, x) => s + x, 0)) & 255, hx = b => b.toString(16).toUpperCase().padStart(2, '0');
  const crc = a => { let c = 0xFFFF; for (const x of a) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >> 1) ^ 0xA001 : c >> 1; } return c; };
  const D = Object.assign({}, o.values), M = {}, t0 = Date.now();
  const reg = a => (o.wave && a in D ? Math.round(D[a] * (1 + 0.06 * Math.sin((Date.now() - t0) / 2500))) : (D[a] ?? 0));
  window.__ser = { opens: 0, closes: 0, writes: 0 };
  window.__bits = M;                                                // para simular botones: __bits[1025] = 1 (X1)
  function reply(pdu) {
    const [u, fc, ah, al, qh, ql] = pdu, addr = ah << 8 | al, q = qh << 8 | ql; let r;
    if (fc === 3) { r = [u, 3, q * 2]; for (let k = 0; k < q; k++) { const v = reg(addr + k) & 0xFFFF; r.push(v >> 8, v & 255); } }
    else if (fc === 1 || fc === 2) { r = [u, fc, Math.ceil(q / 8)]; let by = 0; for (let k = 0; k < q; k++) if (M[addr + k]) by |= 1 << k; r.push(by); }
    else { if (fc === 5) M[addr] = q ? 1 : 0; if (fc === 6) D[addr] = q > 32767 ? q - 65536 : q; r = pdu.slice(0, 6); }
    return r;
  }
  let open = null, ctrl = null, rs = null;
  const port = {
    getInfo() { return o.behavior === 'bt' ? { bluetoothServiceClassId: '00001101-0000-1000-8000-00805f9b34fb' } : { usbVendorId: o.vid, usbProductId: o.pid }; },
    async open(opts) {
      if (o.behavior === 'busy') throw new DOMException('Failed to open serial port.', 'NetworkError');
      if (o.behavior === 'hang') return new Promise(() => {});
      if (open) throw new DOMException('The port is already open.', 'InvalidStateError');
      open = opts; __ser.opens++;
    },
    async close() { if (rs && rs.locked && !window.__dead) throw new TypeError('Cannot cancel a locked stream'); open = null; rs = null; __ser.closes++; },
    get readable() { if (!open) return null; if (!rs) rs = new ReadableStream(o.behavior === 'eof' || window.__dead ? { pull(c) { c.close(); } } : { start(c) { ctrl = c; window.__ctrl = c; }, cancel() { rs = null; } }); return rs; },
    get writable() {
      if (!open) return null;
      return new WritableStream({ write(ch) {
        __ser.writes++;
        if (o.behavior === 'mute' || o.behavior === 'eof') return;
        const match = open.baudRate === o.baud && open.dataBits === o.dataBits && open.parity === o.parity;
        let out;
        if (!match) out = new Uint8Array([0xFF, 0x7F, 0x3E, 0x00, 0xF0]);                 // basura: formato distinto
        else if (o.mode === 'ascii') {
          const s = new TextDecoder().decode(ch); if (s[0] !== ':') return;
          const by = []; for (let k = 1; k + 1 < s.trim().length; k += 2) by.push(parseInt(s.substr(k, 2), 16)); by.pop();
          const r = reply(by); out = new TextEncoder().encode(':' + r.concat(lrc(r)).map(hx).join('') + '\r\n');
        } else {
          if (ch[0] === 0x3A) return;                                                      // trama ASCII a un PLC en RTU
          const r = reply(Array.from(ch.slice(0, 6))), c = crc(r); out = new Uint8Array(r.concat([c & 255, c >> 8]));
        }
        setTimeout(() => { try { ctrl && ctrl.enqueue(out); } catch (e) {} }, 10);
      } });
    },
  };
  Object.defineProperty(navigator, 'serial', { value: Object.assign(new EventTarget(), { requestPort: async () => port, getPorts: async () => [port] }) });
  if (o.cfg) localStorage.setItem('plcsl:plc_cfg', JSON.stringify(o.cfg));
};
