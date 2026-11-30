# modbus_gw.py — Pasarela BLE → Modbus para PLC Signal Lab · ESP32
#
# La ESP32 actúa como maestro Modbus (ASCII o RTU) sobre RS-485 con un módulo
# MAX485 conectado al puerto COM2 del PLC Delta DVP-20SX2. La página web manda
# por BLE líneas de texto y este módulo las traduce a tramas Modbus:
#
#   MBR,fc,addr,qty     lectura   (fc 1 bobinas · 2 entradas · 3 registros)
#   MBW,fc,addr,value   escritura (fc 5 bobina 0/1 · 6 registro int16)
#
# Respuestas que vuelven a la página por BLE:
#
#   MBV,fc,addr,v1;v2;...   valores leídos (registros con signo de 16 bits)
#   MBK,fc,addr             escritura aceptada
#   MBE,fc,addr,codigo      error (TIMEOUT, CRC, LRC, EXC<n>, ARG)
#
# Estado: NO probado aún en hardware real. Verifica cableado, formato del
# puerto (por defecto el de fábrica de Delta: ASCII 9600 7E1, estación 1) y
# el pin DE/RE antes de usarlo con equipo conectado.
#
# Integración en plc_ble.py (ver firmware/README.md):
#
#   import modbus_gw
#   gw = modbus_gw.Gateway()
#   ...
#   def on_line(line):
#       if line.startswith('MBR,') or line.startswith('MBW,'):
#           for r in gw.handle(line):
#               ble_send(r)
#           return
#       ...  # resto de comandos existentes

from machine import UART, Pin
import time

# Parámetros por defecto (ajústalos a tu configuración de ISPSoft)
UART_ID = 2
TX_PIN = 17
RX_PIN = 16
DE_PIN = 4          # DE y /RE del MAX485 unidos a este pin
BAUD = 9600
MODE = 'ascii'      # 'ascii' (fábrica Delta) o 'rtu'
UNIT = 1            # número de estación del PLC
TIMEOUT_MS = 400


def _lrc(data):
    return (-sum(data)) & 0xFF


def _crc16(data):
    crc = 0xFFFF
    for b in data:
        crc ^= b
        for _ in range(8):
            crc = (crc >> 1) ^ 0xA001 if crc & 1 else crc >> 1
    return crc


class Gateway:
    def __init__(self, mode=MODE, baud=BAUD, unit=UNIT, uart_id=UART_ID,
                 tx=TX_PIN, rx=RX_PIN, de=DE_PIN, parity=0):
        self.mode = mode
        self.unit = unit
        # ASCII de fábrica: 7 bits, paridad par (0), 1 stop. RTU: 8 bits; parity=None para 8N1.
        bits = 7 if mode == 'ascii' else 8
        self.uart = UART(uart_id, baudrate=baud, bits=bits, parity=parity, stop=1,
                         tx=tx, rx=rx, timeout=10)
        self.de = Pin(de, Pin.OUT, value=0)
        self.char_us = int(11 * 1000000 / baud)

    # ------------------------------------------------------------ tramas
    def _frame(self, pdu):
        body = bytes([self.unit]) + pdu
        if self.mode == 'ascii':
            body += bytes([_lrc(body)])
            return b':' + ''.join('%02X' % b for b in body).encode() + b'\r\n'
        c = _crc16(body)
        return body + bytes([c & 0xFF, c >> 8])

    def _send(self, frame):
        while self.uart.any():
            self.uart.read()
        self.de.value(1)
        self.uart.write(frame)
        # espera a que salga el último carácter antes de soltar el bus
        time.sleep_us(self.char_us * (len(frame) + 1))
        self.de.value(0)

    def _recv(self):
        t0 = time.ticks_ms()
        buf = b''
        while time.ticks_diff(time.ticks_ms(), t0) < TIMEOUT_MS:
            n = self.uart.any()
            if n:
                buf += self.uart.read(n)
                if self.mode == 'ascii' and buf.endswith(b'\r\n'):
                    break
                t0 = time.ticks_ms() if self.mode == 'rtu' else t0
            elif self.mode == 'rtu' and len(buf) >= 5:
                time.sleep_ms(5)
                if not self.uart.any():
                    break
            else:
                time.sleep_ms(2)
        return buf

    def _parse(self, buf):
        """Devuelve el PDU de respuesta (sin estación ni chequeo) o lanza ValueError."""
        if not buf:
            raise ValueError('TIMEOUT')
        if self.mode == 'ascii':
            i = buf.find(b':')
            if i < 0:
                raise ValueError('TIMEOUT')
            hexs = buf[i + 1:].strip()
            data = bytes(int(hexs[k:k + 2], 16) for k in range(0, len(hexs) - 1, 2))
            if len(data) < 3 or _lrc(data[:-1]) != data[-1]:
                raise ValueError('LRC')
            data = data[:-1]
        else:
            data = buf
            if len(data) < 4:
                raise ValueError('TIMEOUT')
            c = _crc16(data[:-2])
            if data[-2] != c & 0xFF or data[-1] != c >> 8:
                raise ValueError('CRC')
            data = data[:-2]
        if data[0] != self.unit:
            raise ValueError('UNIT')
        pdu = data[1:]
        if pdu[0] & 0x80:
            raise ValueError('EXC%d' % pdu[1])
        return pdu

    def _xfer(self, pdu):
        self._send(self._frame(pdu))
        return self._parse(self._recv())

    # ------------------------------------------------------------ API
    def read(self, fc, addr, qty):
        pdu = self._xfer(bytes([fc, addr >> 8, addr & 0xFF, qty >> 8, qty & 0xFF]))
        data = pdu[2:2 + pdu[1]]
        if fc == 3:
            out = []
            for k in range(qty):
                v = (data[2 * k] << 8) | data[2 * k + 1]
                out.append(v - 0x10000 if v & 0x8000 else v)
            return out
        return [(data[k >> 3] >> (k & 7)) & 1 for k in range(qty)]

    def write(self, fc, addr, value):
        if fc == 5:
            v = 0xFF00 if value else 0x0000
        else:
            v = value & 0xFFFF
        self._xfer(bytes([fc, addr >> 8, addr & 0xFF, v >> 8, v & 0xFF]))

    def handle(self, line):
        """Recibe 'MBR,...' o 'MBW,...' y devuelve la lista de líneas de respuesta."""
        p = line.strip().split(',')
        try:
            fc, addr, arg = int(p[1]), int(p[2]), int(p[3])
        except (IndexError, ValueError):
            return ['MBE,0,0,ARG']
        try:
            if p[0] == 'MBR' and fc in (1, 2, 3) and 1 <= arg <= 60:
                vals = self.read(fc, addr, arg)
                return ['MBV,%d,%d,%s' % (fc, addr, ';'.join(str(v) for v in vals))]
            if p[0] == 'MBW' and fc in (5, 6) and -32768 <= arg <= 65535:
                self.write(fc, addr, arg)
                return ['MBK,%d,%d' % (fc, addr)]
            return ['MBE,%d,%d,ARG' % (fc, addr)]
        except ValueError as e:
            return ['MBE,%d,%d,%s' % (fc, addr, e)]
        except Exception:
            return ['MBE,%d,%d,IO' % (fc, addr)]
