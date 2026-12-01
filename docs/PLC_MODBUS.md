# PLC Delta DVP-20SX2 · Modbus, gráficas, diagnóstico con Gemini y visión

[← Volver al README](../README.md)

<img src="img/plc_modbus.jpg" alt="Tarjeta del PLC Delta en línea por USB: lecturas de D7004, D7005 y D7003 comparadas contra el generador, bobinas y entradas del programa (M0, X1, X0, M2) y gráfica por carriles con el tooltip de todas las señales" width="610">

La tarjeta **PLC Delta DVP-20SX2 · Modbus** reemplaza al VI de LabVIEW (`NTC.vi`): lee y escribe el PLC por Modbus desde la misma página que controla el generador. Así se cierra el lazo de prueba. La ESP32 genera la señal, el PLC la mide en sus entradas analógicas, la app compara ambos valores en vivo y la IA puede explicar la diferencia.

## Contenido

- [Configuración comprobada](#configuración-comprobada)
- [Transportes](#transportes)
- [Conectar desde la laptop](#conectar-desde-la-laptop-usb--serie)
- [Identificar el puerto COM correcto](#identificar-el-puerto-com-correcto)
- [Detectar parámetros](#detectar-parámetros)
- [Parámetros y tiempos de espera](#parámetros-y-tiempos-de-espera)
- [Direccionamiento Modbus del DVP](#direccionamiento-modbus-del-dvp)
- [Mapa de registros](#mapa-de-registros)
- [Botones físicos (X0 / X1)](#botones-físicos-x0--x1)
- [Temperatura NTC](#temperatura-ntc)
- [Lecturas y gráfica en vivo](#lecturas-y-gráfica-en-vivo)
- [Calibración con el PLC](#calibración-con-el-plc)
- [Escritura segura](#escritura-segura)
- [Voz e IA con telemetría](#voz-e-ia-con-telemetría)
- [Gemini Vision](#gemini-vision--revisión-del-cableado)
- [Robustez de la conexión](#robustez-de-la-conexión)
- [Problemas comunes](#problemas-comunes)

## Configuración comprobada

Primera conexión con el PLC real del autor (1 de diciembre de 2026, laptop Windows con Edge):

| Elemento | Valor |
|---|---|
| Puerto | `USB-SERIAL CH340` (VID 1A86 · PID 7523). La laptop tiene dos CH340 (COM6 y COM10, dispositivos distintos) y puertos COM3, COM4, COM5 y COM8 de Bluetooth clásico que no se usan. |
| Protocolo | **Modbus RTU · 9600 baudios · 8E1 · estación 1** (encontrado con *Detectar parámetros*) |
| Programa | `SenalesModbusNTC` en ISPSoft, que pasa las entradas analógicas a D7000–D7005 |
| Lecturas | D7004 `voltaje1` y D7005 `voltaje2` llegan en **milésimas de volt** (raw 8925 ≈ 8.93 V). D7003 `amp4_20` llega en mA enteros (raw 20 = 20 mA) |

Lo mismo indicaba el VI de LabVIEW, que graficaba «Voltaje 1 (mV)» de 0 a 10000 y «Voltaje 2 (mV)» de 0 a 4500. Por eso, desde la versión 3.5 el mapa usa **RAW 0–10000 = 0–10 V** por defecto para D7004 y D7005.

## Transportes

Un navegador no puede abrir conexiones Modbus por red, así que la app ofrece tres caminos:

| Transporte | Dispositivo | Cómo funciona |
|---|---|---|
| **USB / serie** | Laptop con Chrome o Edge (Windows, macOS, Linux) | **Web Serial API**: cable USB del PLC (puerto COM virtual) o adaptador USB-RS485/RS232. La app es el maestro Modbus. Es el reemplazo directo de LabVIEW y el que se usa con el PLC del autor. |
| **Vía ESP32** | Celular Android o laptop | La ESP32, ya conectada por BLE, hace de maestro Modbus por RS-485 hacia el COM2 del PLC. Necesita un módulo RS-485 y [`firmware/modbus_gw.py`](../firmware/README.md), que no está probado en hardware. |
| **PLC simulado** | Cualquiera | DVP-20SX2 virtual dentro de la página que corre el mismo programa de ISPSoft: "mide" las salidas del generador y las escala en D7003–D7005. Sirve para la demo y para practicar. |

> Chrome para Android no tiene Web Serial por USB, por eso en el celular el camino es **Vía ESP32**. En iPhone no funciona ninguno de los dos (no hay Web Bluetooth ni Web Serial).

## Conectar desde la laptop (USB / serie)

1. Conecta el PLC por USB (o el adaptador) e instala el driver si Windows no crea el puerto COM. Para el CH340 es el driver de WCH.
2. En ISPSoft pon el PLC en **Offline** o cierra ISPSoft. Mientras esté en línea, su administrador de comunicaciones (COMMGR) tiene el puerto abierto y Windows no deja abrirlo dos veces. Cierra también LabVIEW y cualquier monitor serie.
3. En la tarjeta del PLC elige **USB / serie**, revisa **Parámetros de comunicación** y pulsa **Conectar PLC**.
4. Edge muestra la lista de puertos con su nombre y COM: elige el del PLC.
5. Si es la primera vez o no sabes el formato, usa **Detectar parámetros** en lugar de *Conectar PLC*.

Al conectar, la tarjeta muestra el chip USB del puerto elegido (por ejemplo `WCH CH340/CH9102 · VID 1A86 PID 7523`), el formato, la estación y cuántas lecturas lleva.

## Identificar el puerto COM correcto

Web Serial no muestra el número de COM dentro de la página: el puerto se elige en la ventana de Edge, que sí muestra el nombre del dispositivo y su COM. Para saber cuál es cuál:

1. Abre el **Administrador de dispositivos → Puertos (COM y LPT)** y desconecta/conecta cada cable: el COM que desaparece y vuelve es el de ese cable.
2. O en PowerShell:
   ```powershell
   Get-CimInstance Win32_PnPEntity | ? Name -match '\(COM\d+\)' | select Name, DeviceID
   ```
3. *USB-SERIAL CH340* es el chip de la mayoría de los adaptadores USB-RS485/RS232 y también de algunas placas ESP32. Si hay dos CH340 (como COM6 y COM10), son dos cables distintos: el final del `DeviceID` (`…&0&4`, `…&0&9`) indica el puerto USB físico. *Silicon Labs CP210x* casi siempre es una ESP32.
4. Los puertos *Serie estándar sobre el vínculo Bluetooth* son de Bluetooth clásico (teléfonos, audífonos…) y no sirven para el PLC. La app los rechaza con un aviso.

En la app, **la ESP32 se conecta por Bluetooth, no por un COM**. Si eliges un puerto CP210x o Espressif (típico de la ESP32), la app pide confirmación antes de abrirlo, porque abrirlo reinicia la ESP32 y corta el Bluetooth.

## Detectar parámetros

El botón **Detectar parámetros** (transporte USB / serie) prueba en el puerto que elijas:

- **Velocidades:** 9600, 19200, 38400, 57600, 115200 y 4800 baudios.
- **Modbus ASCII:** formatos 7E1, 8E1, 8N1, 7O1, 8O1 y 8N2.
- **Modbus RTU:** formatos 8E1, 8N1, 8N2 y 8O1.
- **Estación:** la configurada y la 1.

Lee el primer registro D del mapa. Si el PLC responde (aunque sea con una excepción Modbus), se conecta con esa combinación y la guarda. Si nada responde, distingue dos casos:

- **No llegó ningún byte:** ese COM no es el del PLC, o el cable está mal (TX/RX en RS-232; A/B y GND en RS-485).
- **Llegaron bytes:** el cable funciona, pero la estación (D1121 en el PLC) o el modo del puerto no coinciden, o el programa usa ese puerto como maestro (instrucción MODRW).

Encuentra una configuración común en segundos; recorrer todas las combinaciones sin respuesta tarda cerca de un minuto, y se puede detener en cualquier momento.

## Parámetros y tiempos de espera

| Parámetro | Dónde | Valor por defecto |
|---|---|---|
| Modo, baudios, formato, estación | *Parámetros de comunicación* (se guardan en el navegador) | ASCII · 9600 · 7E1 · estación 1 (fábrica Delta, como el VI) |
| Formatos válidos | Selector *Formato* | ASCII: 7E1, 7O1, 8E1, 8O1, 8N1, 8N2 · RTU: solo 8 bits (la app no deja elegir RTU con 7 bits) |
| Intervalo de lectura | *Lectura cada (ms)* | 500 ms; con fallas espera más (hasta 5 s) y con la pestaña en segundo plano, al menos 2 s |
| Respuesta del PLC por USB | — | 1 s (0.35–0.85 s por intento durante la detección, según los baudios) |
| Apertura del puerto | — | 6 s; después se suelta y se informa |
| Respuesta de la ESP32 a la app | — | 2.5 s |
| Respuesta del PLC a la ESP32 | `firmware/modbus_gw.py` | 0.4 s (`TIMEOUT_MS`) |

El firmware usa la misma notación de formato que la app (`fmt='8E1'`). Ver [firmware/README.md](../firmware/README.md).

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

Las tramas ASCII llevan `:` + hex + LRC + CRLF, y las RTU llevan CRC-16 (0xA001). La app agrupa los registros contiguos para leerlos con una sola petición: D7003–D7005 se leen juntos (`FC03 · 39771 × 3`), M0 y M2 en un bloque (`FC01 · 2048 × 3`) y X0–X1 en otro (`FC02 · 1024 × 2`).

## Mapa de registros

<img src="img/mapa_registros.jpg" alt="Tabla del mapa de registros con columnas Nombre, Área, número, Modbus, RAW min/max, ING. min/max, Unidad, Escritura y Vínculo" width="760">

El mapa inicial usa las variables del programa de ISPSoft (`SenalesModbusNTC`). Se edita, exporta e importa como JSON desde **Mapa de registros** y se guarda en el navegador:

| Nombre | Registro | Modbus | Crudo → ingeniería (por defecto) | Escritura | Vínculo |
|---|---|---|---|---|---|
| Voltaje 1 · CH0 | D7004 (`voltaje1`) | 39772 | 0…10000 mV → 0…10 V | no | 0–10 V |
| Voltaje 2 · CH1 | D7005 (`voltaje2`) | 39773 | 0…10000 mV → 0…10 V | no | 0.5–4.5 V |
| Corriente 4-20 mA | D7003 (`amp4_20`) | 39771 | 4…20 → 4…20 mA | no | 4–20 mA |
| Aux | M0 | 2048 | bobina (relevador interno) | sí | — |
| Arranque | X1 | 1025 | entrada física (botón de arranque), se muestra **enclavada** | no | — |
| Paro | X0 | 1024 | entrada física (botón de paro), se muestra **enclavada** | no | — |
| Paro_MODBUS | M2 | 2050 | bobina: paro del proceso desde la app | sí | — |
| Temperatura NTC | D1110 (el registro que leía el VI) | 5206 | fórmula del VI: 1 / (0.003354 + ln(D/(2000−D))/3950) − 273.15 | no | — |

- **Arranque y Paro son entradas físicas** (`X1`, `X0`): la app muestra su estado pero no puede escribirlas; un intento por voz responde `E_PLC_RO`. Para detener el proceso desde la app se usa **`M2 Paro_MODBUS`**.
- **Al actualizar desde un mapa guardado**, la app hace los cambios una sola vez y conserva tus ajustes:
  - desde M1 Arranque / M2 Paro, adopta el programa actual y conserva las escalas de D7003–D7005;
  - desde la versión 3.4, agrega la fila del NTC y cambia D7004/D7005 de RAW 0–10 a 0–10000.
- **Si tu programa guarda los voltajes de otra forma** (por ejemplo, en volts enteros), cambia RAW MAX en el mapa. La fila te ofrece **Escala ×10ⁿ** si el valor no cuadra con la escala.
- Los registros crudos del convertidor son `D7000` (AD_CH0), `D7001` (AD_CH1) y `D7002` (AD_CH3). Se pueden agregar con **+ Registro** (±10 V = ±2000, ±20 mA = ±1000).
- Cada fila define nombre, área (D, M, X, Y), número, rango crudo, rango de ingeniería, unidad, si se puede escribir y sus límites, con qué salida del generador se compara (`v10`, `v45`, `ma`) y la **conversión** (lineal o NTC). La columna **Modbus** muestra la dirección calculada.
- La tabla tiene anchos fijos por columna y se desplaza de lado en pantallas angostas, sin que ningún campo se encime.

> **Resolución:** con RAW 0–10000 = 0–10 V la resolución es de 1 mV. Un registro con RAW 0–10 = 0–10 V solo entregaría 1 V por cuenta. La comparación contra el generador tolera ±½ cuenta y el diagnóstico avisa cuando la resolución es gruesa. Para ver decimales, guarda el valor escalado en ISPSoft (×1000 o ×100) y ajusta RAW MAX.

## Botones físicos (X0 / X1)

`X0 Paro` y `X1 Arranque` son botones de pulso: si se leen solo cada medio segundo, una pulsación breve se pierde entre dos lecturas. Por eso las entradas `X` se leen aparte:

- **Lectura rápida:** cada 150 ms (300 ms vía ESP32), con `FC02 · 1024 × 2`. Se intercala con la lectura normal sin apilar peticiones.
- **Memoria de pulsos:** cada flanco OFF → ON se cuenta. La fila muestra *pulsado N veces · último hace X s* aunque el botón ya se haya soltado, y la gráfica marca el pulso en su franja.
- Los pulsos también van en la telemetría para la IA y en el diagnóstico local.
- Un pulso de menos de ~150 ms todavía puede escaparse. Si hace falta, el programa de ISPSoft puede retener la entrada en una marca M.

**Enclavamiento como en el programa.** Los botones son de pulso, pero el programa los enclava: al presionar Arranque queda en marcha hasta que se presiona Paro, y viceversa. La app lo muestra igual:

- El último botón presionado queda **ON** y apaga al otro, aunque ya se haya soltado.
- La fila indica *enclavado · botón suelto / presionado*.
- La gráfica dibuja la franja enclavada.
- Activar **M2 Paro_MODBUS** desde la app también cuenta como paro.
- Al conectar, ambos aparecen en OFF hasta el primer pulso, porque el estado del programa antes de conectar no se puede leer desde estas entradas.
- En el mapa, la columna **Conversión** de cada entrada X permite elegir *pulso* (tal cual), *enclava (arranque)* o *desenclava (paro)*.

## Temperatura NTC

La fila **Temperatura NTC** lee **D1110**, igual que el VI de LabVIEW, y calcula la temperatura con la misma fórmula:

```
T °C = 1 / (0.003354 + ln(D1110 / (2000 − D1110)) / 3950) − 273.15
```

- `0.003354` es 1/298.15 K, o sea, la referencia de 25 °C.
- `D1110 / (2000 − D1110)` es la proporción R_NTC / R₂₅ en un divisor con la resistencia fija igual a R₂₅, donde 2000 cuentas son el voltaje completo de alimentación.

La app hace ese cálculo con la ecuación Beta general y estos valores por defecto: RAW 0–2000 = 0–10 V, Vs 10 V, R fija 10 kΩ, R₂₅ 10 kΩ, β 3950, T₀ 25 °C, NTC a GND. Con ellos da exactamente lo mismo que el VI; por ejemplo, D1110 = 1000 → 25.00 °C y D1110 = 800 → 34.41 °C. Si cambias el sensor o el divisor, ajusta los parámetros en la fila que aparece bajo el NTC en el **Mapa de registros**.

- **Ajuste fino (°C):** se suma a la temperatura calculada. Se fija a mano en el mapa o por voz: *«la temperatura real es 23.5 grados»*. La app compara con lo que lee, propone el ajuste y lo guarda al confirmar. **Nunca mueve salidas ni escribe en el PLC.**
- Si el PLC ya calculara los °C en otro registro (por ejemplo ×10), elige **Conversión → lineal** con su escala.

Si el voltaje queda fuera del divisor (NTC desconectado o en corto), la fila muestra «—» y el diagnóstico lo avisa.

## Lecturas y gráfica en vivo

**Filas.** Cada registro muestra el valor en unidades de ingeniería, el valor crudo y, si está enlazado, lo que manda el generador con el **error en % de escala**. Verde: dentro de ±½ cuenta + 1 %; ámbar: un poco más; rojo: desviación clara. Al pasar el cursor:

- sobre la dirección: cómo se calcula la dirección Modbus y la función;
- sobre el valor: la fórmula de escalado y la resolución;
- sobre el error: qué compara.

**Sugerencia de escala.** Si un valor es mucho mayor que la escala del mapa (por ejemplo raw 8925 con RAW MAX = 10), la fila ofrece **Escala ×10ⁿ** con la potencia de 10 que lo deja dentro del rango. Es un clic, queda en la bitácora y se puede revertir en el mapa.

**Gráfica.**

- **Un carril por señal**, cada uno con su eje, su unidad y el valor actual. Nunca se mezclan volts y mA en un mismo eje.
- **Línea continua:** lo que lee el PLC. **Punteada:** lo que manda el generador a esa entrada.
- **Bobinas** como franjas ON/OFF a lo largo del tiempo.
- **Cruz con tooltip:** al pasar el cursor (o tocar en el celular) muestra los valores de todas las señales en ese instante, con la diferencia contra el generador.
- **Fuera de escala:** la línea no se sale; aparecen marcas ▲▼ rojas en el borde y un aviso en el encabezado del carril.
- **Controles:** **30 s / 1 min / 5 min** cambian la ventana; **Pausar** congela la gráfica (las lecturas se siguen guardando); **CSV** descarga los últimos 5 min de PLC y generador.
- La paleta de las series está validada para daltonismo y contraste en tema claro y oscuro.

Si el PLC deja de responder, la tarjeta pasa a **Error**, sigue reintentando con espera creciente y lo anota en la bitácora. Al volver a responder regresa sola a **En línea**.

## Calibración con el PLC

El PLC puede servir como instrumento para calibrar las salidas del generador: compara lo que manda cada salida con lo que mide su entrada y corrige la ESP32 para que coincidan.

1. Pulsa **Calibrar con el PLC** en la fila del registro (D7004 o D7005), o di *«calibra la salida de 0 a 10 con el PLC»*. Si solo dices *«calibra la salida de 0 a 10»*, la app pregunta si quieres usar **lo que mide el PLC** o **tu multímetro**; responde con un clic o diciendo *«con el PLC»* / *«con el multímetro»*.
2. La tarjeta muestra el plan: 5 puntos (0, 2.5, 5, 7.5 y 10 V en AO1), el registro que se lee y su resolución. Se confirma con **Iniciar calibración automática**.
3. La app pasa a EJECUTANDO y recorre los puntos **sin corrección** (`R<n>`). En cada uno espera 1.8 s a que se estabilicen el filtro RC y el promedio del PLC, y luego promedia 3 lecturas nuevas.
4. Al terminar, la salida vuelve a su valor y aparece la recta `V_real = a · V_mando + b`, con la tabla de errores antes y después.
5. **Guardar calibración en la ESP32** envía `C<n>=a,b`. Desde ese momento el generador entrega lo que mide el PLC.

En modo demo (la ESP32 virtual tiene un error de ganancia de 1.1 %) la calibración encuentra a ≈ 1.010, y después el PLC lee 7.50 V con 7.50 V pedidos.

**Protecciones:**

- **Resolución:** solo calibra si el registro tiene resolución suficiente (al menos 0.5 % de la escala). `amp4_20` en mA enteros no alcanza, y la app responde `E_CAL_RES`: calibra el 4–20 mA con el multímetro por voz, o escálalo ×100 en ISPSoft.
- **Límites de la ESP32:** la corrección debe estar dentro de lo que acepta el firmware (a 0.5–2, b ±1 V; m 0.5–10 mA/V, c ±10 mA). Si no, `E_CAL_RANGE`.
- **Interrupciones:** PARO TOTAL, perder el PLC o la ESP32, o pulsar **Detener**, cancelan la medición sin guardar nada.

También se puede calibrar **dictando lo que marca el multímetro** (con Gemini o con el intérprete local); ver [GUIA_DE_USO.md](GUIA_DE_USO.md#calibración-por-voz).

## Escritura segura

Toda escritura, sea manual, por voz o propuesta por la IA, pasa por el mismo validador determinista:

1. **PARO TOTAL** activo → `E_LATCHED`.
2. PLC desconectado → `E_PLC_OFF`.
3. Registro no marcado como escribible en el mapa → `E_PLC_RO`.
4. Valor fuera de los límites de escritura → `E_OUT_OF_RANGE`; dirección fuera del DVP o valor fuera de 16 bits → `E_HW_LIMIT`.
5. Lo que propone la voz o la IA se muestra en una tarjeta con la función (FC05/FC06), la dirección y el valor crudo, y **solo se escribe al confirmar**. Antes de enviar se vuelve a validar.

Cada escritura queda en la bitácora de auditoría.

## Voz e IA con telemetría

En cada consulta, el motor de IA recibe junto con el comando un JSON con el estado del generador (enlace, estado del latch, salida activa, valores de AO1–AO3 y lazo) y las lecturas del PLC:

```json
{ "generator": { "link": "demo", "state": "IDLE", "active_output": "0–10 V",
                 "outputs": { "AO1_0_10V": 5.0, "AO2_0_5_4_5V": 0.5, "AO3_0_5V": 0.0, "loop_4_20mA": 4.0 } },
  "plc": { "connected": true, "transport": "serial", "error": null,
           "readings": [ { "reg": "D7004", "modbus": 39772, "name": "Voltaje 1 · CH0", "value": 4.98, "unit": "V",
                           "raw": 4980, "writable": false, "resolution": 0.001, "linked_to": "v10" } ] } }
```

El prompt también conoce las variables del programa (D7000–D7005, M0 Aux, X0 Paro y X1 Arranque de solo lectura, M2 Paro_MODBUS). Con eso la IA puede:

- **Responder y diagnosticar** (`intent: "answer"`): «¿Qué está leyendo el PLC?», «Hazme un diagnóstico». La respuesta se muestra y se lee en voz alta.
- **Proponer ajustes al generador** (`set_output`, `run_routine`), que se validan igual que siempre.
- **Proponer escrituras al PLC** (`intent: "plc_write"`, `plc: { area, index, value }`), que siguen la cadena de escritura segura.

Sin IA externa, el intérprete local también entiende:

| Frase | Acción |
|---|---|
| «escribe 500 en D7010» · «write 500 to D7010» | Escritura de registro, si está marcado como escribible en el mapa (con confirmación) |
| «activa M2» · «apaga M0» · «turn on M2» | Escritura de bobina (con confirmación). «activa X1» responde que es una entrada de solo lectura |
| «diagnóstico» · «analiza» · «qué lee el PLC» · «diagnose» | Diagnóstico local: compara generador contra PLC y marca desviaciones mayores a ±½ cuenta + 2 % FS, resolución gruesa o lazo < 3.5 mA |

## Gemini Vision · revisión del cableado

1. Toca el botón de **cámara** del comandante: en el celular abre la cámara trasera.
2. Toma la foto del tablero o del PLC. Aparece la vista previa y el botón cambia a **Inspeccionar foto**.
3. Escribe o di la pregunta («¿Está bien cableado el lazo 4–20?») y envía.

La foto (reducida a 1600 px, JPEG) se manda a **Gemini** con la pregunta y la telemetría. Gemini conoce las borneras del DVP-20SX2 (`V0+`, `I0+`, `VI0-`, `VO0`, `IO0`, `X0–X7` con `S/S`, `Y0–Y5`) y la regla del **puente V+ ↔ I+** para entradas de corriente. Devuelve:

- una respuesta general;
- hallazgos marcados como ✓ correcto, ⚠ revisar o ✕ error (polaridad, referencias comunes, puente faltante…);
- una tabla de señal → borne recomendado.

Requisitos: **Gemini con key** configurado en el botón de llave (los demás motores no reciben imágenes). La imagen solo se envía al tocar enviar y no se guarda.

**Seguridad de credenciales:** las keys de IA se guardan solo en el `localStorage` del navegador del usuario. No están en el código, en el repositorio ni en la URL. Al compartir el equipo, borra la key desde el mismo diálogo.

## Robustez de la conexión

Cambios de la versión 3.3.2 en adelante, después de que la página se congelaba al conectar el PLC:

- **Lectura sin bloqueo:** el ciclo de lectura del puerto siempre cede el hilo. Si el stream termina una y otra vez (cable o driver que se reinicia), la app da el puerto por perdido, se desconecta y avisa, en vez de congelar la página.
- **Cierre ordenado:** **Desconectar** cancela el lector, espera la petición en curso y cierra el puerto. Antes, el puerto quedaba abierto y la siguiente conexión fallaba con *The port is already open*.
- **Liberación automática:** al cerrar o recargar la pestaña se libera el puerto, y si se retira el cable USB la app se desconecta sola.
- **Conexión verificada:** solo queda *En línea* si el PLC contesta la primera lectura.
- **Lecturas encadenadas:** la siguiente empieza al terminar la anterior, nunca se apilan.
- **Vía ESP32:** un `ERR` del firmware (sin pasarela) se informa sin disparar PARO TOTAL.
- **Menos trabajo fuera de pantalla:** la gráfica del PLC y el visor 3D no se dibujan cuando no se ven.

Todo esto está cubierto por pruebas automáticas con un puerto serie simulado ([PRUEBAS.md](PRUEBAS.md)).

## Problemas comunes

| Mensaje o síntoma | Causa probable y solución |
|---|---|
| *el puerto está ocupado o no se pudo abrir* | ISPSoft en línea, COMMGR, LabVIEW, un monitor serie u otra pestaña tienen el puerto. Pon ISPSoft Offline y vuelve a intentar |
| *el PLC no respondió en 1 s con …* | COM equivocado o formato distinto: usa **Detectar parámetros** o prueba el otro USB-SERIAL |
| *llegaron N bytes que no son una respuesta Modbus válida* | El cable funciona pero el modo, los baudios o el formato no coinciden: **Detectar parámetros** |
| *ninguna combinación respondió y no llegó ningún byte* | No es el COM del PLC, o el cableado está mal (TX/RX en RS-232; A/B y GND en RS-485) |
| *elegiste un puerto Bluetooth* | Elegiste un COM de Bluetooth clásico; elige el USB-SERIAL |
| *el puerto no abrió en 6 s* | Puerto Bluetooth o driver colgado: desconecta y conecta el cable |
| *se desconectó el cable USB del PLC* | Se retiró el cable o Windows reinició el driver; vuelve a conectar |
| Aviso de *parece el USB de una ESP32* | Elegiste el COM de la placa ESP32 (CP210x/Espressif); elige el del PLC |
| Valores enormes y *fuera de escala* | La escala del mapa no coincide con el programa: pulsa **Escala ×10ⁿ** en esa fila |
| Solo se ven números enteros | La variable del PLC está en unidades enteras: escálala ×1000 en ISPSoft y ajusta RAW MAX |
| Un botón no cambia en la app | Revisa que esté en el mapa (X0 / X1) y su cableado al común `S/S`; la fila cuenta los pulsos aunque sean breves |
| La temperatura sale «—» | D1110 está en 0 o en 2000 (NTC desconectado o en corto), o el NTC está en otro registro: revisa el cableado y el registro en el mapa |
| Arranque o Paro solo se encienden mientras se presionan | En el mapa, columna Conversión de X1/X0: *enclava (arranque)* / *desenclava (paro)* |
| *E_CAL_RES* al calibrar con el PLC | El registro no tiene resolución suficiente: escálalo en ISPSoft o calibra con el multímetro por voz |
| *este navegador no tiene Web Serial* | Firefox, Safari o celular: usa Chrome o Edge en la laptop, o **Vía ESP32** |
| *la ESP32 respondió ERR* | El firmware de la ESP32 no tiene `modbus_gw.py` |
| `MBE,…,TIMEOUT` vía ESP32 | Cableado A/B invertido, tierra sin unir o pin DE incorrecto |
| La página muestra la versión anterior | Recarga sin caché con Ctrl + Shift + R |
