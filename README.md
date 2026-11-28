# Esp32-Control-Voltage-PLC

Control BLE de señales industriales **0-10 V, 0.5-4.5 V, 0-5 V y 4-20 mA** con ESP32, para pruebas con PLC.

`index.html` es una sola página lista para GitHub Pages (Web Bluetooth necesita HTTPS: Chrome en Android, Chrome / Edge en la laptop).

## PCB integrada

| Bloque | Componentes |
|---|---|
| 1 · Alimentación | Bornera J5 (+24 V / GND) → módulo buck DC-DC LM2596 |
| 2 · ESP32 BLE | ESP32 NodeMCU-32S (38 pines, USB-C) en zócalos, con `plc_ble.py`, servicio Nordic UART `ESP32-PLC` |
| 3 · Etapa analógica | LM324 (DIP-14), regulador LM7810 (TO-220), resistencias de precisión → J1 0-10 V · J2 0.5-4.5 V · J4 0-5 V |
| 4 · Transmisor 4-20 mA | Convertidor V→I alimentado por AO3 (0-5 V), trimpots ZERO / SPAN; VCC/GND con pines soldados y clema de 1 polo para la señal |

## La app

- Conexión por **Web Bluetooth** con el firmware MicroPython `plc_ble.py` (mismo protocolo: `S1..S3`, `E`, `R`, `C`, `X`, `K`, `M`, `D`, `GET`, `STOP`, `BYE`).
- **Canal 4-20 mA**: deslizador, valor exacto en mA o en % (`12` o `50%`), atajos 4 / 8 / 12 / 16 / 20 mA. La corriente se fija moviendo AO3 con la calibración `I = m·V + c` que ya guarda la ESP32, así que **no hace falta cambiar el firmware**.
- **Modo claro / oscuro** (botón sol/luna; por defecto sigue al sistema y se recuerda en el navegador).
- **Screen Wake Lock** para que Android no corte el Bluetooth en pruebas largas.
- **Visor 3D** con la geometría real del `.STEP` de KiCad (placa, cobre con los grabados DAIKIN / HIAPA / flama, pads, borneras, resistencias, LM324, LM7810) y de los `.STEP` del LM2596 y de la ESP32 NodeMCU-32S, con colores de la placa física. Bloques numerados con su ficha, vista explotada y valores en vivo sobre cada bornera.

## Regenerar el modelo 3D

Si cambias la PCB, exporta de nuevo el `.STEP` desde KiCad y:

```bash
pip install cadquery-ocp numpy
python tools/step2glb.py placa.step placa.glb
python tools/step2glb.py LM2596.step lm2596.glb
python tools/step2glb.py NodeMCU-32S.stp esp32.glb 0.1 0.6
python tools/pack.py placa.glb pcb3d.bin pcb3d.json LM2596=lm2596.glb ESP32=esp32.glb
```

Luego reemplaza `PCB3D_B64` (el `.bin` en base64) y `PCB3D_MAN` (el `.json`) en `index.html`.
