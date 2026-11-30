# PLC Delta DVP-20SX2 · Modbus, diagnóstico con Gemini y visión

[← Volver al README](../README.md)

<img src="img/plc_modbus.jpg" alt="Tarjeta del PLC Delta con lecturas de D1110 a D1116, M0 y M1, comparación contra el generador y gráfica" width="610">

La tarjeta **PLC Delta DVP-20SX2 · Modbus** reemplaza al VI de LabVIEW (`NTC.vi`): lee y escribe el PLC por Modbus desde la misma página que controla el generador. Así se cierra el lazo de prueba. La ESP32 genera la señal, el PLC la mide en sus entradas analógicas, la app compara ambos valores en vivo y la IA puede explicar la diferencia.

## Transportes

Un navegador no puede abrir conexiones Modbus por red, así que la app ofrece tres caminos:

| Transporte | Dispositivo | Cómo funciona |
|---|---|---|
| **USB / serie** | Laptop con Chrome o Edge (Windows, macOS, Linux) | **Web Serial API**: cable USB del PLC (puerto COM virtual) o adaptador USB-RS485/RS232. La app es el maestro Modbus. Es el reemplazo directo de LabVIEW. |
| **Vía ESP32** | Celular Android o laptop | La ESP32, ya conectada por BLE, hace de maestro Modbus por RS-485 hacia el COM2 del PLC. Necesita un módulo RS-485 y [`firmware/modbus_gw.py`](../firmware/README.md). |
| **PLC simulado** | Cualquiera | DVP-20SX2 virtual dentro de la página que "mide" las salidas del generador, como el programa de ISPSoft. Sirve para la demo y para practicar. |

> Chrome para Android no tiene Web Serial por USB, por eso en el celular el camino es **Vía ESP32**. En iPhone no funciona ninguno de los dos (no hay Web Bluetooth ni Web Serial).

### Conectar desde la laptop (USB / serie)

1. Conecta el PLC por USB (o el adaptador) e instala el driver si Windows no crea el puerto COM.
2. Cierra ISPSoft, COMMGR y LabVIEW: el puerto COM solo puede estar abierto en un programa.
3. En la tarjeta del PLC elige **USB / serie**, revisa **Parámetros de comunicación** y pulsa **Conectar PLC**.
4. El navegador muestra la lista de puertos: elige el del PLC.

Parámetros de fábrica de Delta, los mismos del VI: **Modbus ASCII · 9600 baudios · 7E1 · estación 1**. Si en ISPSoft cambiaste el puerto, usa esos valores (también hay RTU y 8N1/8E1/8O1/8N2).

## Direccionamiento Modbus del DVP

| Dispositivo PLC | Dirección Modbus | Función de lectura | Función de escritura |
|---|---|---|---|
| `D n` (registro de datos) | 4096 + n (0x1000) | FC03 | FC06 |
| `M n` (relevador auxiliar) | 2048 + n (0x0800) | FC01 | FC05 (FF00 / 0000) |
| `X n` (entrada, octal) | 1024 + n (0x0400) | FC02 | — |
| `Y n` (salida, octal) | 1280 + n (0x0500) | FC01 | — |

Ejemplo: `D1110` → 4096 + 1110 = **5206** (0x1456); `M0` → **2048** (0x0800).

Las tramas ASCII llevan `:` + hex + LRC + CRLF, y las RTU llevan CRC-16 (0xA001). La app agrupa los registros contiguos para leerlos con una sola petición.

## Mapa de registros

Viene un mapa inicial que se puede editar, exportar e importar como JSON desde **Mapa de registros**:

| Nombre | Registro | Crudo → ingeniería | Uso |
|---|---|---|---|
| Voltaje 1 · CH0 | D1110 | −2000…2000 → −10…10 V | Se compara con AO1 (0–10 V) |
| Voltaje 2 · CH1 | D1111 | −2000…2000 → −10…10 V | Se compara con AO2 (0.5–4.5 V) |
| Corriente 4-20 mA · CH2 | D1112 | −1000…1000 → −20…20 mA | Se compara con el lazo 4–20 mA |
| Temperatura NTC · CH3 | D1113 | 0…1000 → 0…100 °C | Lectura del sensor NTC |
| Salida analógica AO CH0 | D1116 | 0…4000 → 0…10 V | **Escritura** (0–10 V) |
| Arranque | M0 | bobina | **Escritura** |
| Alarma | M1 | bobina | Solo lectura |

> Los registros y escalas son los de fábrica del DVP-20SX2 (promedios de AI en D1110–D1113, AO en D1116; AI ±10 V = ±2000, ±20 mA = ±1000) más el D1110 que usa el VI. El archivo `.isp` no se puede leer fuera de ISPSoft, así que **verifica las direcciones y escalas contra tu programa** y ajústalas en el mapa.

Cada fila del mapa define nombre, área (D, M, X, Y), número, rango crudo, rango de ingeniería, unidad, si se puede escribir y sus límites de escritura, y con qué salida del generador se compara (`v10`, `v45`, `ma`).

## Lecturas en vivo

- Se lee cada 500 ms (ajustable). Cada fila muestra el valor en unidades de ingeniería, el valor crudo y, si está enlazada, el valor enviado por el generador con el **error en % de escala** (verde < 1 %, ámbar < 2.5 %, rojo).
- La gráfica muestra los últimos 60 s de cada registro.
- Si el PLC deja de responder, la tarjeta pasa a **Error** y lo anota en la bitácora.

## Escritura segura

Toda escritura, sea manual, por voz o propuesta por la IA, pasa por el mismo validador determinista:

1. **PARO TOTAL** activo → `E_LATCHED`.
2. PLC desconectado → `E_PLC_OFF`.
3. Registro no marcado como escribible en el mapa → `E_PLC_RO`.
4. Valor fuera de los límites de escritura → `E_OUT_OF_RANGE`; fuera de 16 bits → `E_HW_LIMIT`.
5. Lo que propone la voz o la IA se muestra en una tarjeta con la función (FC05/FC06), la dirección y el valor crudo, y **solo se escribe al confirmar**. Antes de enviar se vuelve a validar.

Cada escritura queda en la bitácora de auditoría.

## Voz e IA con telemetría

En cada consulta, el motor de IA recibe junto con el comando un JSON con el estado del generador (enlace, estado del latch, salida activa, valores de AO1–AO3 y lazo) y las lecturas del PLC:

```json
{ "generator": { "link": "demo", "state": "IDLE", "active_output": "0–10 V",
                 "outputs": { "AO1_0_10V": 5.0, "AO2_0_5_4_5V": 0.5, "AO3_0_5V": 0.0, "loop_4_20mA": 4.0 } },
  "plc": { "connected": true, "transport": "sim", "error": null,
           "readings": [ { "reg": "D1110", "modbus": 5206, "name": "Voltaje 1 · CH0", "value": 5.0, "unit": "V",
                           "raw": 1000, "writable": false, "linked_to": "v10" } ] } }
```

Con eso la IA puede:

- **Responder y diagnosticar** (`intent: "answer"`): «¿Qué está leyendo el PLC?», «Hazme un diagnóstico». La respuesta se muestra y se lee en voz alta.
- **Proponer ajustes al generador** (`set_output`, `run_routine`), que se validan igual que siempre.
- **Proponer escrituras al PLC** (`intent: "plc_write"`, `plc: { area, index, value }`), que siguen la cadena de escritura segura.

Sin IA externa, el intérprete local también entiende:

| Frase | Acción |
|---|---|
| «escribe 5 en D1116» · «write 5 to D1116» | Escritura de registro (con confirmación) |
| «activa M0» · «apaga M0» · «turn on M0» | Escritura de bobina (con confirmación) |
| «diagnóstico» · «analiza» · «qué lee el PLC» · «diagnose» | Diagnóstico local: compara generador contra PLC y marca errores > 2 % FS o lazo < 3.5 mA |

## Gemini Vision · revisión del cableado

1. Toca el botón de **cámara** del comandante: en el celular abre la cámara trasera.
2. Toma la foto del tablero o del PLC. Aparece la vista previa y el botón cambia a **Inspeccionar foto**.
3. Escribe o di la pregunta («¿Está bien cableado el lazo 4–20?») y envía.

La foto (reducida a 1600 px) se manda a **Gemini** con la pregunta y la telemetría. Gemini conoce las borneras del DVP-20SX2 (`V0+`, `I0+`, `VI0-`, `VO0`, `IO0`, `X0–X7` con `S/S`, `Y0–Y5`) y la regla del **puente V+ ↔ I+** para entradas de corriente. Devuelve:

- una respuesta general;
- hallazgos marcados como ✓ correcto, ⚠ revisar o ✕ error (polaridad, referencias comunes, puente faltante…);
- una tabla de señal → borne recomendado.

Requisitos: **Gemini con key** configurado en el botón de llave (los demás motores no reciben imágenes). La imagen solo se envía al tocar enviar y no se guarda.

## Seguridad de credenciales

Las keys de IA se guardan solo en el `localStorage` del navegador del usuario. No están en el código, en el repositorio ni en la URL. Al compartir el equipo, borra la key desde el mismo diálogo.

## Problemas comunes

| Síntoma | Causa probable |
|---|---|
| No aparece el puerto | Driver USB faltante o el puerto está abierto en ISPSoft / LabVIEW |
| «este navegador no tiene Web Serial» | Firefox, Safari o celular: usa Chrome/Edge en la laptop o **Vía ESP32** |
| Error por tiempo de espera | Formato (ASCII/RTU, baudios, paridad) o estación distintos a los del PLC |
| Valores fuera de escala | Rango crudo o canal distinto en el mapa: ajústalo según tu programa |
| `MBE,…,TIMEOUT` vía ESP32 | Cableado A/B invertido, tierra sin unir o pin DE incorrecto |
