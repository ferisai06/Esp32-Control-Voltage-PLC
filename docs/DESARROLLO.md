# Desarrollo · código fuente, compilación y pruebas

[← Volver al README](../README.md)

La app publicada es un solo archivo, `index.html` (≈ 2.6 MB, con el modelo 3D incrustado), para que funcione desde GitHub Pages o abierto localmente sin instalar nada. Ese archivo **se genera** a partir de los fuentes en `src/` con los scripts de `tools/build/`. Para cambiar la app, edita `src/` y vuelve a compilar; no edites `index.html` a mano.

## Estructura

```
src/
├── base.html          Página base: interfaz de control, BLE, calibración, simulador de la ESP32
├── viewer.js          Visor 3D (Three.js r128): materiales, bloques, vista explotada, LEDs, bandas de resistencias
├── modcard.js         Tarjeta del canal 4–20 mA
├── lab.js             Comandante de seguridad, voz, motores de IA, rutinas, gráfica en vivo, bitácora
├── plc.js             PLC Delta por Modbus: tramas, Web Serial, pasarela ESP32, PLC simulado, mapa, escritura segura
├── calib.js           Calibración por voz (puntos dictados) y automática con el PLC (C<n>=a,b / K=m,c)
├── charts.js          Gráficas interactivas: tooltip común, carriles del PLC, vista de la rutina, cruz de la señal en vivo
├── share.js           Sesión compartida: anfitrión e invitados por WebRTC (PeerJS bajo demanda), QR, estado en vivo
├── lab.css            Estilos de las tarjetas nuevas (tema claro y oscuro)
├── lab_html.html      HTML de las tarjetas: comandante, voz + IA, rutinas, señal en vivo, PLC
├── i18n_core.js       Motor de traducción ES/EN
├── i18n_dict.py       Diccionario de textos fijos ES → EN
└── assets/
    ├── pcb3d.bin      Mallas del modelo 3D (empaquetadas con tools/pack.py)
    └── pcb3d.json     Manifiesto de piezas y materiales
tools/
├── build/
│   ├── build.sh       Compila todo en index.html
│   ├── build.py       Incrusta visor 3D, tarjeta 4–20 mA y modelo en la página base
│   ├── theme.py       Tema claro / oscuro y crédito del autor
│   └── lab.py         Inserta laboratorio, PLC, gráficas, traducciones y los ganchos con la página base
├── step2glb.py        Tesela un STEP y lo exporta a GLB (OpenCASCADE)
├── pack.py            Empaqueta las mallas en el formato compacto del visor
└── docs_capturas.js   Regenera las capturas de docs/img
tests/                 Pruebas automáticas (ver PRUEBAS.md)
firmware/              Pasarela Modbus para la ESP32 (MicroPython)
```

## Compilar

```bash
tools/build/build.sh
```

Genera `index.html` en la raíz (o en la ruta que se pase como argumento) con tres pasos:

1. `build.py`: toma `src/base.html`, inserta el visor 3D con el modelo en base64 y la tarjeta del 4–20 mA.
2. `theme.py`: agrega el tema claro y el crédito del autor.
3. `lab.py`: agrega `lab.css`, `lab_html.html`, `lab.js` + `plc.js` + `calib.js` + `charts.js` + `share.js`, el motor de traducción con su diccionario y los "ganchos" con el código base (compuerta del latch, respuestas `MBV/MBK/MBE` de la ESP32, AO3 interna, etc.).

Cada paso busca textos exactos de la página base y se detiene con un error si no los encuentra, para que un cambio en `src/base.html` no rompa la app en silencio. La compilación es determinista: con los mismos fuentes produce exactamente el mismo `index.html`.

## Módulos principales

**`plc.js`**

| Parte | Funciones |
|---|---|
| Direcciones | `plcAddr` (D0–D4095 → 0x1000, D4096+ → 0x9000, M0–M1535 → 0x0800, M1536+ → 0xB000, X/Y en octal), `plcFromAddr`, `plcRes` |
| Tramas | `mbPdu`, `mbFrame` (ASCII con LRC / RTU con CRC-16), `mbParse`, `mbDecode` |
| Web Serial | `serialPick` (selector, Bluetooth, aviso ESP32), `serialOpenPort` (límite de 6 s), `serialReadLoop` (cede el hilo y detecta puerto perdido), `serialClose` (cierre ordenado), `serialXfer` (petición y respuesta con tiempo límite) |
| Vía ESP32 | `gwXfer` (`MBR`/`MBW` por BLE), `plcOnLine` (`MBV`/`MBK`/`MBE`/`ERR`) |
| PLC simulado | `VPLC`, `vplcTick` (replica el programa de ISPSoft), `simModbus` |
| Sondeo | `plcPoll`, `plcSchedule` (encadenado con espera creciente), `plcConnect`, `plcDisconnect`, `plcScan` (detectar parámetros) |
| Escritura | `validatePlc` (latch, conexión, mapa, rango, 16 bits), `plcWrite` |
| IA | `plcTelemetry` (JSON para el prompt), `localDiagnose` |

**`lab.js`**

- **Seguridad:** perfiles de salida y estados (`SAFE_STOP → IDLE ⇄ RUNNING`).
- **Intérprete y validador:** `localParse` y `validate` (enteros en mV/µA).
- **IA:** motores (`askGemini`, `askOpenRouter`, `askOllama`) y Gemini Vision (`inspectPhoto`).
- **Operación:** tarjeta de confirmación, rutinas, gráfica en vivo y bitácora.

**`calib.js`**

- **`calValidate`:** convierte los puntos dictados o medidos a la tensión que realmente mandó el firmware, ajusta la recta por mínimos cuadrados (1 punto: solo desfase) y la valida contra los límites del firmware.
- **`autoCalValidate` y `runAutoCal`:** recorren 5 puntos con `R<n>` (o `S3` para el lazo), esperan, promedian 3 lecturas del PLC, restauran la salida y proponen la corrección.
- **`applyCal`:** envía `C<n>` o `K` solo después de la confirmación.

**`share.js`**

- **Anfitrión:** `shareStart`, `shareAccept` (máximo 5 invitados), `shareBroadcast` (estado cada 500 ms), `shareHostMsg` (comandos, fotos, confirmaciones, escrituras, PARO).
- **Invitado:** `shareJoin`, `shareGuestMsg`, `shareGuestCmd`. Los ganchos en `submitCommand`, `labSafeStop`, `labReset` y `plcWrite` desvían las acciones del invitado a la laptop.
- **Controles del invitado:** con `S.mode = 'remote'` (`shareRemote`), `send()` llama a `shareTx`, que manda la línea a la laptop; ahí `shareHostTx` la valida (patrón `S/R/E`, `canSend`, rango, canal de rutina) y la envía. `shareRelay` reenvía las respuestas de la ESP32 (`SHARE_RELAY`) y `shareRx` las aplica en el invitado; al unirse llega `shareGenLines()` como `sync`. `rearm`, `setProfile`, `startRoutine` y `pauseRoutine` tienen rama de invitado; `shareRoutineCheck` valida el plan en la laptop. Ganchos en `lab.py`: `canSend` acepta `remote`, `send()` desvía a `shareTx` y `handleLine` llama a `shareRelay`.

**`charts.js`**

- **Paleta categórica** validada (daltonismo y contraste) para cada tema.
- **Tooltip único**, que usan las gráficas y cualquier elemento con `data-tip`.
- **Gráficas:** `drawPlc` (carriles), `drawMini` (rutina) y `liveHover` (señal en vivo).

## Datos guardados en el navegador

Todo se guarda en `localStorage` con el prefijo `plcsl:`. No hay servidor ni base de datos.

| Clave | Contenido |
|---|---|
| `ai` | Motor de IA elegido y sus keys (solo en este navegador) |
| `plc_cfg` | Transporte, modo, baudios, formato, estación, intervalo |
| `plc_map`, `plc_map_v` | Mapa de registros y su versión (4). 2 → 4: se adopta el programa nuevo conservando las escalas de D7003–D7005. 3 → 4: se agrega el NTC y D7004/D7005 pasan de RAW 0–10 a 0–10000 (mV) |
| `plc_view` | Ventana de la gráfica del PLC |
| `audit` | Bitácora (últimos 300 eventos) |
| `lang`, `theme`, `tts`, `wake`, `prof` | Idioma, tema, lectura por voz, pantalla encendida, salida activa |
| `rows`, `mod` | Mediciones de calibración y datos del canal 4–20 mA |

## Flujo de trabajo

1. Edita los archivos de `src/` (o de `tools/build/` si cambias cómo se arma la página).
2. Compila con `tools/build/build.sh`.
3. Corre las pruebas con `tests/run_all.sh` ([PRUEBAS.md](PRUEBAS.md)).
4. Si cambió algo visible, regenera las capturas con `node tools/docs_capturas.js` (con el servidor en el puerto 8765).
5. Actualiza `CHANGELOG.md` y la documentación que corresponda.
6. Haz commit en español, sin líneas de coautoría (reglas en `CLAUDE.md`), y sube a `main`. GitHub Pages publica en uno o dos minutos.

## Agregar un registro del PLC

Desde la app: **Mapa de registros → + Registro**, llenar área, número, escala y vínculo, y exportar el JSON para guardarlo. Para cambiar el mapa **por defecto**, edita `PLC_DEF_MAP` en `src/plc.js` y sube `PLC_MAP_VER` si quieres que reemplace los mapas guardados en los navegadores.
