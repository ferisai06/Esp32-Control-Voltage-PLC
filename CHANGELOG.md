# Historial de cambios

## [3.7] · 2026-12-01

### Agregado
- **Los invitados de la sesión compartida controlan el generador:** deslizadores, atajos, ON/OFF y 4–20 mA de las 3 salidas, elegir la salida activa, iniciar, pausar y detener **rutinas**, y **Rearmar** (con confirmación).
  - El celular no habla con la ESP32: manda el comando a la laptop, que valida formato, PARO, rango y canal ocupado antes de enviarlo.
  - Las respuestas de la ESP32 se reenvían a todos, así cada pantalla muestra el valor real aplicado. Al unirse, el invitado recibe el estado completo.
  - La rutina corre en la laptop y todos ven su avance.
- `t09` amplía a 24 comprobaciones: 146 en total.

### Cambiado
- La vista del invitado ya no oculta las tarjetas de salidas ni de rutinas; la barra de estado de la sesión queda arriba de todo.

## [3.6] · 2026-12-01

### Corregido
- **NTC sin lectura:** ahora lee **D1110** con la misma fórmula del VI de LabVIEW, `T = 1 / (0.003354 + ln(D1110 / (2000 − D1110)) / 3950) − 273.15` (antes leía D1112 con Vs 5 V). Se agrega un **ajuste fino** en °C, editable en el mapa o por voz (*«la temperatura real es 23.5 grados»*), que nunca mueve salidas.
- **Arranque y Paro** se muestran **enclavados** como en el programa: el último botón presionado queda ON y desenclava al otro; Paro_MODBUS (M2) también cuenta como paro. La columna Conversión de las entradas X permite elegir pulso / enclava / desenclava.
- **«Corrige la temperatura con el PLC»** ya no se toma como calibrar una salida (antes movía la salida activa).
- La palabra **«para»** ya no dispara PARO TOTAL dentro de una frase («… para que coincida»); solo sola o en «para todo» / «para ya».

### Agregado
- **Elegir cómo calibrar** una salida: *con lo que mide el PLC* (automática) o *con mi multímetro*. La versión con multímetro es guiada: la app pone 3 valores y pide dictar o escribir lo que marca. Funciona por voz, con clic y desde la sesión compartida.
- Código `E_CAL_NTC`; el esquema de IA distingue `cal.target` (salida o temperatura) y `cal.source` (PLC o manual).
- El mapa guardado se actualiza solo (versión 5).
- `t10` amplía a 25 comprobaciones (enclavamiento, fórmula del VI, temperatura por voz, elección PLC/multímetro, calibración guiada): 139 en total.

## [3.5] · 2026-12-01

### Agregado
- **Sesión compartida:** la laptop (con la ESP32 y el PLC) comparte su sesión con hasta 5 celulares, tablets o computadoras.
  - Se unen escaneando un QR; la conexión es directa y cifrada por WebRTC (PeerJS, cargado solo al usarse).
  - Los invitados ven el estado y las lecturas en vivo, usan su **cámara con Gemini Vision** (con la key de la laptop), dictan comandos, confirman tarjetas, escriben al PLC y activan PARO TOTAL.
  - Todo se valida y se ejecuta en la laptop; Rearmar solo en la laptop.
- **Temperatura NTC:** fila nueva en el mapa (D1112, canal CH2, por defecto) con conversión Beta (Vs, R fija, R₂₅, β, T₀, posición del NTC) editable en el mapa, carril en °C, telemetría y diagnóstico. Columna **Conversión** (lineal o NTC).
- **Calibración por voz:** «pedí 5 V y el multímetro marca 4.87» o varios puntos en una frase, con Gemini o el intérprete local. Se calcula la recta (o solo el desfase con 1 punto), se muestra el error antes y después, y `C<n>=a,b` / `K=m,c` se guarda en la ESP32 al confirmar.
- **Calibración automática con el PLC:** botón *Calibrar con el PLC* o «calibra la salida de 0 a 10 con el PLC».
  - Recorre 5 puntos, promedia las lecturas del PLC y propone la corrección para que generador y PLC coincidan.
  - Verifica la resolución del registro (`E_CAL_RES`) y los límites del firmware (`E_CAL_RANGE`).
  - Se cancela con PARO.
- Intents de IA `calibrate` y `auto_calibrate`; códigos `E_CAL_MAP`, `E_CAL_RES`, `E_CAL_RANGE` y `E_CAL_POINTS`.

### Corregido
- **Botones X0 Paro / X1 Arranque:** una pulsación breve se perdía entre lecturas. Ahora las entradas se leen cada 150 ms (sin apilar peticiones) y la fila cuenta los pulsos (*pulsado N veces · último hace X s*).

### Cambiado
- D7004 `voltaje1` y D7005 `voltaje2` se leen en **mV por defecto** (RAW 0–10000 = 0–10 V), como los graficaba el VI de LabVIEW. El mapa guardado se actualiza solo una vez.
- El PLC simulado mide la salida real de la ESP32 virtual (con su error), entrega D7004/D7005 en mV e incluye el NTC.
- El prompt de la IA corrige la asignación de canales (4–20 mA en CH3, NTC en CH2).
- Pruebas nuevas `t09` (sesión compartida) y `t10` (botones, NTC y calibración): 130 comprobaciones en total.

## [3.4.2] · 2026-12-01

### Cambiado
- **Mapa por defecto según el programa actual de ISPSoft**:
  - D7004 `voltaje1`, D7005 `voltaje2` y D7003 `amp4_20`;
  - M0 `Aux`;
  - **X1 `Arranque` y X0 `Paro`**, entradas físicas de solo lectura (FC02);
  - **M2 `Paro_MODBUS`**, paro del proceso desde la app (FC05).
- Al actualizar, el mapa guardado se cambia al programa nuevo una sola vez y **se conservan las escalas** que el usuario ya ajustó en D7003–D7005 (por ejemplo *Escala ×1000*).
- El PLC simulado incluye las entradas X0/X1, y la IA conoce las nuevas variables.
- El intérprete local reconoce también X/Y: «activa X1» responde que es de solo lectura (`E_PLC_RO`) en lugar de no entender.

### Corregido
- Al retirar el cable USB, la lectura en curso se corta al instante y el motivo (*se perdió el puerto serie*) ya no lo sobrescribe un error posterior.

## [3.4.1] · 2026-12-01

### Agregado
- **Código fuente en el repositorio** (`src/`) y scripts de compilación (`tools/build/build.sh`): `index.html` se genera de forma reproducible, idéntico al publicado.
- **Pruebas automáticas** (`tests/`): 8 pruebas en navegador con 94 comprobaciones y un puerto Web Serial simulado con un PLC Delta falso (ASCII/RTU), más la prueba del firmware en Python. `tests/run_all.sh` las corre todas.
- `tools/docs_capturas.js` para regenerar las capturas de la documentación.
- Documentos nuevos: `docs/PRUEBAS.md` (cobertura, resultados y validación con hardware real) y `docs/DESARROLLO.md` (código fuente, compilación y flujo de trabajo).

### Cambiado
- Documentación actualizada con todo lo de la serie 3.3–3.4:
  - README completo;
  - `PLC_MODBUS.md` reorganizado con la configuración comprobada (RTU 9600 8E1 por CH340), detección de parámetros, tiempos de espera, gráficas y robustez de la conexión;
  - conexión física con el PLC en `HARDWARE.md`;
  - pasarela Modbus en `PROTOCOLO_BLE.md`;
  - rutinas y tooltips en la guía y en el comandante.
- Capturas nuevas: app en oscuro, claro e inglés, tarjeta del PLC, mapa de registros, rutinas y señal en vivo.

## [3.4] · 2026-12-01

### Agregado
- **Gráfica del PLC interactiva**: un carril por señal con su propio eje y unidad, referencia del generador punteada, franjas ON/OFF para las bobinas, cruz con tooltip de todas las señales, ventanas de 30 s / 1 min / 5 min, pausa y exportación a CSV (historial de 5 min).
- Los valores fuera de la escala del mapa ya no se salen de la gráfica: se marcan en el borde (▲▼) y la fila sugiere con un clic la escala correcta (por ejemplo *Escala ×1000* si el PLC manda mV).
- **Señal en vivo** con cruz y tooltip (señal, objetivo, % de la salida y estado).
- **Rutinas**: vista previa más grande con ejes en unidades y segundos, tooltip por paso, cursor de progreso, tarjetas de resumen (pasos, duración, recorrido, salida) y chips de pasos que se resaltan durante la ejecución.
- Textos con información al pasar el cursor: dirección Modbus de cada registro, fórmula de escalado, % de error y tarjetas de la rutina.

### Cambiado
- Paleta de las series del PLC validada para daltonismo y contraste en tema claro y oscuro.

## [3.3.5] · 2026-12-01

### Agregado
- **Detectar parámetros**: prueba velocidades, ASCII/RTU, formatos y estación en el puerto elegido, se conecta con la combinación que responde y la guarda; si ninguna responde, indica si llegaron bytes (parámetros) o no (puerto o cableado).

## [3.3.4] · 2026-12-01

### Corregido
- El aviso de "parece una ESP32" ya no aparece con el CH340, que es el chip de la mayoría de los adaptadores USB-RS485/RS232.
- Los puertos *Serie estándar sobre el vínculo Bluetooth* se rechazan con un mensaje claro y la apertura de un puerto tiene un límite de 6 s, para que la conexión no se quede esperando.

## [3.3.3] · 2026-12-01

### Corregido
- Errores claros al conectar por USB: puerto ocupado por ISPSoft, COMMGR, LabVIEW u otra pestaña; permiso bloqueado; PLC sin respuesta (con modo, baudios, formato y estación usados) o bytes que no son Modbus.
- Aviso antes de abrir un puerto que parece el USB de una ESP32 (CP210x, CH340, Espressif), porque abrirlo la reinicia y corta el Bluetooth.
- El puerto se libera al cerrar o recargar la pestaña, y la app se desconecta si se retira el cable USB.
- RTU ya no se puede combinar con 7 bits de datos; al cambiar de modo, el formato se ajusta (ASCII 7E1, RTU 8E1).
- `firmware/modbus_gw.py` usa la misma notación de formato que la app (`fmt='7E1'`) y rechaza RTU con 7 bits.

### Agregado
- La tarjeta del PLC muestra el chip USB (VID/PID) del puerto conectado. Guía para identificar el COM correcto en `docs/PLC_MODBUS.md`.

## [3.3.2] · 2026-12-01

### Corregido
- **La página se congelaba al conectar el PLC por USB** ("Esta página no responde"): si el stream del puerto serie terminaba (cable o driver que se reinicia), el ciclo de lectura giraba sin ceder el hilo. Ahora siempre espera entre intentos y, si el puerto se pierde, desconecta y avisa.
- **«Desconectar» no cerraba el puerto**: el lector seguía bloqueando el stream y la siguiente conexión fallaba con *The port is already open*. Ahora se cancela el lector, se espera la lectura en curso y se cierra el puerto; si quedó abierto, se cierra y se reabre.
- La conexión ya no queda *En línea* si el PLC no responde a la primera lectura.
- Vía ESP32: un `ERR` del firmware (sin `modbus_gw.py`) ya no dispara PARO TOTAL; se informa que falta la pasarela.

### Optimizado
- Las lecturas se encadenan (la siguiente empieza al terminar la anterior) con espera creciente hasta 5 s cuando el PLC no contesta, y más lentas con la pestaña en segundo plano.
- La gráfica del PLC y el visor 3D no se dibujan mientras están fuera de pantalla; el búfer serie tiene límite.

## [3.3.1] · 2026-12-01

### Corregido
- **Mapa de registros**: tabla con anchos fijos por columna y desplazamiento horizontal; los campos de escritura, el vínculo y el botón ✕ ya no se enciman. Muestra la dirección Modbus de cada fila.
- **Direcciones Delta**: `D4096`–`D9999` → 36864 + (n − 4096) (0x9000) y `M1536`+ → 45056 + (n − 1536) (0xB000). Los números fuera de rango se marcan y no se consultan.
- R5 del modelo 3D: 4.7 kΩ (amarillo · morado · rojo · dorado).

### Cambiado
- **Mapa por defecto igual al programa de ISPSoft**: D7004 `voltaje1`, D7005 `voltaje2`, D7003 `amp4_20` (ya escalados), M0 Aux, M1 Arranque y M2 Paro. El mapa guardado de la 3.3 se reemplaza una vez.
- El PLC simulado replica ese programa (D7000–D7002 crudos, D7003–D7005 escalados).
- La comparación y el diagnóstico toleran ±½ cuenta del registro y avisan cuando la resolución es gruesa.

## [3.3] · 2026-11-30

### Agregado
- **PLC Delta DVP-20SX2 por Modbus** (reemplaza al VI de LabVIEW): lectura continua de registros D y bobinas M, gráfica de 60 s, comparación contra el generador con error en % de escala, y escritura de registros y bobinas.
- Tres transportes: **USB / serie** con Web Serial (Modbus ASCII o RTU, 9600 7E1 de fábrica), **vía ESP32** por RS-485 y **PLC simulado** para la demo.
- **Mapa de registros** editable (D, M, X, Y con escalado crudo → ingeniería), exportable e importable en JSON.
- `firmware/modbus_gw.py`: pasarela BLE → Modbus para la ESP32 (sin probar todavía en hardware).
- **Telemetría para la IA**: cada consulta lleva el estado del generador y las lecturas del PLC. Nuevos intents `answer` (diagnóstico hablado) y `plc_write` (escritura propuesta, validada y confirmada).
- **Gemini Vision**: foto con la cámara trasera para revisar el cableado; devuelve hallazgos y bornes recomendados del DVP-20SX2.
- Intérprete local: «escribe N en Dxxx», «activa / apaga Mn» y «diagnóstico».
- Códigos `E_PLC_OFF` y `E_PLC_RO`; guía `docs/PLC_MODBUS.md`.

## [3.2] · 2026-11-29

### Cambiado
- **Estados simplificados**: `SAFE_STOP → LISTO ⇄ EJECUTANDO`. Se quitó el paso *Armar*: después de Rearmar, la voz, la IA y las rutinas funcionan directo, siempre con confirmación en pantalla.
- **La salida se elige por voz** («…en la salida de 0 a 5 V», «…en la de corriente»); si el comando está en mA se usa la de corriente. Las rutinas dictadas cambian a su salida y llenan el formulario. Se quitó `E_PROFILE_MISMATCH`.
- **PARO TOTAL**: todas las salidas a 0 V, incluida AO2 (`STOP` + `R2=0`); el lazo queda en su mínimo ≈ 4 mA. La salida 0.5–4.5 V ya no se marca como falla mientras dura el paro.
- **J4 es la entrada del sensor NTC** y AO3 (0–5 V) va por dentro al transmisor 4–20 mA: el visor ya no anima AO3 en J4 y la tarjeta de AO3 lo indica.

### Agregado
- **Reset (mínimos)**: botón y comando de voz «reset» que llevan cada salida a su mínimo (AO2 0.5 V), detienen la rutina y no bloquean.

## [3.1.3] · 2026-11-29

### Cambiado
- Gemini en automático alterna modelos Flash y Flash-lite (hasta 6) con esperas más cortas, y el error indica qué respondió cada modelo (503, 429 o sin respuesta).

## [3.1.2] · 2026-11-29

### Corregido
- **Gemini saturado (503 / tiempo de espera)**: las peticiones piden respuesta sin "pensar" (más rápidas), reintentan una vez y, en modo automático, pasan al siguiente Flash disponible de la key (p. ej. *lite*). Si todo está saturado se muestra un mensaje claro y se usa el intérprete local.
- La prueba de conexión explica el error 429 (límite gratuito alcanzado).

## [3.1.1] · 2026-11-29

### Corregido
- **Gemini** ya no usa un modelo fijo: elige solo el Flash estable más reciente que ofrezca la key y, si Google retira el modelo (404), cambia al sugerido o vuelve a detectar el más nuevo. El diálogo permite además elegir el modelo a mano y la prueba de conexión muestra cuál respondió.

## [3.1] · 2026-11-29

### Agregado
- **Varios motores de IA** para el comandante por voz: *Local* (sin red), **OpenRouter** (una key para Claude, GPT, Qwen, DeepSeek, Llama, Gemini, Mistral…; lista de modelos en vivo, marca los gratuitos), **Ollama** (modelo en la propia computadora, lista de modelos instalados) y Gemini.
- Diálogo **Motor de IA** con prueba de conexión, mensajes de diagnóstico y la línea `OLLAMA_ORIGINS` lista para copiar.
- Respaldo automático al intérprete local si el motor falla, anotado en la bitácora; la bitácora y la tarjeta de confirmación muestran qué motor interpretó cada comando.
- Guía `docs/MOTORES_IA.md`.

### Cambiado
- La key de Gemini de la versión anterior se migra sola a la nueva configuración.

## [3.0] · 2026-11-28

### Agregado
- **Comandante de seguridad**: máquina de estados con latch `SAFE_STOP → IDLE → ARMED → RUNNING`, rearme manual, perfiles de carga (0–10 V, 0–5 V, 0.5–4.5 V, 4–20 mA con `HW_ABS = 20500 µA`) y compuerta única para todos los comandos de salida, incluido el control manual.
- **Comandante por voz + IA**: reconocimiento de voz `es-MX` / `en-US`, Gemini 2.5 Flash con esquema JSON (`set_output`, `run_routine`, `stop`), intérprete local determinista de respaldo, conversión de unidades de ingeniería (bar, psi, kPa, MPa, °C, °F, %) a enteros mV / µA, validador con códigos `E_…`, tarjeta de confirmación y lectura por voz (TTS) con silencio.
- **Rutinas programables**: subida lineal, ida y vuelta, 5 puntos; ciclo único o bucle; vista previa con minigráfica, progreso, pausa y SAFE STOP; creación por voz.
- **Gráfica en vivo** de la señal, el objetivo y la banda del perfil.
- **Bitácora de auditoría** exportable a CSV.
- **Interfaz bilingüe ES / EN** con selector en la barra superior.
- **ESP32 virtual** en el modo demo (firmware emulado a 5 Hz).
- Atajos <kbd>Espacio</kbd> / <kbd>Esc</kbd> para SAFE STOP y presets de demostración.
- En el visor 3D, la etapa activa (LM324 o transmisor) se resalta según el estado, con una etiqueta del paso de la rutina y un destello rojo al entrar en SAFE STOP.
- Documento `docs/COMANDANTE_IA.md`.

### Cambiado
- El botón PARO, la pérdida de enlace y los errores de la ESP32 activan el latch de PARO SEGURO; hay que rearmar para volver a mover las salidas.

## [2.5] · 2026-11-28

### Agregado
- **LEDs de encendido** en el módulo 4–20 mA (*Power*) y en el LM2596: se encienden con un fundido y un destello solo cuando la ESP32 está conectada o en el modo demo, y se apagan al desconectar.

## [2.4] · 2026-11-28

### Corregido
- Colores de las 12 resistencias según el marcado del autor sobre el visor (470 Ω, 1 k, 4.7 k, 6.8 k, 10 k y 15 k). La tabla de `docs/HARDWARE.md` refleja el mapeo final.

## [2.3] · 2026-11-28

### Corregido
- **Resistencias**: el sentido de lectura de las bandas estaba invertido; ahora se leen de arriba hacia abajo en las verticales y de izquierda a derecha en la horizontal, con la banda dorada al final.
- **Valores por posición** de las 12 resistencias según la placa armada (1 k, 4.7 k, 10 k, 15 k y 6.8 k); la de 6.8 k es la única de 5 bandas.

### Eliminado
- Carpeta `.claude/` (la regla de commits queda en `CLAUDE.md`).

## [2.2] · 2026-11-28

### Cambiado
- **Transmisor 4–20 mA** rehecho según la placa armada: componentes SMD con pads estañados, IC2 SOIC-14, Q1, regulador DPAK, diodo, LED *Power*, trimpots 3296W con marca W104, pistas y serigrafía (电压转电流模块, GND · IN+, GND · OUT · VCC).
- **Capacitor grande (C2)**: cuerpo moldeado café rojizo, brillante y con bordes redondeados, sobre patas largas.

### Agregado
- **Bandas de color** en las 12 resistencias; R13 con cuerpo beige de carbón.
- Marca **104** en los tres capacitores de lenteja.
- **Porta-integrados DIP-14** para el LM324; en la vista explotada el LM324 sale del zócalo.

## [2.1] · 2026-11-28

### Agregado
- **Modo claro** en gris cálido con botón sol / luna; sigue al tema del sistema y se recuerda en el navegador. La escena 3D también cambia (fondo, niebla y rejilla).
- **ESP32 NodeMCU-32S** en el visor con la geometría de su STEP (38 pines, USB-C), montada en zócalos hembra.
- Documentación técnica en `docs/` (hardware, protocolo BLE, guía de uso, modelo 3D) y capturas.

### Cambiado
- Salida del transmisor 4–20 mA: VCC y GND con **pines soldados** y una **clema de 1 polo** solo para la señal, como en la placa armada.
- `tools/pack.py` acepta módulos adicionales (`NOMBRE=archivo.glb`).

## [2.0] · 2026-11-27

### Agregado
- **PCB integrada**: el visor 3D usa la geometría real del STEP de KiCad (placa, cobre con los grabados DAIKIN / HIAPA / flama, pads, borneras, resistencias, LM324, LM7810) y del STEP del LM2596.
- **Canal 4–20 mA controlable**: deslizador, valor en mA o %, atajos 4 / 8 / 12 / 16 / 20 mA y medidor en vivo. Sin cambios de firmware.
- Bloques numerados con ficha, vista explotada y valores en vivo sobre cada bornera.
- Herramientas `tools/step2glb.py` y `tools/pack.py` para regenerar el modelo.

### Cambiado
- Tema oscuro industrial (`#0D1117` / `#161B22`) con acentos cobre `#D47A46` y azul industrial `#0097E6`.
- Se retiró el modelo de la caja impresa; ahora se muestra la PCB.

## [1.x]

- Control BLE de las salidas 0–10 V, 0.5–4.5 V y 0–5 V, módulo 4–20 mA estimado, simulación de fallas, estado seguro, calibración con CSV, modo demo y visor 3D de la caja.
