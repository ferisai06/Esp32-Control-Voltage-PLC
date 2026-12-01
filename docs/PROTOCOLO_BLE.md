# Protocolo BLE

[← Volver al README](../README.md)

La app y el firmware `plc_ble.py` se comunican con **líneas de texto ASCII terminadas en `\n`** sobre el servicio **Nordic UART (NUS)**.

## Servicio y características

| Elemento | UUID | Uso |
|---|---|---|
| Servicio NUS | `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | — |
| RX | `6e400002-b5a3-f393-e0a9-e50e24dcca9e` | La app **escribe** comandos |
| TX | `6e400003-b5a3-f393-e0a9-e50e24dcca9e` | La ESP32 **notifica** respuestas |

- Nombre anunciado: empieza con **`ESP32-PLC`** (la app filtra por ese prefijo).
- La app envía con `writeValueWithResponse` y una cola que descarta órdenes viejas del mismo tipo (por ejemplo, al mover un deslizador solo se manda el último valor).
- `n` es el número de canal: `1` = AO1, `2` = AO2, `3` = AO3.

> El comandante por voz + IA y las rutinas **no agregan comandos**: después de validar y confirmar, envían los mismos `S<n>`, `E<n>` y `STOP` de esta tabla. El **PARO TOTAL** de la app envía `STOP` seguido de `R2=0` (AO2 a 0 V), y el **Reset** envía `S1=0`, `S2=500`, `S3=0`. Ver [COMANDANTE_IA.md](COMANDANTE_IA.md).

## Comandos (app → ESP32)

| Comando | Descripción | Límites |
|---|---|---|
| `GET` | Pide todo el estado | — |
| `S<n>=<mV>` | Fija el voltaje **calibrado** del canal, en milivolts | Rango del canal |
| `R<n>=<mV>` | Fija el voltaje **sin calibración** (se usa en la medición y en la simulación de fallas; `99999` = máximo) | 0 … VMAX |
| `E<n>=<0\|1>` | Apaga (estado seguro) o enciende la salida | — |
| `C<n>=<a>,<b>` | Guarda la corrección lineal `V_real = a · V_pedido + b` | a 0.5–2, b −1–1 V |
| `CR<n>` | Restaura la corrección (`a = 1`, `b = 0`) | — |
| `X<n>=<V>` | Guarda VMAX del canal | 1–20 V |
| `K=<m>,<c>` | Guarda la calibración del transmisor: `I = m · V_AO3 + c` | m 0.5–10 mA/V, c −10–10 mA |
| `KR` | Restaura la calibración del transmisor (`m = 3.2`, `c = 4`) | — |
| `M=<0\|1>` | Al desconectarse: `0` estado seguro, `1` mantener valor | — |
| `D=<s>` | Espera antes del estado seguro, en segundos | 0–30 |
| `STOP` | PARO: todas las salidas a estado seguro | — |
| `BYE` | Desconexión voluntaria (aplica el estado seguro si `M=0`) | — |

### Canal 4–20 mA

No tiene comando propio. La app calcula el voltaje de AO3 con la calibración guardada:

```
V_AO3 = (I − c) / m          →  S3=<mV>
```

Ejemplo con la calibración ideal (`m = 3.2`, `c = 4`): 12 mA → 2.5 V → `S3=2500`. Por eso **no hace falta cambiar el firmware** para controlar la corriente.

## Respuestas (ESP32 → app)

| Respuesta | Significado |
|---|---|
| `FW=<versión>` | Versión del firmware (se necesita 1.1 o mayor para guardar `K`) |
| `V<n>=<mV>` / `V<n>=<mV>r` | Valor actual del canal (`r` = valor sin calibración) |
| `E<n>=<0\|1>` | Salida apagada o encendida |
| `C<n>=<a>,<b>` | Corrección lineal guardada |
| `X<n>=<V>` | VMAX guardado |
| `K=<m>,<c>` | Calibración del transmisor 4–20 mA |
| `M=<0\|1>` · `D=<s>` | Ajustes de desconexión |
| `SAFE` | Se aplicó el estado seguro |
| `ERR…` | Orden rechazada |

`GET` responde con `FW`, luego `V`, `E`, `C` y `X` de cada canal, y al final `M`, `D` y `K`.

## Pasarela Modbus (opcional)

Con [`firmware/modbus_gw.py`](../firmware/README.md) la ESP32 también hace de maestro Modbus hacia el PLC por RS-485. La app usa estas líneas cuando el transporte del PLC es **Vía ESP32**:

| App → ESP32 | Respuesta | Uso |
|---|---|---|
| `MBR,<fc>,<addr>,<qty>` | `MBV,<fc>,<addr>,<v1>;<v2>;…` | Leer: `fc` 1 bobinas, 2 entradas, 3 registros (enteros con signo de 16 bits) |
| `MBW,<fc>,<addr>,<valor>` | `MBK,<fc>,<addr>` | Escribir: `fc` 5 bobina (0/1), 6 registro |
| cualquiera | `MBE,<fc>,<addr>,<código>` | Error: `TIMEOUT`, `LRC`, `CRC`, `EXC<n>` (excepción Modbus), `ARG`, `IO` |

Ejemplo con el mapa por defecto: `MBR,3,39771,3` lee D7003–D7005, `MBR,1,2048,3` lee M0–M2 (incluye M2 Paro_MODBUS) y `MBR,2,1024,2` lee las entradas X0 Paro y X1 Arranque. Las direcciones son las Modbus de Delta (ver [PLC_MODBUS.md](PLC_MODBUS.md#direccionamiento-modbus-del-dvp)).

- Las respuestas `MBV/MBK/MBE` se atienden aparte y no pasan por el manejo normal de líneas.
- Si el firmware no tiene la pasarela y responde `ERR`, la app lo informa como *falta modbus_gw.py* y **no** dispara PARO TOTAL.
- El modo demo responde a `MBR/MBW` con el PLC simulado, así que la ruta *Vía ESP32* se puede probar sin hardware.

## Ejemplo de sesión

```
→ GET
← FW=1.1
← V1=0
← E1=1
← C1=1.00000,0.0000
← X1=10.290
   …
← M=0
← D=5
← K=3.20000,4.0000
→ S1=7500          (AO1 a 7.5 V)
← V1=7500
→ S3=2500          (4–20 mA a 12 mA)
← V3=2500
→ STOP
← V1=0
← V2=500
← V3=0
← SAFE
```
