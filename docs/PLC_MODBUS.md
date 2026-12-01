# PLC Delta DVP-20SX2 · Modbus, diagnóstico con Gemini y visión

[← Volver al README](../README.md)

<img src="img/plc_modbus.jpg" alt="Tarjeta del PLC Delta con lecturas de registros y bobinas, comparación contra el generador y gráfica" width="610">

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

### Identificar el puerto COM correcto

Web Serial no muestra el número de COM dentro de la página: el puerto se elige en la ventana de Edge, que muestra el nombre del dispositivo y su COM. Para saber cuál es cuál:

1. Abre el **Administrador de dispositivos → Puertos (COM y LPT)** y desconecta/conecta cada cable: el COM que desaparece y vuelve es el de ese cable.
2. O en PowerShell: `Get-CimInstance Win32_PnPEntity | ? Name -match '\(COM\d+\)' | select Name, DeviceID`.
3. *USB-SERIAL CH340* es el chip de la mayoría de los adaptadores USB-RS485/RS232 y también de algunas placas ESP32: si hay dos CH340 (por ejemplo COM6 y COM10), son dos cables distintos. Desconecta uno y vuelve a listar para saber cuál es el del PLC. *Silicon Labs CP210x* casi siempre es una ESP32.
4. Los puertos *Serie estándar sobre el vínculo Bluetooth* son de Bluetooth clásico (teléfonos, audífonos…) y no sirven para el PLC; la app los rechaza con un aviso.

En la app, **la ESP32 se conecta por Bluetooth, no por un COM**. Si eliges un puerto CP210x o Espressif (típico de la ESP32), la app avisa antes de abrirlo, porque abrirlo reinicia la ESP32 y corta el Bluetooth. Si un puerto no abre en 6 s, la app lo suelta y lo indica.

**Un puerto solo puede estar abierto en un programa.** Si ISPSoft está en línea con el PLC (o COMMGR tiene el puerto), Edge no puede abrirlo y la app muestra *el puerto está ocupado*. Pon ISPSoft *Offline* o ciérralo antes de conectar. Una vez conectado, la tarjeta muestra el chip USB (VID/PID) del puerto elegido.

### Detectar parámetros

Si el PLC no responde, el botón **Detectar parámetros** (transporte USB / serie) prueba en el puerto que elijas las velocidades 9600–115200 y 4800, Modbus ASCII y RTU con sus formatos, y la estación configurada y la 1. Se conecta con la primera combinación que responde y la guarda. Si nada responde, distingue dos casos: *no llegó ningún byte* (otro COM o cableado) o *llegaron bytes* (el cable funciona, pero la estación o el modo del puerto del PLC no coinciden). Se puede detener en cualquier momento.

Parámetros de fábrica de Delta, los mismos del VI: **Modbus ASCII · 9600 baudios · 7E1 · estación 1**. Si en ISPSoft cambiaste el puerto, usa esos valores (también hay RTU, que exige 8 bits: 8E1/8O1/8N1/8N2; la app no deja elegir RTU con 7 bits). El tiempo de espera por respuesta es de 1 s por USB, 0.4 s en la ESP32 y 2.5 s de la app a la ESP32.

## Direccionamiento Modbus del DVP

| Dispositivo PLC | Dirección Modbus | Función de lectura | Función de escritura |
|---|---|---|---|
| `D0`–`D4095` | 4096 + n (0x1000 + n) | FC03 | FC06 |
| `D4096`–`D9999` | 36864 + (n − 4096) (0x9000 + …) | FC03 | FC06 |
| `M0`–`M1535` | 2048 + n (0x0800 + n) | FC01 | FC05 (FF00 / 0000) |
| `M1536`–`M4095` | 45056 + (n − 1536) (0xB000 + …) | FC01 | FC05 |
| `X n` (entrada, octal) | 1024 + n (0x0400) | FC02 | — |
| `Y n` (salida, octal) | 1280 + n (0x0500) | FC01 | — |

Ejemplos: `D1110` → 4096 + 1110 = **5206** (0x1456); `D7004` → 36864 + (7004 − 4096) = **39772** (0x9B5C); `M1` → **2049** (0x0801). Un número fuera del rango del DVP-20SX2 (por ejemplo `D10000`) se marca *fuera de rango* en el mapa y no se lee ni se escribe.

Las tramas ASCII llevan `:` + hex + LRC + CRLF, y las RTU llevan CRC-16 (0xA001). La app agrupa los registros contiguos para leerlos con una sola petición.

## Mapa de registros

El mapa inicial usa las variables del programa de ISPSoft (`SenalesModbusNTC`). Se puede editar, exportar e importar como JSON desde **Mapa de registros**:

| Nombre | Registro | Modbus | Crudo → ingeniería | Escritura | Vínculo |
|---|---|---|---|---|---|
| Voltaje 1 · CH0 | D7004 (`voltaje1`) | 39772 | 0…10 → 0…10 V | no | 0–10 V |
| Voltaje 2 · CH1 | D7005 (`voltaje2`) | 39773 | 0…10 → 0…10 V | no | 0.5–4.5 V |
| Corriente 4-20 mA | D7003 (`amp4_20`) | 39771 | 4…20 → 4…20 mA | no | 4–20 mA |
| Aux | M0 | 2048 | bobina | sí | — |
| Arranque | M1 | 2049 | bobina | sí | — |
| Paro | M2 | 2050 | bobina | sí | — |

Los registros crudos del convertidor son `D7000` (AD_CH0), `D7001` (AD_CH1) y `D7002` (AD_CH3). Puedes agregarlos con **+ Registro** si quieres verlos (±10 V = ±2000, ±20 mA = ±1000).

> **Resolución:** si `voltaje1`, `voltaje2` y `amp4_20` se guardan como enteros de 16 bits, el PLC solo entrega valores enteros (1 V o 1 mA por cuenta). La comparación contra el generador tolera ±½ cuenta y el diagnóstico lo avisa. Para ver decimales, multiplica en ISPSoft (por ejemplo ×100, de modo que 5.00 V = 500) y pon **RAW MAX** = 1000 en el mapa.

Si guardaste un mapa con la versión 3.3 (D1110…), la app lo reemplaza una sola vez por este. Después tus cambios se conservan en el navegador.

Cada fila del mapa define nombre, área (D, M, X, Y), número, rango crudo, rango de ingeniería, unidad, si se puede escribir y sus límites de escritura, y con qué salida del generador se compara (`v10`, `v45`, `ma`).

## Lecturas en vivo

- La gráfica dibuja **un carril por señal** con su propio eje y unidad; la línea punteada es lo que manda el generador. Las bobinas se ven como franjas ON/OFF.
- Al pasar el cursor (o tocar en el celular) aparece una **cruz con los valores de todas las señales** en ese instante, con la diferencia contra el generador.
- **30 s / 1 min / 5 min** cambian la ventana, **Pausar** congela la gráfica para revisarla y **CSV** descarga los últimos 5 min.
- Si una lectura queda fuera de la escala del mapa, se marca con ▲▼ en rojo y la fila ofrece **Escala ×10ⁿ** para corregirla con un clic (por ejemplo, si el PLC guarda milivolts).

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
           "readings": [ { "reg": "D7004", "modbus": 39772, "name": "Voltaje 1 · CH0", "value": 5.0, "unit": "V",
                           "raw": 5, "writable": false, "resolution": 1, "linked_to": "v10" } ] } }
```

Con eso la IA puede:

- **Responder y diagnosticar** (`intent: "answer"`): «¿Qué está leyendo el PLC?», «Hazme un diagnóstico». La respuesta se muestra y se lee en voz alta.
- **Proponer ajustes al generador** (`set_output`, `run_routine`), que se validan igual que siempre.
- **Proponer escrituras al PLC** (`intent: "plc_write"`, `plc: { area, index, value }`), que siguen la cadena de escritura segura.

Sin IA externa, el intérprete local también entiende:

| Frase | Acción |
|---|---|
| «escribe 500 en D7010» · «write 500 to D7010» | Escritura de registro, si está marcado como escribible en el mapa (con confirmación) |
| «activa M1» · «apaga M2» · «turn on M0» | Escritura de bobina (con confirmación) |
| «diagnóstico» · «analiza» · «qué lee el PLC» · «diagnose» | Diagnóstico local: compara generador contra PLC y marca desviaciones mayores a ±½ cuenta + 2 % FS, resolución gruesa o lazo < 3.5 mA |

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
| «The port is already open» / la página no responde | Versión anterior a la 3.3.2: recarga con Ctrl + Shift + R. Si persiste, desconecta y vuelve a conectar el cable USB |
| No aparece el puerto | Driver USB faltante o el puerto está abierto en ISPSoft / LabVIEW |
| «este navegador no tiene Web Serial» | Firefox, Safari o celular: usa Chrome/Edge en la laptop o **Vía ESP32** |
| Error por tiempo de espera | Formato (ASCII/RTU, baudios, paridad) o estación distintos a los del PLC |
| Valores fuera de escala | Rango crudo o canal distinto en el mapa: ajústalo según tu programa |
| Solo se ven números enteros | Las variables del PLC son enteras: escálalas ×100 en ISPSoft y ajusta RAW MAX |
| `MBE,…,TIMEOUT` vía ESP32 | Cableado A/B invertido, tierra sin unir o pin DE incorrecto |
