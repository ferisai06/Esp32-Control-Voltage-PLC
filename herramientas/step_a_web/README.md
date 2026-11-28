# STEP → visor 3D

Scripts usados para generar `assets/pcb_plc.glb` y `assets/pcb_capas.png` a partir del
`.STEP` exportado por KiCad y del `.STEP` del módulo LM2596. Úsalos si cambias la PCB.

```bash
pip install cadquery-ocp pillow
python step_a_web.py PCB.step LM2596.step salida/

npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer
node armar_glb.mjs salida/ ../../assets/pcb_plc.glb
cp salida/pcb_capas.png ../../assets/
```

Qué hace cada paso:

| Paso | Resultado |
|---|---|
| `step_a_web.py` | Triangula el STEP conservando nombres (R1, J1, U2…) y colores, y rasteriza el cobre: `pcb_capas.png` con **R** = cobre inferior, **G** = cobre superior + pads, **B** = sustrato (agujeros en 0). |
| `armar_glb.mjs` | Renombra los materiales por función (`tb_body`, `res_body`, `lm_mask`…), coloca el LM2596 sobre sus pines IN±/OUT±, quita las capas de cobre (van como textura) y las huellas DC-AC1/DC-AC2 (las ocupa el transmisor 4-20 mA), y comprime con meshopt (~355 KB). |

El `index.html` sobrescribe esos materiales con la paleta real de la placa (FR4 `#B5A472`,
cobre `#C87544`, LM2596 `#1B5E91`, borneras `#1C1C1C`, resistencias `#2B7BBA`…). Si la
placa cambia de tamaño, actualiza `X0/X1/Y0/Y1` en `step_a_web.py` y `BX0/BX1/BY0/BY1`
en `index.html`; si mueves el LM2596, actualiza su traslación en `armar_glb.mjs`.
