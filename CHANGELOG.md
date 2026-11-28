# Historial de cambios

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
