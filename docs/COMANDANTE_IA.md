# Comandante de seguridad, voz + IA y rutinas

[← Volver al README](../README.md)

<img src="img/comandante.jpg" alt="Comandante de seguridad con una rutina en curso y un comando bloqueado" width="900">

## Principio de diseño

**La IA nunca actúa directamente sobre el hardware.** Cualquier comando, venga de la voz, del texto, de un preset o de cualquier motor de IA, recorre la misma cadena determinista:

```mermaid
flowchart LR
    V["Voz / texto / preset"] --> I{"Motor elegido"}
    I -- "OpenRouter / Ollama / Gemini" --> G["IA externa o local<br/>JSON con esquema"]
    I -- "Local o si falla" --> P["Intérprete local<br/>(regex ES/EN)"]
    G --> J["JSON: intent + valores"]
    P --> J
    J -- "stop / reset" --> X["PARO TOTAL o Reset inmediato"]
    J --> C["Conversión de unidades<br/>→ enteros mV / µA"]
    C --> VAL{"Validador contra<br/>la salida elegida"}
    VAL -- error --> B["BLOQUEADO + código E_…"]
    VAL -- ok --> H["Tarjeta de confirmación<br/>+ lectura por voz"]
    H -- "humano confirma<br/>(en LISTO)" --> R["Revalidación → S1/S2/S3 por BLE"]
```

- La IA solo devuelve un JSON con `intent` (`set_output`, `run_routine`, `plc_write`, `calibrate`, `auto_calibrate`, `answer`, `stop`, `reset` o `unknown`). No calcula voltajes ni corrientes, ni valores crudos del PLC.
- La calibración distingue **salidas** (voltaje / 4–20 mA: con el PLC, con el multímetro guiado o con puntos dictados) y **temperatura** (ajuste fino del NTC, que nunca mueve salidas). Si no se dice cómo calibrar una salida, la app pregunta.
- La palabra «para» solo cuenta como PARO si va sola o en «para todo» / «para ya»: «corrige la temperatura para que coincida» ya no detiene nada.
- Cada consulta incluye la **telemetría en vivo** (estado del generador y lecturas del PLC) para que la IA pueda diagnosticar. Las escrituras al PLC (`plc_write`) pasan por su propio validador y confirmación: ver [PLC_MODBUS.md](PLC_MODBUS.md).
- El código convierte las unidades a enteros (mV o µA), valida contra la salida elegida y muestra el resultado.
- Antes de ejecutar pide una confirmación humana en pantalla y vuelve a validar.
- Las excepciones son **`stop`** (PARO TOTAL) y **`reset`** (salidas al mínimo), que se ejecutan al instante porque solo llevan las salidas a un estado más seguro.
- El firmware `plc_ble.py` **no cambia**: el comandante usa los mismos comandos `S`, `E` y `STOP` del [protocolo BLE](PROTOCOLO_BLE.md).

## Máquina de estados con latch

| Estado | ES / EN | Qué se permite |
|---|---|---|
| `SAFE_STOP` | PARO TOTAL / TOTAL STOP | Todas las salidas en 0 V y nada se mueve. Se entra al arrancar la app y tras cualquier paro o error. Sale solo con **Rearmar** (requiere ESP32 conectada o demo). |
| `IDLE` | LISTO / IDLE | Control manual, voz, IA y rutinas. Cada comando de voz o IA se confirma en pantalla antes de ejecutarse. |
| `RUNNING` | EJECUTANDO / RUNNING | Hay una rutina en curso. La salida de la rutina queda bloqueada para el control manual y para otros comandos. |

Pasan a `SAFE_STOP` (**PARO TOTAL**):

- el botón **PARO**, la tecla <kbd>Espacio</kbd> (fuera de campos de texto) o <kbd>Esc</kbd> (siempre);
- el comando de voz o texto «paro / alto / emergency stop»;
- la desconexión o pérdida del enlace BLE, una respuesta `ERR` de la ESP32 o un `SAFE` reportado por ella.

### PARO TOTAL y Reset

| Acción | Salidas | ¿Bloquea? | Comandos BLE |
|---|---|---|---|
| **PARO TOTAL** | AO1 0 V · **AO2 0 V** · AO3 0 V (el lazo 4–20 mA queda en su mínimo ≈ 4 mA, porque el transmisor no baja de ahí) | Sí, hasta **Rearmar** | `STOP` y luego `R2=0` (AO2 sin calibración a 0 V) |
| **Reset** (botón, o decir «reset» / «a mínimos») | Cada salida a su mínimo normal: AO1 0 V · AO2 0.5 V · AO3 0 V (≈ 4 mA) | No; detiene la rutina y regresa a LISTO | `S1=0`, `S2=500`, `S3=0` |

El estado seguro que aplica el propio firmware al perder la conexión sigue siendo el suyo (AO2 en 0.5 V); el PARO TOTAL de la app lleva AO2 a 0 V a propósito.

## Salidas

La salida activa define qué canal se comanda. Se elige con los botones de **Salida activa** o **por voz** («…en la salida de 0 a 5 V», «…en la de corriente»). Si el comando está en mA, se usa la salida de corriente. Si no se nombra ninguna, se usa la seleccionada. No se puede cambiar durante una rutina.

| Salida | Rango entero | Canal |
|---|---|---|
| 0–10 V | 0–10000 mV | AO1 (J1) |
| 0.5–4.5 V | 500–4500 mV | AO2 (J2) |
| 0–5 V | 0–5000 mV | AO3, interna → entrada del transmisor 4–20 mA |
| 4–20 mA | 4000–20000 µA, límite absoluto `HW_ABS = 20500 µA` | AO3 → transmisor V→I → clema 4–20 mA |

En la salida 4–20 mA, la corriente se traduce a voltaje de AO3 con la calibración `I = m·V + c` guardada en la ESP32. Si ese voltaje cae fuera de 0–5 V, el validador bloquea con `E_HW_LIMIT`. Como 0–5 V y 4–20 mA usan la misma AO3, mover una mueve la otra.

## Conversión de unidades

| Entrada | Conversión |
|---|---|
| `V`, `mV` | Directa (solo salidas de voltaje) |
| `mA`, `µA` | Directa (salida 4–20 mA) |
| `%` | Porcentaje del rango de la salida |
| `bar`, `psi`, `kPa`, `MPa`, `°C`, `°F` | Requiere el rango del sensor: `pct = (valor − mín) / (máx − mín)` y luego `mín_salida + pct · span`. Convierte entre bar/psi/kPa/MPa y °C/°F. |

Ejemplo: *«Simula 3.5 bar en un sensor de 0 a 10 bar»* en la salida 0–10 V → 35 % → **3500 mV**. En la salida 4–20 mA → **9600 µA** → `S3=1750 mV`.

## Códigos del validador

| Código | Significado |
|---|---|
| `E_OUT_OF_RANGE` | Valor, inicio, final o algún paso fuera del rango de la salida |
| `E_INVALID_STEP` | Salto ≤ 0 |
| `E_INVALID_DWELL` | Tiempo entre saltos fuera de 0.2–3600 s |
| `E_TOO_MANY_STEPS` | Más de 400 pasos |
| `E_UNIT_MISMATCH` | Unidad incompatible con la salida (p. ej. volts estando en la de corriente sin nombrar otra salida) |
| `E_NO_SENSOR_RANGE` | Unidad de ingeniería sin rango del sensor |
| `E_HW_LIMIT` | Excede el límite del hardware (`HW_ABS` o AO3 fuera de 0–5 V) |
| `E_BUSY` · `E_LATCHED` · `E_NO_LINK` | Rutina en curso, PARO TOTAL activo o sin enlace |
| `E_PLC_OFF` · `E_PLC_RO` | PLC no conectado o registro no habilitado para escritura en el mapa (las entradas físicas X y el NTC son de solo lectura) |
| `E_CAL_RANGE` | La corrección calculada está fuera de lo que acepta la ESP32 (a 0.5–2, b ±1 V; m 0.5–10 mA/V, c ±10 mA) |
| `E_CAL_POINTS` | Puntos de calibración demasiado juntos |
| `E_CAL_NTC` | El NTC no da una lectura válida (registro, cableado o divisor) |
| `E_CAL_RES` · `E_CAL_MAP` | El registro del PLC no tiene resolución suficiente para calibrar, o no hay registro vinculado a esa salida |
| `E_PARSE` · `E_MISSING` | No se encontró el valor o falta un dato de la rutina |

## Rutinas programables

| Parámetro | Ejemplo |
|---|---|
| Valor inicial / final | 3.0 V → 7.0 V (o 4.0 → 20.0 mA) |
| Salto | 0.5 V (o 2.0 mA) |
| Tiempo entre saltos | 2.0 s |
| Patrón | **Subida lineal**, **Ida y vuelta** (histéresis: sube y regresa escalón por escalón) o **5 puntos** (0-25-50-75-100 % de la salida) |
| Repetición | Ciclo único o bucle continuo |

- **Antes de ejecutar** muestra una gráfica de los escalones con ejes en unidades y segundos, tarjetas de pasos, duración, recorrido y salida, y un chip por valor. Al pasar el cursor por la gráfica o un chip aparece el paso, su valor, su % de la salida y su intervalo de tiempo. Cualquier error del validador bloquea el botón y muestra el código.
- **Durante la ejecución** una línea de progreso avanza sobre la gráfica (lo pendiente queda tenue), el chip del paso actual se resalta y una barra indica `Paso 3 de 9 · 4.00 V · siguiente salto en 1.4 s`. Se puede pausar, reanudar, hacer **Reset** o **PARO TOTAL**.
- **En el visor 3D** la etapa activa (LM324 o transmisor) se resalta en azul, con una etiqueta flotante del paso actual.
- **Por voz, eligiendo la salida:** *«Haz una rutina de 1 a 4 volts con saltos de 1 volt cada 2 segundos en la salida de 0 a 5 V»*, *«rutina de ida y vuelta de 4 a 20 miliamperios de 4 en 4 cada 3 segundos»* (salida de corriente) o *«Run a step routine from 3 to 7 volts in 0.5 V steps every 2 seconds on the 0 to 10 V output»*. La app cambia a esa salida, llena el formulario y pide confirmación.

## Motores de IA

El motor que interpreta los comandos se elige con el botón de **llave** de la barra superior:
- **Local:** reglas dentro de la página; sin red ni cuenta.
- **OpenRouter:** una key para Claude, GPT, Qwen, DeepSeek, Llama, Gemini…
- **Ollama:** modelo en tu propia computadora; gratis y sin internet.
- **Gemini:** Google, con el modelo Flash más reciente detectado automáticamente (capa gratuita de AI Studio).

Todos usan el mismo prompt (acepta español o inglés y devuelve `rationale` en el idioma activo) y el mismo esquema JSON, con `temperature: 0`.

Si el motor falla, la app pasa al intérprete local y lo anota en la bitácora. Guía de configuración paso a paso: **[MOTORES_IA.md](MOTORES_IA.md)**.

Esquema de respuesta:

```json
{
  "intent": "set_output | run_routine | plc_write | calibrate | auto_calibrate | answer | stop | reset | unknown",
  "value": 3.5, "unit": "bar",
  "sensor_min": 0, "sensor_max": 10, "sensor_unit": "bar",
  "profile_hint": "0-10V | 0-5V | 0.5-4.5V | 4-20mA",
  "routine": { "start": 3, "end": 7, "step": 0.5, "dwell_s": 2, "pattern": "ramp_up | up_down | five_point", "loop": false, "unit": "V" },
  "plc": { "area": "D | M", "index": 1, "value": 1 },
  "cal": { "target": "output | temperature", "source": "plc | manual | null", "real": null, "unit": "V", "points": [ { "set": 2, "measured": 1.95 }, { "set": 8, "measured": 7.82 } ] },
  "answer": "Respuesta o diagnóstico para leer en voz alta",
  "rationale": "Frase corta en el idioma de la interfaz"
}
```

## Voz

- **Reconocimiento:** `SpeechRecognition` con `es-MX` o `en-US` según el idioma de la interfaz (Chrome y Edge). Se activa con el botón de micrófono y envía el comando al terminar la frase.
- **Lectura (TTS):** `speechSynthesis` en el mismo idioma. Lee el valor calculado antes de confirmar (*«9.60 miliamperios, 35 por ciento, ¿confirmar?»* / *«9.60 milliamps, 35 percent, confirm?»*) y avisa paros, bloqueos y rutinas. Se silencia con el botón de bocina.
- **Presets de demo:** tres botones para probar sin hablar (3.5 bar en sensor 0–10 bar · rutina 3–7 V cada 2 s en la salida 0–10 V · prueba de bloqueo con 9 V en la salida 0–5 V).

## Modo demo · ESP32 virtual

- **Firmware emulado:** el simulador responde a los mismos comandos que `plc_ble.py` y, además, emula la salida a **5 Hz** con la respuesta del filtro RC.
- **Gráfica y visor:** esa señal es la que se ve en la gráfica en vivo, y el visor 3D anima la etapa activa.
- **Seguridad igual que con hardware:** el latch, el validador y las confirmaciones funcionan igual que con la placa real.

## Gráfica en vivo

Dibuja los últimos 60 s de la salida activa:
- **señal**: azul, estimada o de la ESP32 virtual;
- **objetivo**: escalones en cobre punteado;
- **banda permitida de la salida**: verde;
- **momentos de PARO TOTAL**: marcas rojas.

Al pasar el cursor aparece una cruz con el valor de la señal, el objetivo, la diferencia, el % de la salida y el estado (LISTO, EJECUTANDO, PARO TOTAL) en ese instante.

La misma lógica de tooltip se usa en la gráfica del PLC (un carril por señal) y en la vista de la rutina; ver [PLC_MODBUS.md](PLC_MODBUS.md#lecturas-y-gráfica-en-vivo).

## Bitácora de auditoría

Registra cada comando, validación, bloqueo (con su código), confirmación, cancelación, cambio de estado, rutina, Reset y PARO TOTAL:
- cada entrada lleva la hora, el origen (voz, texto, demo, UI, sistema) y el motor (Gemini o local);
- se guarda en el navegador (últimos 300 eventos) y se exporta a CSV.
