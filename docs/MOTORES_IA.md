# Motores de IA: local, OpenRouter, Ollama y Gemini

[← Volver al README](../README.md) · [Comandante de seguridad, voz + IA](COMANDANTE_IA.md)

El comandante por voz puede usar distintos "motores" para **entender** lo que dice el usuario. El motor solo interpreta y devuelve una propuesta en JSON. La conversión de unidades, el validador, la confirmación y el envío a la ESP32 son siempre el mismo código, así que cambiar de motor **no cambia la seguridad**.

Se elige con el botón de **llave** de la barra superior (o tocando el nombre del motor en la tarjeta *Comandante por voz + IA*).

| Motor | Dónde corre | Internet | Costo | Instalación | Entiende |
|---|---|---|---|---|---|
| **Local** | Dentro de la página | No | Gratis | Ninguna | Frases con número y unidad, rangos de sensor, rutinas y paros |
| **OpenRouter** | Servidores de OpenRouter | Sí | Por uso (hay modelos gratis) | Crear una key | Lenguaje natural con Claude, GPT, Qwen, DeepSeek, Llama, Gemini, Mistral… |
| **Ollama** | Tu computadora | No | Gratis | Instalar Ollama y un modelo | Lenguaje natural con Qwen, Llama, DeepSeek… (según el modelo) |
| **Gemini** | Google | Sí | Por uso (con capa gratuita) | Crear una key | Lenguaje natural |

```
Comando ─▶ motor elegido ──JSON──▶ validador ─▶ confirmación ─▶ ESP32
              │ falla (sin red, key mala, Ollama apagado)
              └──▶ intérprete local (siempre disponible)
```

Si el motor elegido no responde, la app usa el **intérprete local** automáticamente, lo avisa con un mensaje y lo anota en la bitácora. La demo nunca se queda sin funcionar.

## Qué gana la app con una IA

| Frase | Local | Con IA |
|---|---|---|
| «Pon 12 miliamperios» | ✅ | ✅ |
| «Simula 3.5 bar en un sensor de 0 a 10 bar» | ✅ | ✅ |
| «Tres punto cinco bares en un transmisor de cero a diez» | ❌ | ✅ |
| «Simula que el tanque está a la mitad» | ❌ | ✅ (50 %) |
| «Sube de cuatro a veinte miliamperios y regrésate, de cuatro en cuatro, cada tres segundos» | ❌ | ✅ |

## OpenRouter

Una sola cuenta y una sola key para usar modelos de muchas empresas.

1. Crea una cuenta en [openrouter.ai](https://openrouter.ai) y agrega crédito si vas a usar modelos de pago. Los modelos con `:free` al final son gratuitos, con límite de uso.
2. En [openrouter.ai/keys](https://openrouter.ai/keys) crea una key (empieza con `sk-or-`). **Ponle un límite de gasto**, porque la key queda guardada en el navegador.
3. En la app, abre **Motor de IA → OpenRouter** y pega la key.
4. Elige el modelo: toca una familia (Claude, GPT, Qwen, DeepSeek, Gemini, Llama, Mistral) y escoge en la lista, que se descarga en vivo de OpenRouter y marca los gratuitos. `openrouter/auto` deja que OpenRouter elija.
5. Pulsa **Probar conexión**. Debe decir *«Responde en … ms · entendió: set_output 12 mA»*. Luego pulsa **Guardar**.

Notas:
- **Formato de respuesta:** la app pide JSON con esquema estricto. Si el modelo no lo soporta, repite la petición pidiendo el JSON por instrucciones.
- **Si la prueba responde algo distinto de 12 mA**, ese modelo no es confiable para esta tarea: prueba otro.
- **Privacidad:** el texto de cada comando se envía a OpenRouter y al proveedor del modelo.

## Ollama

La IA corre en tu propia computadora: gratis, privada y sin internet. Ideal para presentar en un lugar con mala red. **No funciona desde el celular** (el modelo vive en la computadora).

1. Instala Ollama desde [ollama.com/download](https://ollama.com/download) (Windows, macOS o Linux).
2. Descarga un modelo desde una terminal:
   ```bash
   ollama pull qwen2.5:3b
   ```
   `qwen2.5:3b` ocupa unos 2 GB y funciona en la mayoría de las laptops. Con más memoria, `qwen2.5:7b` entiende mejor. También sirven `llama3.2:3b` u otros modelos que sigan instrucciones.
3. Permite que la página use Ollama, configurando `OLLAMA_ORIGINS` con la dirección de la app (en GitHub Pages: `https://ferisai06.github.io`), y **reinicia Ollama**:
   - **Windows:** abre *Editar las variables de entorno de tu cuenta*, crea `OLLAMA_ORIGINS` con el valor `https://ferisai06.github.io`, cierra Ollama desde el ícono de la barra de tareas y ábrelo de nuevo.
   - **macOS:**
     ```bash
     launchctl setenv OLLAMA_ORIGINS "https://ferisai06.github.io"
     ```
     Después cierra y vuelve a abrir la app de Ollama.
   - **Linux (systemd):**
     ```bash
     sudo systemctl edit ollama.service
     ```
     Agrega en `[Service]` la línea `Environment="OLLAMA_ORIGINS=https://ferisai06.github.io"` y luego ejecuta:
     ```bash
     sudo systemctl daemon-reload
     ```
     ```bash
     sudo systemctl restart ollama
     ```
4. En la app, abre **Motor de IA → Ollama**. La dirección por defecto es `http://localhost:11434`, y la lista de modelos muestra los que tienes instalados.
5. Pulsa **Probar conexión**. Si Chrome pregunta si la página puede acceder a dispositivos de tu red local, **permítelo**. La primera respuesta tarda más porque Ollama carga el modelo en memoria. Luego pulsa **Guardar**.

Si la prueba dice *«sin conexión con el servicio»*:
- revisa que Ollama esté abierto, que el modelo esté descargado (`ollama list`) y que reiniciaste Ollama después de configurar `OLLAMA_ORIGINS`;
- el diálogo muestra la línea exacta de `OLLAMA_ORIGINS` para la dirección desde la que abriste la app.

## Gemini

1. Crea una key en [Google AI Studio](https://aistudio.google.com/app/apikey) con **Crear clave de API**: ponle un nombre y elige o crea un proyecto.
2. Abre **Motor de IA → Gemini**, pega la key, pulsa **Probar conexión** y luego **Guardar**.

Con el campo **Modelo** vacío, la app elige sola el **Flash estable más reciente** que ofrezca tu key: consulta la lista de modelos de Google y descarta las variantes *lite*, *preview* o experimentales. Si Google retira ese modelo (error 404), la app usa el que Google sugiere o vuelve a detectar el más nuevo, y lo guarda. También puedes escribir o elegir un modelo a mano; en ese caso la app no lo cambia sola.

La capa gratuita de Google AI Studio basta para la app: en la lista de claves debe decir **Nivel gratuito**. No configures la facturación si no quieres pagos.

### Errores frecuentes de Gemini

| Mensaje | Qué significa | Qué hace la app / qué hacer |
|---|---|---|
| `HTTP 503 · high demand` | Los servidores de ese modelo están saturados; en la capa gratuita se atiende al final | Reintenta y, en automático, pasa al siguiente Flash de tu key (p. ej. *lite*). Si todo está saturado, espera unos minutos. |
| `tiempo de espera agotado` | Google tardó demasiado en responder (normalmente por saturación) | Igual que el 503. La app pide respuestas "sin pensar" para que sean rápidas. |
| `HTTP 429` | Llegaste al límite gratuito por minuto o por día | Espera un poco; mientras tanto se usa el intérprete local. |
| `HTTP 404 · no longer available` | Google retiró ese modelo | En automático cambia solo al modelo sugerido. Si lo elegiste a mano, borra el campo **Modelo**. |
| `HTTP 400` / `HTTP 403` | Key inválida, de otro proyecto o sin permiso | Revisa la key en AI Studio o crea una nueva. |

En el uso normal, cualquiera de estos errores hace que la app use el intérprete local para ese comando, así que la demo sigue funcionando.

## Qué recibe cada motor

| Dato | Local | OpenRouter | Ollama | Gemini |
|---|---|---|---|---|
| Texto del comando | ✓ | ✓ | ✓ | ✓ |
| Telemetría en vivo (generador + lecturas del PLC, en JSON) | — (usa los mismos datos para su diagnóstico) | ✓ | ✓ | ✓ |
| Foto del tablero (Gemini Vision) | — | — | — | ✓ |

La telemetría permite pedir diagnósticos («¿qué está leyendo el PLC?») y que el motor proponga ajustes al generador o escrituras al PLC (`plc_write`). Esas propuestas pasan por el mismo validador y la misma confirmación que un comando normal. Detalle en [PLC_MODBUS.md](PLC_MODBUS.md#voz-e-ia-con-telemetría).

## Seguridad y privacidad

- **Las keys se guardan solo en el navegador** donde se escriben (localStorage), nunca en el repositorio. Quien comparta la computadora o el navegador podría verlas: usa keys con límite de gasto.
- **Para publicar la app con una key propia integrada**, lo correcto es un pequeño intermediario (por ejemplo, un Cloudflare Worker) que guarde la key en el servidor. Para uso personal o en clase, cada quien pone su key.
- **Ninguna respuesta de un motor se ejecuta sin pasar por el validador y la confirmación humana**, excepto `stop` (PARO TOTAL) y `reset` (salidas al mínimo), que solo llevan a un estado más seguro.
- La foto de Gemini Vision solo se envía al tocar enviar y no se guarda.
