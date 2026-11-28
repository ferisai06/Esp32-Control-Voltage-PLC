# Modelo 3D del visor

[← Volver al README](../README.md)

El visor usa la **geometría real** de los archivos STEP, no un dibujo aproximado. Las mallas van incrustadas en `index.html`, así la página sigue siendo un solo archivo.

<img src="img/vista_explotada.jpg" alt="Vista explotada del modelo 3D" width="760">

## Fuentes

| Archivo STEP | Origen | Qué aporta |
|---|---|---|
| PCB principal | KiCad (exportación 3D) | Sustrato, cobre de ambas caras (con los grabados), pads, vías, borneras, resistencias, capacitores, LM324, LM7810, pines del LM2596 |
| LM2596 | Modelo del fabricante del módulo | Módulo buck completo |
| NodeMCU-32S USB-C 38 pines | Modelo de la tarjeta | ESP32 completa |

Se modelan en el código, sobre las coordenadas reales de sus pads:

- el transmisor 4–20 mA (componentes SMD, trimpots W104, serigrafía y pistas según la placa armada) y su clema de 1 polo,
- el porta-integrados DIP-14 del LM324 (el archivo `.f3d` de Fusion 360 guarda la geometría en formato propietario ShapeManager, que OpenCASCADE no lee; con una exportación STEP se puede usar el modelo exacto),
- el capacitor grande C2, las bandas de color de las resistencias y la marca «104» de los capacitores de lenteja,
- los zócalos de la ESP32, los separadores y los cables.

## Mapeo de materiales

KiCad exporta la placa en verde por defecto; el visor reemplaza los colores para que se vea como la placa física.

| Malla / cuerpo del STEP | Material en el visor |
|---|---|
| `PCB_ESP_ISAI_PCB` | FR4 fresado `#B5A472`, semimate y algo translúcido |
| `PCB_ESP_ISAI_copper`, `_via` | Cobre `#C87544` (metalness 0.85, roughness 0.3) |
| `PCB_ESP_ISAI_pad` | Cobre ligeramente más claro |
| `TerminalBlock_Phoenix_*` | Cuerpo negro mate `#1C1C1C` |
| `R_Axial_DIN0207_*` | Película metálica azul `#2B7BBA` con bandas de color por valor (lectura arriba → abajo / izquierda → derecha); R13 beige (carbón) |
| `C_Disc_*` | Lenteja naranja `#D4552B` con «104» en ambas caras |
| `C_Rect_*` (C2) | Se reemplaza por un cuerpo moldeado café rojizo `#74271A` sobre patas largas |
| `DIP-14`, `TO-220` | Negro mate con patas metálicas |
| LM2596 | PCB azul `#1B5E91`, trimpot `#1D6FA5` |
| ESP32 | PCB negra mate `#1C1C1C`, blindaje metálico |
| Transmisor 4–20 mA (código) | PCB verde `#1E824C`, trimpots `#1D6FA5` |
| Porta-integrados (código) | Negro mate con contactos dorados |

## Coordenadas

- Las mallas conservan las coordenadas de KiCad en milímetros (`x`, altura, `z = −y` de KiCad).
- En la escena, 1 unidad = 10 mm y la placa se gira para coincidir con la orientación de la foto: borneras a la izquierda, transmisor arriba a la izquierda, LM2596 a la derecha y ESP32 abajo a la derecha.

## Formato compacto

`tools/pack.py` guarda cada primitiva con:

- posiciones en `int16` (unidad 0.01 mm, con desfase por primitiva),
- índices `uint16` o `uint32`,
- sin normales (el navegador las calcula con `computeVertexNormals`).

El resultado (≈ 1.7 MB) se incrusta en base64 en la constante `PCB3D_B64` y su índice en `PCB3D_MAN`.

## Regenerar el modelo

Cuando cambie la PCB, exporta de nuevo el STEP desde KiCad (**Archivo → Exportar → STEP**) y ejecuta:

```bash
pip install cadquery-ocp numpy
python tools/step2glb.py placa.step placa.glb
python tools/step2glb.py LM2596.step lm2596.glb
python tools/step2glb.py NodeMCU-32S-USBC-38pin-Narrow.stp esp32.glb 0.1 0.6
python tools/pack.py placa.glb pcb3d.bin pcb3d.json LM2596=lm2596.glb ESP32=esp32.glb
```

Después reemplaza en `index.html`:

- `PCB3D_B64` por el contenido de `pcb3d.bin` en base64,
- `PCB3D_MAN` por el contenido de `pcb3d.json`.

`step2glb.py` acepta la tolerancia de teselado (mm) y el ángulo (rad) como tercer y cuarto argumento; valores más chicos dan más detalle y un archivo más grande.

Si se mueven componentes en KiCad, revisa en el código del visor las posiciones que dependen de los pads: transmisor 4–20 mA, zócalos y ESP32, LM2596, borneras y rutas del flujo de señal.
