# Historial de cambios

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
