# Guía de uso

[← Volver al README](../README.md)

## Requisitos

- Placa alimentada con **24 V DC** en J5 y la ESP32 con `plc_ble.py` cargado.
- **Chrome en Android** o **Chrome / Edge** en Windows, macOS o Linux. Web Bluetooth no funciona en iPhone ni en Firefox.
- Abrir la página por **HTTPS** (GitHub Pages).

## Conectar

1. Toca **Conectar** y elige `ESP32-PLC` en la lista del navegador.
2. La píldora de estado cambia a **Conectado** y el LED BLE del visor 3D se enciende.
3. Al conectarse, la app pide el estado (`GET`) y muestra los valores y calibraciones guardados en la ESP32.

Si la conexión se corta, la app reintenta sola seis veces y muestra un aviso con la cuenta regresiva del estado seguro. **Reconectar** reintenta a mano.

Sin la placa, el botón **Demo** simula la ESP32 dentro del navegador (incluida la pérdida de conexión, desde la tarjeta de Seguridad).

## Comandante de seguridad

La app arranca en **PARO TOTAL** (`SAFE_STOP`): todas las salidas en 0 V y nada se mueve, ni manual ni por voz.

1. Conecta la ESP32 (o activa **Demo**) y pulsa **Rearmar** → **LISTO** (`IDLE`).
2. En LISTO funcionan el control manual, la voz, la IA y las rutinas. Cada comando de voz se confirma en pantalla.
3. La **salida activa** (0–10 V, 0–5 V, 0.5–4.5 V o 4–20 mA) se elige con sus botones o diciéndola en el comando.

- **PARO TOTAL:** el botón **PARO**, <kbd>Espacio</kbd> (fuera de campos de texto), <kbd>Esc</kbd>, decir «paro», perder el enlace o un error de la ESP32 ponen **todo en 0 V** (también la de 0.5–4.5 V) y bloquean hasta Rearmar.
- **Reset:** el botón **Reset (mínimos)** o decir «reset» llevan cada salida a su mínimo (0.5–4.5 V queda en 0.5 V), detienen la rutina y **no bloquean**.

Detalle completo en [COMANDANTE_IA.md](COMANDANTE_IA.md).

## Voz e inteligencia artificial

- **Hablar:** toca el micrófono y di el comando. **Escribir:** escríbelo y pulsa **Interpretar** o Enter.
- **Idioma:** se aceptan comandos en español o inglés; el reconocimiento usa el idioma activo (`ES | EN` en la barra superior).
- **Motor de IA:** con el botón de llave eliges *Local*, *OpenRouter*, *Ollama* o *Gemini* y pruebas la conexión. Si el motor falla, la app usa el intérprete local. Pasos en [MOTORES_IA.md](MOTORES_IA.md).
- **Confirmación:** la tarjeta muestra el valor calculado, el porcentaje, la salida, el canal y el entero que se enviará, y la app lo lee en voz alta. Pulsa **Confirmar**.
- **Salida por voz:** di en qué salida («…en la salida de 0 a 5 V», «…en la de 0.5 a 4.5», «…en la de corriente»). Si hablas en miliamperios, se usa la de corriente.
- **Bloqueos:** si el comando excede la salida, la tarjeta muestra **BLOQUEADO** con su código (`E_OUT_OF_RANGE`, `E_UNIT_MISMATCH`, …).
- **Presets:** los tres botones *Demo* prueban la IA sin hablar.

Ejemplos: *«Simula 3.5 bar en un sensor de 0 a 10 bar»*, *«Pon 12 miliamperios»*, *«Haz una rutina de 1 a 4 volts con saltos de 1 volt cada 2 segundos en la salida de 0 a 5 V»*, *«Reset»*, *«Set 12 milliamps»*, *«Emergency stop»*.

## PLC Delta por Modbus

<img src="img/plc_modbus.jpg" alt="Tarjeta del PLC con lecturas, bobinas y gráfica por carriles" width="520">

- **Laptop:** pon ISPSoft en **Offline** (o ciérralo). En la tarjeta **PLC Delta DVP-20SX2** elige **USB / serie**, pulsa **Conectar PLC** y escoge el puerto del PLC (por ejemplo *USB-SERIAL CH340*) en la ventana de Edge.
- **¿No responde?** Usa **Detectar parámetros**: prueba velocidades, ASCII/RTU y formatos, y se conecta con el que responda. Con el PLC del autor encuentra **RTU 9600 8E1**.
- **Celular:** elige **Vía ESP32** con la ESP32 conectada; necesita el módulo RS-485 y `firmware/modbus_gw.py`.
- **Sin PLC:** **PLC simulado** lee las salidas del generador como lo haría el programa de ISPSoft.
- Cada registro muestra valor, crudo y error contra el generador. Si un valor queda fuera de escala, la fila ofrece **Escala ×1000** (o la potencia de 10 que corresponda).
- **Gráfica:** un carril por señal; pasa el cursor (o toca) para ver todos los valores en ese instante. **30 s / 1 min / 5 min**, **Pausar** y **CSV** están arriba de la gráfica.
- **Escribir:** usa el interruptor de la bobina o el campo **Escribir** (requiere estar fuera de PARO TOTAL).
- Por voz: *«Activa M2»* (Paro_MODBUS), *«Apaga M0»*, *«Hazme un diagnóstico»*. Arranque (X1) y Paro (X0) son entradas físicas: se leen, pero no se escriben.
- **Foto:** el botón de cámara manda una foto del tablero a Gemini para revisar el cableado.
- **Botones Arranque (X1) y Paro (X0):** se leen cada 150 ms y la fila cuenta los pulsos, aunque sean breves.
- **Arranque y Paro:** se muestran **enclavados** como en el programa: el último botón presionado queda encendido y apaga al otro.
- **Temperatura NTC:** lee D1110 con la misma fórmula del VI de LabVIEW. Si no coincide con un termómetro, di *«la temperatura real es 23.5 grados»* para guardar un ajuste fino (no mueve ninguna salida).
- **Desde el celular:** con la laptop conectada al PLC y a la ESP32, usa la **sesión compartida** (botón del celular en la barra superior, se une escaneando el QR) para usar la cámara y la voz del celular. Ver [SESION_COMPARTIDA.md](SESION_COMPARTIDA.md).

Detalle completo en [PLC_MODBUS.md](PLC_MODBUS.md).

## Rutinas programables

1. Elige la salida y escribe el valor inicial, el final, el salto y el tiempo entre saltos (en sus unidades). También puedes dictarla por voz.
2. Elige el patrón (**Subida lineal**, **Ida y vuelta** o **5 puntos**) y la repetición (**Ciclo único** o **Bucle**).
3. Revisa la vista previa: gráfica con ejes en volts o mA y en segundos, tarjetas de **pasos, duración, recorrido y salida**, y un chip por cada valor. Pasa el cursor sobre la gráfica o un chip para ver el paso, su valor, su % y su intervalo de tiempo. Si algo excede la salida, aparece el error y no se puede ejecutar.
4. En LISTO, pulsa **Ejecutar rutina**. Una línea de progreso avanza sobre la gráfica, el chip del paso actual se resalta y los terminados se atenúan. Puedes **Pausar / Reanudar**, **Reset** (mínimos) o **PARO**.

<img src="img/rutinas.jpg" alt="Rutina en ejecución con línea de progreso, tooltip del paso, tarjetas de resumen y chips de pasos" width="520">

La **gráfica en vivo** muestra la señal, el objetivo y la banda de la salida; al pasar el cursor da el valor, el objetivo, el % y el estado en ese instante. La **bitácora de auditoría** registra cada paso (exportable a CSV).

## Controlar las salidas de voltaje

Cada tarjeta (AO1, AO2, AO3) permite:

- Mover el **deslizador** o usar **− / +** (pasos de 0.1 V; mantén presionado para repetir).
- Tocar un **atajo** (por ejemplo 2.5 V).
- Tocar el **número** para escribir el valor exacto.
- Apagar la salida con el interruptor **ON / OFF** (va a su estado seguro).

El número grande es el voltaje **pedido**; el medidor muestra la salida estimada con la respuesta del filtro RC.

## Canal 4–20 mA

- **Deslizador** de 4 a 20 mA, con **− / +** de 0.1 mA.
- **Atajos**: 4 mA (0 %), 8 mA (25 %), 12 mA (50 %), 16 mA (75 %), 20 mA (100 %).
- **Valor exacto**: toca el número y escribe `12` (mA) o `50%`.
- El medidor y la barra muestran la corriente **en vivo**, con la zona válida 4–20 mA marcada.

La corriente se fija moviendo AO3, así que **AO3 y el 4–20 mA cambian juntos**. Si AO3 está apagada, el lazo queda en su mínimo (≈ 4 mA); al pedir una corriente, la app la vuelve a encender.

## Simular fallas (AO2 · 0.5–4.5 V)

| Botón | Qué hace | Lo que debe hacer el PLC |
|---|---|---|
| Cable roto · 0 V | Pone la salida en 0 V sin calibración | Marcar alarma baja |
| Corto a Vcc · máx | Pone la salida al máximo (VMAX) | Marcar alarma alta |
| Señal normal | Regresa al último valor válido | Quitar la alarma |

## Seguridad

- **PARO TOTAL** (botón rojo, <kbd>Espacio</kbd> o <kbd>Esc</kbd>): AO1, AO2 y AO3 en 0 V (el lazo queda en ≈ 4 mA) y bloquea hasta Rearmar. **Reset** lleva cada salida a su mínimo (AO2 0.5 V) sin bloquear.
- **Al desconectarse**: *Estado seguro* o *Mantener valor*. Se guarda en la ESP32.
- **Espera antes del estado seguro**: inmediato, 2, 5, 10 o 30 s, para tolerar cortes breves.
- **Mantener la pantalla encendida**: usa Screen Wake Lock para que Android no suspenda el Bluetooth.

## Calibración

Necesitas un multímetro. Elige la pestaña del canal en la tarjeta **Calibración**.

### Salidas de voltaje (AO1, AO2, AO3)

1. Multímetro en **V DC** en la bornera del canal.
2. **1 · Medir para calibrar**: la app pone varios voltajes **sin corrección**, espera 3 s a que se estabilicen y tú escribes lo que marca el multímetro.
3. La app calcula la recta `V_real = a · V_pedido + b`, muestra el error antes y después, y la guarda en la ESP32 con **Aplicar**.
4. **2 · Verificar**: repite la medición con la corrección aplicada para comprobar el error final.

**VMAX** se puede escribir a mano (voltaje con PWM al 100 %). **Restaurar originales** vuelve a `a = 1`, `b = 0` y al VMAX de fábrica.

### Transmisor 4–20 mA

1. Multímetro en **mA**, en serie entre la clema `4–20 mA` y la carga (o la entrada del PLC).
2. **1 · Medir corriente**: la app pone AO3 en 0, 1.25, 2.5, 3.75 y 5 V y tú escribes la corriente.
3. Se calcula `I = m · V + c` y se guarda en la ESP32 (`K=m,c`). También se puede escribir a mano.
4. Ajusta los trimpots **ZERO** y **SPAN** del módulo si la recta queda muy lejos de 4 mA y 20 mA.

### Tabla y CSV

Cada medición queda en la tabla (fase antes / después, error y % de escala completa) y se guarda en el navegador. **Exportar CSV** descarga todo para el reporte.

### Calibración por voz

**Elegir cómo medir.** Di *«calibra la salida de 0 a 10»* (o la de 0.5 a 4.5, o la de corriente). La app pregunta si quieres usar:

- **Lo que mide el PLC:** automática; ver más abajo.
- **Tu multímetro:** guiada. La app pone la salida en 3 valores (20 %, 50 % y 80 % del rango) y en cada uno te pide que **digas o escribas lo que marca el multímetro** (*«marca 1.98»*, *«4.97 volts»*). Al terminar regresa la salida a su valor, muestra la corrección y la guarda en la ESP32 al confirmar. Se cancela con *«cancela»* o con PARO.

Responde con un clic o diciendo *«con el PLC»* / *«con el multímetro»*. Si ya lo dices en la frase (*«calibra la de 0 a 10 con el multímetro»*), empieza directo.

**Dictar los puntos de una vez.** Si ya mediste, dicta o escribe lo que pediste y lo que marca (con Gemini o con el intérprete local):

- *«Pedí 5 volts en la salida de 0 a 10 y el multímetro marca 4.87»*: con un punto se corrige solo el desfase.
- *«Calibra la salida de 0 a 10: a 2 volts mide 1.95 y a 8 volts mide 7.82»*: con dos o más puntos se ajusta la recta completa.
- *«A 12 miliamperios el multímetro marca 11.8»*: se corrige el transmisor 4–20 mA (`K=m,c`).

La tarjeta muestra la corrección, el error antes y después en cada punto y **Guardar calibración en la ESP32**. Nada se guarda sin confirmar. Si la corrección queda fuera de lo que acepta el firmware, se bloquea con `E_CAL_RANGE`.

### Calibración automática con el PLC

Si el PLC mide la salida con buena resolución (D7004 y D7005 en mV), la app puede calibrarla sola: botón **Calibrar con el PLC** en la fila del registro, o *«calibra la salida de 0 a 10 con el PLC»*. La salida recorre 5 puntos, se compara con lo que lee el PLC y se propone la corrección para que ambos coincidan. Detalle en [PLC_MODBUS.md](PLC_MODBUS.md#calibración-con-el-plc).

## Visor 3D

- Arrastra para girar, pellizca o usa la rueda para acercar.
- Toca los números **1–4** para ver la ficha de cada bloque de la PCB.
- **Vista explotada** levanta la ESP32, el LM2596, el transmisor y los circuitos integrados.
- Toca una bornera o su etiqueta para ir directo a su control.
- Los LEDs de encendido del LM2596 y del transmisor 4–20 mA se prenden al conectar la ESP32 (o en el modo demo) y se apagan al desconectarla; el LED azul de la ESP32 indica el enlace BLE.
- El botón **sol / luna** de la barra superior cambia entre modo claro y oscuro, y `ES | EN` cambia el idioma.
- La etapa de la salida activa (LM324 o transmisor 4–20 mA) se resalta en el modelo: en cobre en LISTO y en azul pulsante durante una rutina, con el paso actual flotando encima.
