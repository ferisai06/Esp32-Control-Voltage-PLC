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
    J -- "stop" --> X["SAFE_STOP inmediato"]
    J --> C["Conversión de unidades<br/>→ enteros mV / µA"]
    C --> VAL{"Validador contra<br/>el perfil activo"}
    VAL -- error --> B["BLOQUEADO + código E_…"]
    VAL -- ok --> H["Tarjeta de confirmación<br/>+ lectura por voz"]
    H -- "humano confirma<br/>(solo en ARMADO)" --> R["Revalidación → S1/S2/S3 por BLE"]
```

- La IA solo devuelve un JSON con `intent` (`set_output`, `run_routine`, `stop` o `unknown`). No calcula voltajes ni corrientes.
- El código convierte las unidades a enteros (mV o µA), valida contra el perfil declarado y muestra el resultado.
- Antes de ejecutar pide una confirmación humana en pantalla y vuelve a validar.
- La única excepción es **`stop`**, que ejecuta `SAFE_STOP` al instante.
- El firmware `plc_ble.py` **no cambia**: el comandante usa los mismos comandos `S`, `E` y `STOP` del [protocolo BLE](PROTOCOLO_BLE.md).

## Máquina de estados con latch

| Estado | ES / EN | Qué se permite |
|---|---|---|
| `SAFE_STOP` | PARO SEGURO / SAFE STOP | Nada se mueve. Se entra al arrancar la app y tras cualquier paro o error. Sale solo con **Rearmar** (requiere ESP32 conectada o demo). |
| `IDLE` | LISTO / IDLE | Control manual. Se puede cambiar el perfil de carga. Los comandos de voz se validan, pero no se ejecutan. |
| `ARMED` | ARMADO / ARMED | Perfil bloqueado. Los comandos validados se ejecutan al confirmarlos. |
| `RUNNING` | EJECUTANDO / RUNNING | Hay una rutina en curso. El canal de la rutina queda bloqueado para el control manual. |

Pasan a `SAFE_STOP` (y aplican `STOP` si hay enlace):

- el botón **PARO**, la tecla <kbd>Espacio</kbd> (fuera de campos de texto) o <kbd>Esc</kbd> (siempre);
- el comando de voz o texto «paro / alto / emergency stop»;
- la desconexión o pérdida del enlace BLE, una respuesta `ERR` de la ESP32 o un `SAFE` reportado por ella.

## Perfiles de carga

El perfil declara qué carga está conectada y define el canal que se comanda. Solo se cambia en `IDLE`.

| Perfil | Rango entero | Canal |
|---|---|---|
| 0–10 V | 0–10000 mV | AO1 (J1) |
| 0–5 V | 0–5000 mV | AO3 (J4) |
| 0.5–4.5 V | 500–4500 mV | AO2 (J2) |
| 4–20 mA | 4000–20000 µA, límite absoluto `HW_ABS = 20500 µA` | AO3 → transmisor V→I |

En el perfil 4–20 mA, la corriente se traduce a voltaje de AO3 con la calibración `I = m·V + c` guardada en la ESP32. Si ese voltaje cae fuera de 0–5 V, el validador bloquea con `E_HW_LIMIT`.

## Conversión de unidades

| Entrada | Conversión |
|---|---|
| `V`, `mV` | Directa (solo perfiles de voltaje) |
| `mA`, `µA` | Directa (solo perfil 4–20 mA) |
| `%` | Porcentaje del rango del perfil |
| `bar`, `psi`, `kPa`, `MPa`, `°C`, `°F` | Requiere el rango del sensor: `pct = (valor − mín) / (máx − mín)` y luego `mín_perfil + pct · span`. Convierte entre bar/psi/kPa/MPa y °C/°F. |

Ejemplo: *«Simula 3.5 bar en un sensor de 0 a 10 bar»* en el perfil 0–10 V → 35 % → **3500 mV**. En el perfil 4–20 mA → **9600 µA** → `S3=1750 mV`.

## Códigos del validador

| Código | Significado |
|---|---|
| `E_OUT_OF_RANGE` | Valor, inicio, final o algún paso fuera del perfil activo |
| `E_INVALID_STEP` | Salto ≤ 0 |
| `E_INVALID_DWELL` | Tiempo entre saltos fuera de 0.2–3600 s |
| `E_TOO_MANY_STEPS` | Más de 400 pasos |
| `E_UNIT_MISMATCH` | Unidad incompatible con el perfil (p. ej. mA en un perfil de voltaje) |
| `E_NO_SENSOR_RANGE` | Unidad de ingeniería sin rango del sensor |
| `E_PROFILE_MISMATCH` | El comando menciona un perfil distinto al declarado |
| `E_HW_LIMIT` | Excede el límite del hardware (`HW_ABS` o AO3 fuera de 0–5 V) |
| `E_NOT_ARMED` · `E_LATCHED` · `E_NO_LINK` | Estado o enlace que impiden ejecutar |
| `E_PARSE` · `E_MISSING` | No se encontró el valor o falta un dato de la rutina |

## Rutinas programables

| Parámetro | Ejemplo |
|---|---|
| Valor inicial / final | 3.0 V → 7.0 V (o 4.0 → 20.0 mA) |
| Salto | 0.5 V (o 2.0 mA) |
| Tiempo entre saltos | 2.0 s |
| Patrón | **Subida lineal**, **Ida y vuelta** (histéresis: sube y regresa escalón por escalón) o **5 puntos** (0-25-50-75-100 % del perfil) |
| Repetición | Ciclo único o bucle continuo |

- **Antes de ejecutar** muestra la cantidad de pasos, la duración y una minigráfica de los escalones. Cualquier error del validador bloquea el botón y muestra el código.
- **Durante la ejecución** muestra una barra de progreso (`Paso 3 de 9 · 4.00 V · siguiente salto en 1.4 s`) y deja pausar, reanudar o disparar SAFE STOP.
- **En el visor 3D** la etapa activa (LM324 o transmisor) se resalta en azul, con una etiqueta flotante del paso actual.
- **Por voz:** *«Haz una rutina de 3 a 7 volts con saltos de 0.5 volts cada 2 segundos»* o *«Run a step routine from 3 to 7 volts in 0.5 V steps every 2 seconds»* llenan el formulario y piden confirmación.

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
  "intent": "set_output | run_routine | stop | unknown",
  "value": 3.5, "unit": "bar",
  "sensor_min": 0, "sensor_max": 10, "sensor_unit": "bar",
  "profile_hint": "0-10V | 0-5V | 0.5-4.5V | 4-20mA",
  "routine": { "start": 3, "end": 7, "step": 0.5, "dwell_s": 2, "pattern": "ramp_up | up_down | five_point", "loop": false, "unit": "V" },
  "rationale": "Frase corta en el idioma de la interfaz"
}
```

## Voz

- **Reconocimiento:** `SpeechRecognition` con `es-MX` o `en-US` según el idioma de la interfaz (Chrome y Edge). Se activa con el botón de micrófono y envía el comando al terminar la frase.
- **Lectura (TTS):** `speechSynthesis` en el mismo idioma. Lee el valor calculado antes de confirmar (*«9.60 miliamperios, 35 por ciento, ¿confirmar?»* / *«9.60 milliamps, 35 percent, confirm?»*) y avisa paros, bloqueos y rutinas. Se silencia con el botón de bocina.
- **Presets de demo:** tres botones para probar sin hablar (3.5 bar en sensor 0–10 bar · rutina 3–7 V cada 2 s · prueba de bloqueo con 9 V en perfil 0–5 V).

## Modo demo · ESP32 virtual

- **Firmware emulado:** el simulador responde a los mismos comandos que `plc_ble.py` y, además, emula la salida a **5 Hz** con la respuesta del filtro RC.
- **Gráfica y visor:** esa señal es la que se ve en la gráfica en vivo, y el visor 3D anima la etapa activa.
- **Seguridad igual que con hardware:** el latch, el validador y las confirmaciones funcionan igual que con la placa real.

## Gráfica en vivo

Dibuja los últimos 60 s del canal del perfil activo:
- **señal**: azul, estimada o de la ESP32 virtual;
- **objetivo**: escalones en cobre punteado;
- **banda permitida del perfil**: verde;
- **momentos de SAFE_STOP**: marcas rojas.

## Bitácora de auditoría

Registra cada comando, validación, bloqueo (con su código), confirmación, cancelación, cambio de estado, rutina y SAFE_STOP:
- cada entrada lleva la hora, el origen (voz, texto, demo, UI, sistema) y el motor (Gemini o local);
- se guarda en el navegador (últimos 300 eventos) y se exporta a CSV.
