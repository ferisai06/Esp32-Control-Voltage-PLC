# Pruebas y validación

[← Volver al README](../README.md)

El proyecto tiene **10 pruebas automáticas con 146 comprobaciones** que recorren la app en un navegador real (Chromium con Playwright), además de pruebas del firmware en Python. Todas pasan en la versión 3.7. Esta página explica cómo correrlas, qué cubre cada una y qué se ha validado con hardware real.

## Cómo correrlas

Requisitos: Node 18 o mayor, Python 3 y Playwright con Chromium.

```bash
npm install --no-save playwright three@0.128.0 peer peerjs@1.5.4 qrcode-generator@1.4.4
```

```bash
npx playwright install chromium
```

```bash
tests/run_all.sh
```

- `run_all.sh` levanta un servidor local en el puerto 8765 (si no hay uno) y corre `tests/t0*.js` en orden. Termina con *TODAS LAS PRUEBAS PASARON* o *HAY PRUEBAS CON FALLAS*, y su código de salida es 0 o 1.
- Cada prueba se puede correr sola, por ejemplo `node tests/t04_puerto_serie.js`, con el servidor ya levantado (`python3 -m http.server 8765` en la raíz del repositorio).
- Si `three` está instalado, las pruebas lo usan en lugar del CDN, para correr sin internet. También se puede indicar con la variable `THREE_JS=/ruta/a/three.min.js`. Para otra dirección de la app, usa `PLCSL_URL`.
- Las capturas que generan las pruebas quedan en `tests/out/` (no se suben al repositorio).
- `t09` necesita los paquetes `peer`, `peerjs` y `qrcode-generator`; sin ellos se omite (SKIP).

Las pruebas no necesitan la placa, el PLC ni keys de IA: usan el **modo demo** (ESP32 virtual), el **PLC simulado**, un **puerto Web Serial simulado** (`tests/_serial_mock.js`, un PLC Delta falso en Modbus ASCII o RTU) y una **API de Gemini simulada**.

## Qué cubre cada prueba

| Prueba | Comprobaciones | Qué verifica |
|---|---|---|
| `t01_comandante.js` | 13 | Arranque en PARO TOTAL; Rearmar → LISTO; «pon 12 miliamperios» validado y ejecutado; bloqueo de 9 V en la salida 0–5 V (`E_OUT_OF_RANGE`); rutina dictada por voz en ejecución; Reset a mínimos sin latch; PARO TOTAL con `STOP` + `R2=0`; ningún comando confirmable en PARO; interfaz en inglés |
| `t02_ia_gemini.js` | 7 | Key guardada solo en el navegador; Flash saturado (503) → respaldo automático a Flash-lite; telemetría del generador y del PLC en cada consulta; diagnóstico (`answer`) sin botón de confirmar; Gemini Vision con la foto como `inlineData`, hallazgos y tabla de bornes |
| `t03_plc_simulado.js` | 26 | Mapa por defecto igual al programa actual de ISPSoft (7 filas, con X0/X1 de solo lectura por FC02 y M2 Paro_MODBUS escribible); al actualizar desde el mapa anterior se conserva la escala ×1000; 10 direcciones Modbus (D0, D4095, D4096, D7004, D9999, M0, M1535, M1536, X7, Y10) y D10000 fuera de rango; escritura bloqueada en PARO TOTAL; entradas X0/X1 leídas; lectura de AO1 en D7004; escritura manual de M0; «activa M2» → FC05 2050 ← FF00 con confirmación; D7004 y X1 de solo lectura (`E_PLC_RO`); diagnóstico local; vía ESP32 con `MBR,3,39771,3` → `MBV` |
| `t04_puerto_serie.js` | 14 | Conectar y desconectar 3 veces (aperturas = cierres) con el CH340 identificado; PLC sin respuesta; puerto ocupado (menciona ISPSoft/COMMGR); puerto Bluetooth rechazado; puerto que no abre (se suelta a los 6 s); stream que se cierra sin congelar la página; aviso con puerto CP210x; cable retirado a media sesión y reconexión; RTU solo con 8 bits |
| `t05_detectar_parametros.js` | 4 | *Detectar parámetros* encuentra RTU 9600 8E1 (la configuración real del PLC del autor), conecta y la guarda; sin respuesta indica que no llegó ningún byte |
| `t06_graficas.js` | 23 | En tema oscuro y claro: tooltip con todas las señales, lecturas fuera de escala señaladas, errores absurdos acotados (> +999 %), sugerencia *Escala ×1000* con los valores reales (8925 y 3300), lectura en volts tras escalar, información al pasar el cursor por un texto, ventana de 30 s y pausa, tooltip de la señal en vivo, tooltip y chip del paso actual en la rutina, sin errores de JavaScript; en celular, sin desplazamiento horizontal |
| `t07_mapa_registros.js` | 4 | Ningún campo de la tabla del mapa se sale de su celda a 1440, 1100, 820 y 390 px |
| `t09_sesion_compartida.js` | 24 | Servidor PeerJS local + laptop y celular emulado: conexión por WebRTC, QR, lecturas en vivo (con el NTC), comando del celular interpretado por Gemini en la laptop y confirmado desde el celular, foto revisada con Gemini Vision con la key de la laptop, escritura al PLC, atajo y deslizador del celular aplicados en la laptop, cambio de la laptop visto en el celular, rutina iniciada desde el celular con avance visible, PARO desde el celular, rechazo con PARO activo (escritura y deslizador), Rearmar desde el celular, límite de 6 dispositivos y fin de la sesión |
| `t10_entradas_ntc_calibracion.js` | 25 | Pulsos de 200–250 ms en X1/X0 contados y **enclavamiento** (el último botón queda ON y apaga al otro); NTC en D1110 igual a la fórmula del VI (800 → 34.41 °C) y recálculo al cambiar β; «activa X1» → `E_PLC_RO`; «corrige la temperatura para que…» → ajuste del NTC sin PARO y guardado; «para» sola sí es PARO; «calibra la salida» → elegir PLC o multímetro; calibración **guiada** con 3 valores dictados (a 0.9967, b −0.013) y restauración de la salida; calibración por voz con 1 y 2 puntos, `E_CAL_RANGE`, `E_CAL_RES`; calibración automática con el PLC (ganancia ≈ 1.011 del error simulado), envío de `C1`, PLC = generador después de calibrar y cancelación con PARO |
| `t08_tramas_modbus.js` | 6 | Tramas de `src/plc.js` contra vectores de referencia (ASCII `:01031456000290`, `:0106145C0BB8C6`; RTU `010300000001840A`), decodificación con signo y el firmware `modbus_gw.py` con un `machine` simulado (`tests/test_modbus_gw.py`, 8 casos) |

## Último resultado

Entorno: Linux, Node 22.23, Python 3.13, Playwright 1.63 con Chromium sin interfaz (WebGL por software), three.js r128 local.

```
t01_comandante.js            13/13
t02_ia_gemini.js              7/7
t03_plc_simulado.js          26/26
t04_puerto_serie.js          14/14
t05_detectar_parametros.js    4/4
t06_graficas.js              23/23
t07_mapa_registros.js         4/4
t08_tramas_modbus.js          6/6
t09_sesion_compartida.js     24/24
t10_entradas_ntc_calibracion 25/25
TODAS LAS PRUEBAS PASARON   (146/146)
```

## Validación con hardware real

| Qué | Estado | Detalle |
|---|---|---|
| App ↔ ESP32 por Bluetooth (BLE) | ✅ Probado | Conexión, control de salidas y modo LISTO con la placa del autor (Edge en Windows) |
| Gemini con key real | ✅ Probado | Funcionó con `gemini-3.5-flash-lite` después de agregar la selección automática de modelo y el respaldo por saturación |
| PLC DVP-20SX2 por USB (Web Serial) | ✅ Probado | Conecta con *Detectar parámetros* en **RTU 9600 8E1 · estación 1** por un USB-SERIAL CH340. Lecturas reales: D7004 raw 8925 con el generador en 10 V, D7005 raw 3300 con 4.5 V, D7003 = 20 con 20 mA, M0 = ON (con el programa anterior; el programa actual se probó en simulación) |
| Escalado de D7004/D7005 | ✅ Resuelto en la 3.5 | Llegan en mV (lo confirma el VI de LabVIEW, «Voltaje 1 (mV)» 0–10000): el mapa usa RAW 0–10000 por defecto. Con esa escala CH0 leía ≈ 8.9 V con 10 V enviados y CH1 ≈ 3.3 V con 4.5 V: es lo que corrige *Calibrar con el PLC* (revisar también el escalado de CH1 en el programa) |
| Botones X0 / X1, NTC, calibración | ⏳ Por probar con el PLC | Probados con PLC y puerto serie simulados. El NTC usa D1110 y la fórmula del VI (que en LabVIEW leía bien); el enclavamiento reproduce el del programa |
| Sesión compartida | ⏳ Por probar en red real | Probada con servidor PeerJS local entre navegadores del mismo equipo |
| Pasarela `firmware/modbus_gw.py` | ⏳ Sin probar | Verificada solo con UART simulado; falta el módulo RS-485 y el cableado al COM2 |
| Gemini Vision con foto real del tablero | ⏳ Sin confirmar | Probado con API simulada |

## Limitaciones conocidas

- Web Serial y Web Bluetooth solo existen en Chrome y Edge de escritorio (y Bluetooth en Chrome de Android). En iPhone y Firefox la app funciona solo en modo demo.
- Web Serial no expone el número de COM: el puerto se elige en la ventana del navegador.
- Las pruebas usan WebGL por software, así que no miden el rendimiento del visor 3D; el perfil de la página mostró que el JavaScript propio de la app consume muy poco. En ese entorno cada cuadro 3D bloquea el hilo ~1 s, por eso las pruebas de tiempo real (puerto serie, pulsos, calibración, sesión) corren con `NO3D=1`, que deja la app sin visor.
- El firmware principal `plc_ble.py` no está en el repositorio, así que no tiene pruebas automáticas.
