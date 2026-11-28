# Esp32-Control-Voltage-PLC

Control BLE de señales industriales para pruebas con PLC desde el celular o la laptop:
**0-10 V**, **0.5-4.5 V**, **0-5 V** y **4-20 mA**, todo en una sola PCB fresada con ESP32.

Abre la app desde GitHub Pages (HTTPS) en Chrome / Edge; corre `plc_ble.py` (MicroPython)
en la ESP32, que aparece como `ESP32-PLC`. El botón **Demo** simula la placa sin hardware.

## Hardware (PCB integrada)

| Bloque | Componentes | Detalle |
|---|---|---|
| Alimentación | J5 (+24 V / GND), módulo **LM2596**, U3 **LM7810** | 24 V → 5 V para la ESP32 · 10 V regulados para la etapa analógica |
| Control | **ESP32 DevKitC** (38 pines) | BLE (servicio NUS) · PWM 5 kHz en GPIO25/26/27 · GPIO34 lee la NTC de J4 |
| Etapa analógica | U2 **LM324** (DIP-14), R1–R9, R12 | pin 1 → **J1 0-10 V** · pin 7 → **J2 0.5-4.5 V** · pin 14 → **AO3 0-5 V** |
| Transmisor | Módulo V→I en DC-AC1 / DC-AC2 | AO3 (0-5 V) entra a VIN por R7 → lazo **4-20 mA** (ZERO / SPAN) |

## App

- **4-20 mA**: slider, valor exacto en mA, atajos 4 · 8 · 12 · 16 · 20 mA y entrada en
  porcentaje 0-100 %. La app convierte la corriente al voltaje de AO3 con la calibración
  del transmisor (`I = m·V + c`, comando `K=` del firmware), así que no hace falta cambiar
  `plc_ble.py`.
- Salidas de voltaje, paro, estado seguro al desconectar, Screen Wake Lock y calibración
  pedido-vs-medido con exportación a CSV, como antes.
- **Visor 3D** con el modelo real del `.STEP` (`assets/pcb_plc.glb`) y el cobre de la placa
  (`assets/pcb_capas.png`): hotspots de los 4 bloques, vista explotada, vistas Foto /
  Isométrica / Superior, flujo de señal animado y lecturas en vivo sobre cada bornera.

Para regenerar los assets 3D desde un STEP nuevo, ver [`herramientas/step_a_web`](herramientas/step_a_web/).
