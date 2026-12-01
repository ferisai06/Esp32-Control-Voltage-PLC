# Firmware · pasarela Modbus (ESP32 → PLC Delta)

[← Volver al README](../README.md) · [PLC_MODBUS.md](../docs/PLC_MODBUS.md)

`modbus_gw.py` convierte a la ESP32 en **maestro Modbus** sobre RS-485 para que la app web pueda leer y escribir el PLC **Delta DVP-20SX2** desde el **celular**, donde no existe Web Serial. La app manda líneas de texto por BLE y la ESP32 las traduce a tramas Modbus ASCII o RTU.

> **Estado:** no probado todavía en hardware real. Las tramas se verificaron byte a byte contra las de la app web (`:01031456000290`, CRC RTU estándar), pero el cableado, los pines y el formato del puerto deben revisarse antes de conectarlo a equipo en uso.

## Cableado

```
ESP32 (3.3 V)            Módulo RS-485               PLC DVP-20SX2 · COM2
GPIO17 (TX2) ─────────── DI
GPIO16 (RX2) ─────────── RO
GPIO4  ───────────────── DE + /RE (unidos)
3V3 ──────────────────── VCC                          
GND ──────────────────── GND ─────────────────────── SG (referencia común)
                         A ───────────────────────── D+  (485+)
                         B ───────────────────────── D−  (485−)
```

- Usa un transceptor de **3.3 V** (MAX3485, SP3485) o un MAX485 de 5 V con divisor en RO; el pin RX de la ESP32 no tolera 5 V.
- Une las tierras (GND de la PCB y SG del PLC).
- En tramos largos agrega 120 Ω entre A y B en los extremos.
- Los pines por defecto (GPIO16, 17 y 4) no son los de las salidas PWM (25, 26 y 27). Confirma que tu PCB no los ocupe (por ejemplo la entrada NTC de J4) y cámbialos al inicio del archivo si hace falta.

## Formato del puerto

Por defecto usa el de fábrica de Delta, el mismo del VI de LabVIEW: **Modbus ASCII · 9600 · 7E1 · estación 1**. Si en ISPSoft cambiaste el formato del COM2 (registro D1120 y bandera de modo RTU), crea la pasarela con esos mismos valores:

```python
gw = modbus_gw.Gateway(mode='rtu', baud=19200, fmt='8N1')   # misma notación que «Formato» en la app
```

Con el PLC del autor, *Detectar parámetros* encontró **RTU 9600 8E1, estación 1** en el puerto conectado por USB. Si el COM2 (RS-485) tiene la misma configuración:

```python
gw = modbus_gw.Gateway(mode='rtu', baud=9600, fmt='8E1')
```

Pruebas sin hardware: `python3 tests/test_modbus_gw.py` simula el UART y comprueba tramas, respuestas y formatos ([PRUEBAS.md](../docs/PRUEBAS.md)).

## Integración con `plc_ble.py`

1. Copia `modbus_gw.py` a la ESP32 junto a `plc_ble.py` (Thonny o `mpremote cp`).
2. En `plc_ble.py`, crea la pasarela una vez y desvía las líneas `MBR` / `MBW` antes del resto de comandos:

```python
import modbus_gw
gw = modbus_gw.Gateway()

def on_line(line):                     # donde hoy se procesan S1=…, STOP, etc.
    if line.startswith('MBR,') or line.startswith('MBW,'):
        for r in gw.handle(line):
            ble_send(r)                # la misma función que ya responde por NUS
        return
    ...
```

3. En la app, en la tarjeta **PLC Delta**, elige **Vía ESP32** y pulsa **Conectar PLC** (con la ESP32 ya conectada por BLE).

## Protocolo

| App → ESP32 | Respuesta | Uso |
|---|---|---|
| `MBR,3,39771,3` | `MBV,3,39771,4;5;0` | Leer D7003–D7005 (FC03; D4096+ → 36864 + (n − 4096)) |
| `MBR,1,2048,3` | `MBV,1,2048,0;0;1` | Leer M0–M2 (FC01) |
| `MBR,2,1024,2` | `MBV,2,1024,0;1` | Leer X0 Paro y X1 Arranque (FC02) |
| `MBW,5,2050,1` | `MBK,5,2050` | Activar M2 Paro_MODBUS (FC05, FF00) |
| `MBW,6,4196,500` | `MBK,6,4196` | Escribir 500 en D100 (FC06) |
| cualquiera | `MBE,fc,addr,TIMEOUT` | El PLC no respondió (también `LRC`, `CRC`, `EXC2`, `ARG`, `IO`) |

Los valores de registros llegan como enteros con signo de 16 bits. El escalado a volts, mA o °C lo hace la app con el mapa de registros.
