<div align="center">

# PLC Signal Lab · ESP32

**Generador de señales industriales por Bluetooth LE y banco de pruebas de PLC por Modbus**

0–10 V · 0.5–4.5 V · 0–5 V · 4–20 mA · PLC Delta DVP-20SX2

![ESP32](https://img.shields.io/badge/ESP32-NodeMCU--32S-1C1C1C?logo=espressif&logoColor=white)
![MicroPython](https://img.shields.io/badge/firmware-MicroPython-2B2728?logo=micropython&logoColor=white)
![Web Bluetooth](https://img.shields.io/badge/Web%20Bluetooth-Chrome%20%2F%20Edge-0097E6?logo=bluetooth&logoColor=white)
![Web Serial](https://img.shields.io/badge/Web%20Serial-Modbus%20ASCII%20%2F%20RTU-0097E6)
![Delta PLC](https://img.shields.io/badge/PLC-Delta%20DVP--20SX2-D47A46)
![Three.js](https://img.shields.io/badge/3D-Three.js%20r128-D47A46?logo=threedotjs&logoColor=white)
![Pruebas](https://img.shields.io/badge/pruebas-146%2F146-3FB950)
![GitHub Pages](https://img.shields.io/badge/deploy-GitHub%20Pages-222?logo=github)

<img src="docs/img/app_oscuro.jpg" alt="Interfaz de PLC Signal Lab en modo oscuro: visor 3D de la PCB con valores en vivo, Comandante de seguridad en LISTO y Comandante por voz + IA" width="900">

**[Abrir la app](https://ferisai06.github.io/Esp32-Control-Voltage-PLC/)** · versión 3.7

</div>

---

## Descripción

**PLC Signal Lab** es una herramienta de laboratorio para probar las entradas analógicas de un PLC sin sensores reales. Tiene dos partes:

- **El generador:** una **PCB integrada** con una ESP32 genera las señales de voltaje y de corriente estándar de la industria, y la app las controla por **Bluetooth LE**.
- **El banco de pruebas:** la misma app lee y escribe el **PLC Delta DVP-20SX2 por Modbus**, así que reemplaza al VI de LabVIEW y cierra el lazo de prueba. Compara en vivo lo que se manda con lo que mide el PLC.

La aplicación web es una sola página, sin instalación, que funciona desde el celular o la laptop. Con ella se puede:

- Fijar con precisión cualquier valor dentro del rango de cada salida y dejarlo estable el tiempo que dure la prueba.
- **Leer y escribir el PLC** (registros D y bobinas M) por USB desde la laptop o a través de la ESP32 desde el celular, con gráficas interactivas por señal.
- Dar órdenes **por voz o texto, en español o inglés** (*«Simula 3.5 bar en un sensor de 0 a 10 bar»*, *«Activa M2»*, *«Hazme un diagnóstico»*). Las interpreta la IA que prefieras o un intérprete local, siempre validadas y confirmadas por una persona.
- Pedir a **Gemini** un **diagnóstico** con las lecturas en vivo, o enviarle una **foto del tablero** para que revise el cableado y recomiende bornes.
- **Calibrar las salidas** dictando lo que marca el multímetro, o **automáticamente con el PLC**: la app compara lo que manda con lo que mide el PLC y propone la corrección.
- **Compartir la sesión** de la laptop con hasta 5 celulares: usan su cámara y su voz con el PLC y la ESP32 que están en la laptop.
- Programar **rutinas escalonadas** (subida, ida y vuelta, 5 puntos) con vista previa interactiva.
- Simular fallas de un transmisor de 0.5–4.5 V, calibrar cada salida contra un multímetro y llevar todo a **PARO TOTAL** con un botón.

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
| **PLC Delta por Modbus** | DVP-20SX2 en Modbus ASCII o RTU por **Web Serial** (laptop), **vía ESP32** + RS-485 (celular) o **PLC simulado**. Mapa de registros editable con el programa de ISPSoft por defecto (D7003–D7005, M0 Aux, X0 Paro y X1 Arranque de solo lectura, M2 Paro_MODBUS) |
| **Conexión serie robusta** | Errores claros (puerto ocupado por ISPSoft, Bluetooth, sin respuesta), cierre ordenado, liberación al cerrar la pestaña o retirar el cable, sin congelar la página |
| **Detectar parámetros** | Prueba velocidades, ASCII/RTU, formatos y estación, y se conecta con la combinación que responde |
| **Gráficas interactivas** | Un carril por señal con su eje y unidad, referencia del generador, bobinas ON/OFF, cruz con tooltip de todos los valores, ventanas de 30 s a 5 min, pausa y CSV |
| **Escritura segura al PLC** | Validador determinista (latch, conexión, mapa, rango, 16 bits) y confirmación humana para lo que proponga la voz o la IA |
| **Comandante de seguridad** | Máquina de estados con latch `SAFE_STOP → IDLE ⇄ RUNNING`, salida activa elegible por voz, **PARO TOTAL** (todo a 0 V, también con <kbd>Espacio</kbd> / <kbd>Esc</kbd>) y **Reset** a mínimos |
| **Voz + IA** | Reconocimiento de voz y lectura (TTS) en `es-MX` / `en-US`; validador determinista con códigos `E_…` |
| **Varios motores de IA** | Local (sin red), OpenRouter, Ollama o Gemini (modelo elegido automáticamente y respaldo si está saturado) |
| **Diagnóstico con telemetría** | Cada consulta a la IA lleva el estado del generador y las lecturas del PLC; responde, diagnostica y propone ajustes |
| **Botones y temperatura** | Arranque (X1) y Paro (X0) leídos cada 150 ms y mostrados **enclavados** como en el programa; temperatura del NTC con la fórmula del VI de LabVIEW (D1110) y ajuste fino por voz |
| **Calibración por voz y con el PLC** | La app pregunta cómo medir: con el PLC (automática, 5 puntos) o con tu multímetro (guiada: dictas lo que marca en 3 puntos); recta de corrección con error antes/después y confirmación antes de guardarla en la ESP32 |
| **Sesión compartida** | La laptop comparte con hasta 5 dispositivos por WebRTC (QR): lecturas en vivo, deslizadores, rutinas, cámara y voz desde el celular, PARO desde cualquiera; todo se valida y confirma en la laptop |
| **Gemini Vision** | Foto con la cámara trasera → hallazgos de cableado (polaridad, comunes, puente V+↔I+) y tabla de bornes del DVP-20SX2 |
| **Rutinas programables** | Inicio, final, salto, tiempo, patrón y repetición; vista previa con ejes, tooltip por paso, progreso y resumen |
| **Canal 4–20 mA** | Deslizador, valor exacto en mA o en % (`12` o `50%`), atajos 4 / 8 / 12 / 16 / 20 mA |
| **Calibración** | Asistente pedido vs. medido con ajuste lineal, verificación y exportación a CSV |
| **Simulación de fallas** | Cable roto (0 V) y corto a Vcc en la salida de 0.5–4.5 V |
| **Modo demo** | ESP32 virtual en el navegador (firmware emulado a 5 Hz) y PLC simulado, para presentar todo sin hardware |
| **Bitácora de auditoría** | Cada comando, validación, escritura al PLC y cambio de estado, exportable a CSV |
| **Visor 3D** | Modelo real de la PCB (STEP de KiCad + LM2596 + ESP32), bloques numerados, vista explotada, LEDs y valores en vivo |
| **Bilingüe y temas** | Interfaz, voz y respuestas de la IA en español o inglés; tema claro / oscuro |
| **Pruebas automáticas** | 10 pruebas en navegador con 146 comprobaciones (puerto serie, Modbus, IA, gráficas, calibración, sesión compartida…) |

## Capturas

<p align="center"><img src="docs/img/plc_modbus.jpg" alt="Tarjeta del PLC Delta en línea por USB con lecturas comparadas contra el generador, bobinas y gráfica por carriles con tooltip" width="620"></p>

| Rutinas programables | Señal en vivo |
|---|---|
| <img src="docs/img/rutinas.jpg" alt="Rutina en ejecución con línea de progreso, tooltip del paso, tarjetas de resumen y chips" width="440"> | <img src="docs/img/senal_en_vivo.jpg" alt="Gráfica de la señal en vivo con cruz y tooltip" width="440"> |

| Mapa de registros del PLC | Comandante por voz + IA |
|---|---|
| <img src="docs/img/mapa_registros.jpg" alt="Tabla del mapa de registros con direcciones Modbus" width="440"> | <img src="docs/img/voz_ia.jpg" alt="Tarjeta del comandante por voz con un comando bloqueado" width="440"> |

| Modo claro | Interfaz en inglés |
|---|---|
| <img src="docs/img/app_claro.jpg" alt="Interfaz en modo claro" width="440"> | <img src="docs/img/app_ingles.jpg" alt="Interfaz completa en inglés" width="440"> |

| Vista superior de la PCB | Vista explotada · transmisor 4–20 mA |
|---|---|
| <img src="docs/img/vista_superior.jpg" alt="Vista superior del modelo 3D de la PCB" width="440"> | <img src="docs/img/vista_explotada.jpg" alt="Vista explotada con la ficha del transmisor 4-20 mA" width="440"> |

<p align="center"><img src="docs/img/detalle_componentes.jpg" alt="Detalle del modelo 3D: transmisor 4-20 mA, resistencias con bandas de color, LM324 en su zócalo y capacitores 104" width="900"></p>

## Arquitectura

```mermaid
flowchart LR
    subgraph Navegador["Laptop o celular (Chrome / Edge)"]
        APP["index.html<br/>Web Bluetooth · Web Serial · Web Speech · Three.js"]
        IA["Motor de IA<br/>Local · Gemini · OpenRouter · Ollama"]
    end
    subgraph PCB["PCB integrada"]
        ESP["ESP32 NodeMCU-32S<br/>plc_ble.py (+ modbus_gw.py)"]
        AMP["Filtros RC + LM324"]
        VI["Transmisor V→I"]
    end
    PLC[("PLC Delta DVP-20SX2<br/>programa ISPSoft")]
    APP <-- "BLE · Nordic UART" --> ESP
    APP <-. "JSON validado" .-> IA
    ESP -- "PWM 5 kHz" --> AMP
    AMP -- "AO1 0–10 V → CH0" --> PLC
    AMP -- "AO2 0.5–4.5 V → CH1" --> PLC
    AMP -- "AO3 0–5 V" --> VI -- "4–20 mA → CH3" --> PLC
    APP <== "USB · Modbus RTU/ASCII<br/>(Web Serial)" ==> PLC
    ESP <-. "RS-485 · Modbus<br/>(opcional, celular)" .-> PLC
```

1. La ESP32 genera tres señales PWM; cada una pasa por un filtro RC y un amplificador del LM324 para obtener un voltaje de CD estable.
2. El transmisor V→I convierte AO3 en el lazo 4–20 mA, así que **la corriente se controla moviendo AO3**, con la calibración `I = m·V + c` que guarda la ESP32.
3. El PLC mide las tres señales y su programa de ISPSoft las escala en D7003–D7005.
4. La app las lee por Modbus, las compara con lo enviado y se las pasa a la IA para el diagnóstico.

Más detalle en [docs/HARDWARE.md](docs/HARDWARE.md) y [docs/PLC_MODBUS.md](docs/PLC_MODBUS.md).

## Inicio rápido

**Generador**

1. Carga `plc_ble.py` en la ESP32 con MicroPython. Aparece en Bluetooth como **`ESP32-PLC`**.
2. Alimenta la placa con **24 V DC** en la bornera J5.
3. Abre **https://ferisai06.github.io/Esp32-Control-Voltage-PLC/** desde **Chrome en Android** o **Chrome / Edge** en la laptop.
4. Toca **Conectar** y elige `ESP32-PLC` (o usa **Demo**).
5. Todo arranca en **PARO TOTAL**: pulsa **Rearmar** y ya puedes usar control manual, voz y rutinas.

**PLC (laptop)**

1. Conecta el cable USB-serie del PLC y pon ISPSoft en **Offline**: el puerto no puede estar abierto en dos programas.
2. En la tarjeta **PLC Delta DVP-20SX2** elige **USB / serie** y pulsa **Detectar parámetros** (o **Conectar PLC** si ya conoces el formato).
3. Elige el puerto del PLC (por ejemplo *USB-SERIAL CH340*) en la ventana de Edge.
4. La temperatura del NTC se lee de D1110 con la misma fórmula del VI; si difiere de un termómetro, di *«la temperatura real es 23.5 grados»*.
5. Para calibrar las salidas contra el PLC: **Calibrar con el PLC** en la fila de D7004 o D7005.

**Celular con la laptop**

1. En la laptop, botón del celular de la barra superior → **Iniciar sesión compartida**.
2. Escanea el QR con el celular: verás las lecturas y podrás mover las salidas, correr rutinas y usar la cámara y la voz ([docs/SESION_COMPARTIDA.md](docs/SESION_COMPARTIDA.md)).

> Web Bluetooth y Web Serial necesitan HTTPS (GitHub Pages lo da) y Chrome o Edge. No funcionan en iPhone ni en Firefox. Sin hardware, usa **Demo** y **PLC simulado**.

Guía completa en [docs/GUIA_DE_USO.md](docs/GUIA_DE_USO.md).

## Documentación

| Documento | Contenido |
|---|---|
| [docs/GUIA_DE_USO.md](docs/GUIA_DE_USO.md) | Conexión, comandante, voz, PLC, rutinas, salidas, 4–20 mA, fallas, seguridad, calibración y visor 3D |
| [docs/PLC_MODBUS.md](docs/PLC_MODBUS.md) | PLC Delta por Modbus: configuración comprobada, transportes, COM correcto, detectar parámetros, direcciones, mapa, botones, NTC, gráficas, calibración con el PLC, escritura segura, telemetría, Gemini Vision y problemas comunes |
| [docs/SESION_COMPARTIDA.md](docs/SESION_COMPARTIDA.md) | Sesión compartida: laptop anfitrión y hasta 5 celulares, qué puede hacer cada uno, cómo funciona y límites |
| [docs/COMANDANTE_IA.md](docs/COMANDANTE_IA.md) | Máquina de estados, PARO TOTAL y Reset, validador y códigos, rutinas, motores de IA, voz, gráfica y bitácora |
| [docs/MOTORES_IA.md](docs/MOTORES_IA.md) | Cómo configurar OpenRouter, Ollama o Gemini, y qué hace el intérprete local |
| [docs/HARDWARE.md](docs/HARDWARE.md) | Bloques de la PCB, borneras, rangos, conexión con el PLC, mapa de pines y resistencias |
| [docs/PROTOCOLO_BLE.md](docs/PROTOCOLO_BLE.md) | UUIDs, comandos y respuestas entre la app y el firmware, incluida la pasarela Modbus |
| [firmware/README.md](firmware/README.md) | Pasarela Modbus en la ESP32 (`modbus_gw.py`): cableado RS-485 e integración |
| [docs/PRUEBAS.md](docs/PRUEBAS.md) | Cómo correr las pruebas, qué cubre cada una, resultados y validación con hardware real |
| [docs/DESARROLLO.md](docs/DESARROLLO.md) | Código fuente, compilación de `index.html`, módulos y flujo de trabajo |
| [docs/MODELO_3D.md](docs/MODELO_3D.md) | Cómo se genera el visor 3D a partir de los archivos STEP |
| [CHANGELOG.md](CHANGELOG.md) | Historial de versiones |

## Estructura del repositorio

```
Esp32-Control-Voltage-PLC/
├── index.html            # App publicada (generada desde src/ con tools/build/build.sh)
├── src/                  # Código fuente de la app
│   ├── base.html         #   página base: control, BLE, calibración, ESP32 virtual
│   ├── viewer.js         #   visor 3D
│   ├── lab.js            #   comandante, voz, IA, rutinas, gráfica en vivo, bitácora
│   ├── plc.js            #   PLC Delta por Modbus (Web Serial, ESP32, simulado)
│   ├── calib.js          #   calibración por voz y automática con el PLC
│   ├── charts.js         #   gráficas interactivas y tooltips
│   ├── share.js          #   sesión compartida (WebRTC)
│   ├── …                 #   estilos, HTML de tarjetas, traducciones
│   └── assets/           #   modelo 3D empaquetado
├── tools/
│   ├── build/            # Scripts que generan index.html
│   ├── step2glb.py       # Tesela un STEP y lo exporta a GLB
│   ├── pack.py           # Empaqueta las mallas del visor
│   └── docs_capturas.js  # Regenera las capturas de la documentación
├── tests/                # 10 pruebas automáticas (Playwright) + prueba del firmware
├── firmware/             # modbus_gw.py: pasarela BLE → Modbus para la ESP32
├── docs/                 # Documentación técnica y capturas
├── CHANGELOG.md
└── README.md
```

## Tecnologías

- **Hardware:** ESP32 (NodeMCU-32S), LM324 en porta-integrados, LM7810, buck LM2596, transmisor V→I, PCB fresada diseñada en KiCad. PLC Delta DVP-20SX2 programado en ISPSoft.
- **Firmware:** MicroPython, BLE con servicio Nordic UART (NUS); pasarela Modbus ASCII/RTU por RS-485.
- **App web:** HTML, CSS y JavaScript sin dependencias de compilación. Usa las APIs Web Bluetooth, Web Serial, Web Speech (reconocimiento y síntesis) y Screen Wake Lock, más Three.js r128 y gráficas en Canvas 2D con paleta validada para daltonismo.
- **Comunicación PLC:** Modbus ASCII (LRC) y RTU (CRC-16), funciones 01, 02, 03, 05 y 06, direccionamiento Delta.
- **IA:** Gemini, OpenRouter u Ollama con salida JSON estructurada y telemetría en vivo (opcional, con la key del usuario guardada solo en el navegador), Gemini Vision para fotos e intérprete local determinista de respaldo.
- **Pruebas:** Playwright con Chromium, puerto serie y API de Gemini simulados; Python para el firmware.
- **Modelo 3D:** OpenCASCADE (`cadquery-ocp`) para teselar los STEP de KiCad, LM2596 y ESP32.

## Pruebas

```bash
tests/run_all.sh
```

Recorre la app en un navegador real sin necesitar hardware ni keys: comandante, IA, PLC simulado, puerto serie (ocupado, Bluetooth, sin respuesta, cable retirado…), detección de parámetros, gráficas, mapa de registros, tramas Modbus, botones y NTC, calibración y sesión compartida. Resultado actual: **146/146**. Detalle y validación con hardware real en [docs/PRUEBAS.md](docs/PRUEBAS.md).

## Despliegue

El sitio se publica con **GitHub Pages** desde la rama `main` (raíz del repositorio). Para cambiar la app se edita `src/`, se compila con `tools/build/build.sh` y se sube `index.html` junto con los fuentes ([docs/DESARROLLO.md](docs/DESARROLLO.md)). Cada cambio en `main` se publica en uno o dos minutos; si el navegador muestra la versión anterior, recarga sin caché (Ctrl + Shift + R).

> El firmware principal `plc_ble.py` no está incluido todavía en este repositorio; `firmware/modbus_gw.py` es el módulo opcional de pasarela Modbus que se le agrega.
