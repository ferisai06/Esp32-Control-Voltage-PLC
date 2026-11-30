<div align="center">

# PLC Signal Lab · ESP32

**Generador de señales industriales controlado por Bluetooth LE para pruebas de PLC**

0–10 V · 0.5–4.5 V · 0–5 V · 4–20 mA

![ESP32](https://img.shields.io/badge/ESP32-NodeMCU--32S-1C1C1C?logo=espressif&logoColor=white)
![MicroPython](https://img.shields.io/badge/firmware-MicroPython-2B2728?logo=micropython&logoColor=white)
![Web Bluetooth](https://img.shields.io/badge/Web%20Bluetooth-Chrome%20%2F%20Edge-0097E6?logo=bluetooth&logoColor=white)
![Three.js](https://img.shields.io/badge/3D-Three.js%20r128-D47A46?logo=threedotjs&logoColor=white)
![KiCad](https://img.shields.io/badge/PCB-KiCad-314CB0?logo=kicad&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/deploy-GitHub%20Pages-222?logo=github)

<img src="docs/img/app_oscuro.jpg" alt="Interfaz de PLC Signal Lab en modo oscuro con el visor 3D de la PCB" width="900">

</div>

---

## Descripción

**PLC Signal Lab** es una herramienta de laboratorio para probar entradas analógicas de PLC sin necesidad de sensores reales. Una **PCB integrada** con una ESP32 genera señales de voltaje y de corriente estándar de la industria, y una **aplicación web** (una sola página, sin instalación) las controla desde el celular o la laptop por **Bluetooth LE**.

Con ella se puede:

- Fijar con precisión cualquier valor dentro del rango de cada salida y dejarlo estable el tiempo que dure la prueba.
- Simular fallas típicas de un transmisor de 0.5–4.5 V (cable roto, corto a Vcc) para comprobar las alarmas del PLC.
- Calibrar cada salida contra un multímetro y guardar la corrección en la propia ESP32.
- Llevar las salidas a un **estado seguro** con un botón de PARO o automáticamente si se pierde la conexión.
- Dar órdenes **por voz o texto, en español o inglés** (*«Simula 3.5 bar en un sensor de 0 a 10 bar»*, *«Set 12 milliamps»*), interpretadas por la IA que prefieras (**OpenRouter** con Claude, GPT, Qwen, DeepSeek…; **Ollama** en tu computadora, o **Gemini**) o por un intérprete local, siempre validadas y confirmadas por una persona.
- Programar **rutinas escalonadas** (subida, ida y vuelta, 5 puntos) y verlas en una **gráfica en vivo**.
- **Leer y escribir el PLC Delta DVP-20SX2 por Modbus** (reemplaza al VI de LabVIEW): registros D y bobinas M en vivo, comparados contra lo que manda el generador, desde la laptop (USB) o el celular (vía ESP32).
- Pedir a **Gemini** un **diagnóstico** con las lecturas en vivo del PLC y del generador, o enviarle una **foto del tablero** para que revise el cableado y recomiende bornes.

## Autor

**Fernando Isaí Hernández González**
Estudiante de 5.º semestre de **Ingeniería en Mecatrónica**
**Tecnológico de Monterrey, Campus San Luis Potosí**
GitHub: [ferisai06](https://github.com/ferisai06)

## Características

| | |
|---|---|
| **4 salidas analógicas** | AO1 0–10 V · AO2 0.5–4.5 V · AO3 0–5 V · lazo de corriente 4–20 mA |
| **Control BLE** | Web Bluetooth API con el servicio Nordic UART del firmware `plc_ble.py` (MicroPython) |
| **Canal 4–20 mA** | Deslizador, valor exacto en mA o en % (`12` o `50%`), atajos 4 / 8 / 12 / 16 / 20 mA |
| **Seguridad** | Botón PARO, estado seguro configurable al desconectarse (inmediato, 2, 5, 10 o 30 s) |
| **Calibración** | Asistente pedido vs. medido con ajuste lineal, verificación y exportación a CSV |
| **Simulación de fallas** | Cable roto (0 V) y corto a Vcc en la salida de 0.5–4.5 V |
| **Pantalla encendida** | Screen Wake Lock API para que Android no corte el Bluetooth en pruebas largas |
| **Modo demo** | ESP32 virtual en el navegador (firmware emulado a 5 Hz) para presentar todo sin la placa |
| **Comandante de seguridad** | Máquina de estados con latch `SAFE_STOP → IDLE ⇄ RUNNING`, salida activa elegible por voz, **PARO TOTAL** (todo a 0 V, también con <kbd>Espacio</kbd> / <kbd>Esc</kbd>) y **Reset** a mínimos |
| **Voz + IA** | Reconocimiento de voz y lectura (TTS) en `es-MX` / `en-US`; validador determinista con códigos `E_…` |
| **Varios motores de IA** | Local (sin red), OpenRouter (una key para Claude, GPT, Qwen, DeepSeek, Llama, Gemini…), Ollama (modelo en tu computadora) o Gemini; con prueba de conexión y respaldo automático |
| **Rutinas programables** | Inicio, final, salto, tiempo entre saltos, patrón y repetición, con vista previa, progreso, pausa y SAFE STOP |
| **Gráfica en vivo** | Señal, objetivo y banda de la salida de los últimos 60 s |
| **Bitácora de auditoría** | Cada comando, validación y cambio de estado, exportable a CSV |
| **Bilingüe ES / EN** | Toda la interfaz, la voz y las respuestas de la IA; se recuerda en el navegador |
| **Visor 3D** | Modelo real de la PCB (STEP de KiCad + LM2596 + ESP32), bloques numerados, vista explotada y valores en vivo |
| **PLC Delta por Modbus** | DVP-20SX2 en Modbus ASCII/RTU por Web Serial (laptop), vía ESP32 + RS-485 (celular) o PLC simulado; mapa de registros editable, gráfica y escritura validada |
| **Diagnóstico con telemetría** | Cada consulta a la IA lleva el estado del generador y las lecturas del PLC; responde, diagnostica y propone ajustes que siempre se confirman |
| **Gemini Vision** | Foto de la cámara trasera → hallazgos de cableado (polaridad, comunes, puente V+↔I+) y tabla de bornes recomendados |
| **Tema claro / oscuro** | Sigue al sistema y se recuerda en el navegador |

## Capturas

<p align="center"><img src="docs/img/comandante.jpg" alt="Comandante de seguridad con una rutina en curso, el LM324 resaltado en el visor 3D y un comando bloqueado por el validador" width="900"></p>

| Rutinas programables | Señal en vivo |
|---|---|
| <img src="docs/img/rutinas.jpg" alt="Tarjeta de rutinas programables con progreso" width="440"> | <img src="docs/img/senal_en_vivo.jpg" alt="Gráfica en vivo de la señal" width="440"> |

| Comandante por voz + IA | Interfaz en inglés |
|---|---|
| <img src="docs/img/voz_ia.jpg" alt="Tarjeta del comandante por voz con un comando bloqueado" width="440"> | <img src="docs/img/app_ingles.jpg" alt="Interfaz completa en inglés" width="440"> |

| Modo claro | Canal 4–20 mA |
|---|---|
| <img src="docs/img/app_claro.jpg" alt="Interfaz en modo claro" width="480"> | <img src="docs/img/canal_4_20mA.jpg" alt="Tarjeta de control del canal 4-20 mA" width="420"> |

| Vista superior de la PCB | Vista explotada · transmisor 4–20 mA |
|---|---|
| <img src="docs/img/vista_superior.jpg" alt="Vista superior del modelo 3D de la PCB" width="480"> | <img src="docs/img/vista_explotada.jpg" alt="Vista explotada con la ficha del transmisor 4-20 mA" width="420"> |

<p align="center"><img src="docs/img/detalle_componentes.jpg" alt="Detalle del modelo 3D: transmisor 4-20 mA, resistencias con bandas de color, LM324 en su zócalo y capacitores 104" width="900"></p>

## Arquitectura

```mermaid
flowchart LR
    subgraph Navegador["Celular / laptop (Chrome o Edge)"]
        APP["index.html<br/>Web Bluetooth · Wake Lock · Three.js"]
    end
    subgraph PCB["PCB integrada"]
        PWR["J5 +24 V → Buck LM2596"]
        ESP["ESP32 NodeMCU-32S<br/>plc_ble.py"]
        RC["Filtros RC"]
        AMP["LM324 + LM7810"]
        VI["Transmisor V→I"]
    end
    APP <-- "BLE · Nordic UART<br/>comandos de texto" --> ESP
    PWR --> ESP
    ESP -- "PWM 5 kHz<br/>GPIO25/26/27" --> RC --> AMP
    AMP -- "AO1 0–10 V · J1" --> PLC[(PLC)]
    AMP -- "AO2 0.5–4.5 V · J2" --> PLC
    AMP -- "AO3 0–5 V (interna)" --> VI -- "4–20 mA" --> PLC
    NTC[(Sensor NTC)] -. "J4 entrada" .-> ESP
```

La ESP32 genera tres señales PWM; cada una pasa por un filtro RC y un amplificador del LM324 para obtener un voltaje de CD estable. El transmisor V→I toma AO3 y lo convierte en un lazo de 4–20 mA, por eso **la corriente se controla moviendo AO3** con la calibración `I = m·V + c` que guarda la ESP32.

Más detalle en [docs/HARDWARE.md](docs/HARDWARE.md).

## Inicio rápido

1. Carga `plc_ble.py` en la ESP32 con MicroPython. Aparece en Bluetooth como **`ESP32-PLC`**.
2. Alimenta la placa con **24 V DC** en la bornera J5.
3. Abre la página publicada en GitHub Pages desde **Chrome en Android** o **Chrome / Edge** en la laptop:
   `https://ferisai06.github.io/Esp32-Control-Voltage-PLC/`
4. Toca **Conectar** y elige `ESP32-PLC` (o usa **Demo**).
5. Todo arranca en **PARO TOTAL** (salidas en 0 V): pulsa **Rearmar** y ya puedes usar control manual, voz y rutinas.
6. Mueve los deslizadores, usa los atajos, escribe el valor exacto o di un comando.

> Web Bluetooth necesita HTTPS (GitHub Pages lo da) y no funciona en iPhone ni en Firefox. Sin la placa, usa el botón **Demo**.

Guía completa, incluida la calibración: [docs/GUIA_DE_USO.md](docs/GUIA_DE_USO.md).

## Documentación

| Documento | Contenido |
|---|---|
| [docs/HARDWARE.md](docs/HARDWARE.md) | Bloques de la PCB, borneras, rangos, mapa de pines, estados seguros |
| [docs/PROTOCOLO_BLE.md](docs/PROTOCOLO_BLE.md) | UUIDs, comandos y respuestas entre la app y el firmware |
| [docs/GUIA_DE_USO.md](docs/GUIA_DE_USO.md) | Conexión, control de salidas, 4–20 mA, fallas, seguridad y calibración |
| [docs/COMANDANTE_IA.md](docs/COMANDANTE_IA.md) | Máquina de estados, salidas, PARO TOTAL y Reset, validador, voz, rutinas, gráfica y bitácora |
| [docs/PLC_MODBUS.md](docs/PLC_MODBUS.md) | PLC Delta por Modbus: transportes, direcciones, mapa de registros, escritura segura, telemetría y Gemini Vision |
| [firmware/README.md](firmware/README.md) | Pasarela Modbus en la ESP32 (`modbus_gw.py`): cableado RS-485 e integración |
| [docs/MOTORES_IA.md](docs/MOTORES_IA.md) | Cómo configurar OpenRouter, Ollama o Gemini, y qué hace el intérprete local |
| [docs/MODELO_3D.md](docs/MODELO_3D.md) | Cómo se genera el visor 3D a partir de los archivos STEP |
| [CHANGELOG.md](CHANGELOG.md) | Historial de versiones |

## Estructura del repositorio

```
Esp32-Control-Voltage-PLC/
├── index.html          # Aplicación web completa (HTML + CSS + JS + modelo 3D incrustado)
├── firmware/
│   ├── modbus_gw.py    # Pasarela BLE → Modbus RS-485 para la ESP32 (MicroPython)
│   └── README.md
├── tools/
│   ├── step2glb.py     # Tesela un .STEP y lo exporta a GLB (OpenCASCADE)
│   └── pack.py         # Empaqueta las mallas en el formato compacto del visor
├── docs/               # Documentación técnica y capturas
├── CHANGELOG.md
└── README.md
```

## Tecnologías

- **Hardware:** ESP32 (NodeMCU-32S), LM324 en porta-integrados, LM7810, buck LM2596, transmisor V→I, PCB fresada diseñada en KiCad.
- **Firmware:** MicroPython, BLE con servicio Nordic UART (NUS).
- **App web:** HTML, CSS y JavaScript sin dependencias de compilación; Web Bluetooth API, Web Serial API (Modbus ASCII/RTU), Screen Wake Lock API, Web Speech API (reconocimiento y síntesis), Three.js r128.
- **IA:** OpenRouter, Ollama o Gemini con salida JSON estructurada y telemetría en vivo (opcional, con la key del usuario guardada solo en el navegador), Gemini Vision para fotos e intérprete local determinista de respaldo.
- **PLC:** Delta DVP-20SX2 (ISPSoft) por Modbus ASCII 9600 7E1 o RTU.
- **Modelo 3D:** OpenCASCADE (`cadquery-ocp`) para teselar los STEP de KiCad, LM2596 y ESP32.

## Despliegue

El sitio se publica con **GitHub Pages** desde la rama `main` (raíz del repositorio). Cada cambio en `index.html` sobre `main` se publica en uno o dos minutos. Si el navegador muestra la versión anterior, recarga sin caché (Ctrl + Shift + R).

> El firmware `plc_ble.py` no está incluido todavía en este repositorio; `firmware/modbus_gw.py` es el módulo opcional de pasarela Modbus que se le agrega.
