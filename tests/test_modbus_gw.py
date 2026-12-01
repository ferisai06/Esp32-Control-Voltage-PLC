"""Prueba firmware/modbus_gw.py en CPython con un módulo 'machine' simulado (UART que responde como un PLC)."""
import os, sys, time, types

class UART:
    q = b''
    def __init__(self, *a, **k): self.cfg = k; self.resp = b''
    def any(self): return len(self.resp)
    def read(self, n=None): r, self.resp = self.resp, b''; return r
    def write(self, f): UART.sent = f; self.resp = UART.q
class Pin:
    OUT = 1
    def __init__(self, *a, **k): pass
    def value(self, v=None): pass

sys.modules['machine'] = types.SimpleNamespace(UART=UART, Pin=Pin)
time.sleep_us = lambda x: None; time.sleep_ms = lambda x: None
time.ticks_ms = lambda: int(time.time() * 1000); time.ticks_diff = lambda a, b: a - b
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'firmware'))
import modbus_gw as g

def ascii_frame(body): return b':' + ''.join('%02X' % b for b in body + bytes([g._lrc(body)])).encode() + b'\r\n'
fails = 0
def check(name, ok):
    global fails; fails += not ok; print(('PASS ' if ok else 'FAIL ') + name)

gw = g.Gateway()
UART.q = ascii_frame(bytes([1, 3, 4, 0x03, 0xE8, 0xFF, 0xFF]))
check('ASCII MBR → MBV con signo', gw.handle('MBR,3,5206,2') == ['MBV,3,5206,1000;-1'] and UART.sent == b':01031456000290\r\n')
UART.q = ascii_frame(bytes([1, 6, 0x14, 0x5C, 0x0B, 0xB8]))
check('ASCII MBW → MBK', gw.handle('MBW,6,5212,3000') == ['MBK,6,5212'])
UART.q = b''
check('sin respuesta → MBE TIMEOUT', gw.handle('MBR,1,2048,2') == ['MBE,1,2048,TIMEOUT'])
gr = g.Gateway(mode='rtu', fmt='8E1'); body = bytes([1, 1, 1, 0b10]); c = g._crc16(body); UART.q = body + bytes([c & 255, c >> 8])
check('RTU bobinas', gr.handle('MBR,1,2048,2') == ['MBV,1,2048,0;1'])
check('CRC16 vector estándar 0x0A84', g._crc16(bytes([1, 3, 0, 0, 0, 1])) == 0x0A84)
check('formato 8N2', g.parse_fmt('8N2', 'rtu') == (8, None, 2))
try: g.Gateway(mode='rtu', fmt='7E1'); check('RTU con 7 bits rechazado', False)
except ValueError: check('RTU con 7 bits rechazado', True)
check('argumentos inválidos → MBE ARG', gw.handle('MBR,x') == ['MBE,0,0,ARG'])
print('TODO OK' if not fails else f'{fails} FALLAS')
