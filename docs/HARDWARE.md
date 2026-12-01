# Hardware · PCB integrada

[← Volver al README](../README.md)

La placa reúne en una sola PCB fresada (diseñada en KiCad) la alimentación, la ESP32, la etapa analógica y el transmisor de corriente. Antes eran módulos sueltos cableados.

<img src="img/vista_superior.jpg" alt="Vista superior del modelo 3D de la PCB" width="760">

## Datos generales

| Parámetro | Valor |
|---|---|
| Dimensiones | ≈ 112 × 117 mm, FR4 de 1.5 mm, 4 barrenos de montaje |
| Fabricación | Fresado en dos caras, sin antisolder |
| Cara superior | Grabados en cobre expuesto: «DAIKIN», «HIAPA», isotipo de la flama y rótulos de borneras |
| Cara inferior | Pistas por aislamiento en plano de cobre |
| Alimentación | 24 V DC |

## Bloques funcionales

Son los mismos cuatro bloques numerados en el visor 3D de la app.

### 1 · Alimentación 24 V + buck LM2596

- **J5** (bornera de 2 polos): `+24` y `GND`.
- **Módulo DC-DC LM2596** (buck ajustable, PCB azul) montado sobre pines (`IN+`, `IN-`, `OUT+`, `OUT-`). Baja el voltaje para alimentar la ESP32 y la lógica.

### 2 · ESP32 NodeMCU-32S

- ESP32-WROOM-32, 38 pines, USB-C, montada en **zócalos hembra** (se puede retirar para programarla).
- Corre `plc_ble.py` (MicroPython) y se anuncia por BLE como **`ESP32-PLC`**.
- Genera tres señales **PWM de 5 kHz**:

| Salida | GPIO | Amplificador |
|---|---|---|
| AO1 | GPIO25 | LM324 · pin 1 |
| AO2 | GPIO26 | LM324 · pin 7 |
| AO3 | GPIO27 | LM324 · pin 14 → transmisor 4–20 mA |

### 3 · Etapa analógica LM324

- Cada PWM pasa por un **filtro RC** (constante de tiempo ≈ 0.1 s) y un amplificador del **LM324** (DIP-14, montado en **porta-integrados** de 300 mil) para dar un voltaje de CD estable.
- El regulador **LM7810** (TO-220) da el riel estable de esta etapa.
- Resistencias de película metálica (cuerpo azul) para fijar las ganancias; R13 es de carbón (cuerpo beige). Valores en la [tabla de resistencias](#resistencias).
- Capacitores cerámicos de lenteja **104** (100 nF) de desacoplo.

### 4 · Transmisor 4–20 mA

- Módulo convertidor voltaje → corriente (电压转电流模块, PCB verde) alimentado por **AO3 (0–5 V)**: amplificador SOIC-14 (IC2), transistor Q1, regulador DPAK, LED *Power*.
- Trimpots multivuelta 3296W **W104** (100 kΩ): **ZERO** (ajuste de 4 mA) y **SPAN** (ajuste de 20 mA).
- Conexión con la placa principal: **VIN / GND** de entrada y **VCC / GND** de salida con **pines soldados**.
- La señal de corriente sale por una **clema de 1 polo** (`OUT · 4–20 mA`).

Relación ideal: `I = 3.2 · V + 4` (0 V → 4 mA, 5 V → 20 mA). La relación real se mide y se guarda en la ESP32 (ver [calibración](GUIA_DE_USO.md#calibración)).

## Borneras y rangos

| Bornera | Rótulo en cobre | Salida | Rango | Estado seguro |
|---|---|---|---|---|
| J1 | `0 - 10v` · GND / VCC | AO1 | 0 – 10 V | 0 V |
| J2 | `0.5 - 4.5v` · GND / VCC | AO2 | 0.5 – 4.5 V | 0.5 V |
| J4 | `NTC` · GND / SIG / VCC | **Entrada** para un sensor NTC (lectura de temperatura, por implementar en el firmware) | — | — |
| — | (interna) | AO3 0–5 V → entrada VIN del transmisor | 0 – 5 V | 0 V |
| Clema 1 polo | `4 - 20mA` | Lazo de corriente | 4 – 20 mA | ≈ 4 mA |
| J5 | `+24` / `GND` | Alimentación | 24 V DC | — |

**PARO TOTAL** (app): AO1, AO2 y AO3 en 0 V; el lazo queda en su mínimo ≈ 4 mA. **Reset**: cada salida a su mínimo (AO2 0.5 V). La columna *Estado seguro* es la que aplica el firmware al desconectarse.

### Conexión con el PLC Delta DVP-20SX2

Así se prueba con el programa `SenalesModbusNTC` de ISPSoft, que convierte las entradas analógicas y las deja en registros D que la app lee por Modbus:

| Salida del generador | Entrada del PLC | Registro crudo | Registro escalado |
|---|---|---|---|
| AO1 0–10 V (J1) | CH0 en voltaje: `V0+` y `VI0-` | D7000 `AD_CH0` | D7004 `voltaje1` |
| AO2 0.5–4.5 V (J2) | CH1 en voltaje: `V1+` y `VI1-` | D7001 `AD_CH1` | D7005 `voltaje2` |
| Lazo 4–20 mA (clema) | CH3 en corriente: `I3+` y `VI3-`, con **puente `V3+` ↔ `I3+`** | D7002 `AD_CH3` | D7003 `amp4_20` |

- La tierra del generador (GND de J1/J2) debe compartir la referencia con el común analógico del PLC (`VI-`); si no, la lectura flota.
- El modo de cada canal (voltaje o corriente) debe coincidir con lo configurado en el programa.
- Los botones físicos de **Paro** y **Arranque** van a las entradas digitales `X0` y `X1` (común `S/S`). La app los lee cada 150 ms, cuenta los pulsos y puede detener el proceso con la marca `M2 Paro_MODBUS`.
- **NTC:** en un divisor de voltaje con una resistencia fija igual a R₂₅ (10 kΩ) hacia la entrada analógica que el PLC promedia en **D1110**, como en el VI de LabVIEW. La app usa la misma fórmula (β 3950); Vs, la resistencia fija, R₂₅, β y un ajuste fino se cambian en el mapa de registros. La bornera J4 de la PCB (GND / SIG / VCC) también está pensada para un NTC, leído por la ESP32 (por implementar en el firmware).
- La comunicación con la laptop va por un cable USB-serie (CH340) al puerto del PLC, en **Modbus RTU 9600 8E1, estación 1**. Ver [PLC_MODBUS.md](PLC_MODBUS.md).
- Gemini Vision revisa estas reglas en una foto del tablero.

En AO2 se consideran **falla baja** los valores < 0.5 V (cable roto) y **falla alta** los valores > 4.5 V (corto a Vcc), igual que en un transmisor ratiométrico real. En el lazo 4–20 mA se marca falla por debajo de 3.8 mA y por encima de 20.5 mA.

## Voltaje máximo por canal (VMAX)

Es el voltaje que entrega cada salida con PWM al 100 %. La app lo usa para convertir el voltaje pedido en ciclo de trabajo, y se puede medir y guardar desde la tarjeta de calibración.

| Salida | VMAX de fábrica |
|---|---|
| AO1 | 10.29 V |
| AO2 | 4.88 V |
| AO3 | 5.21 V |

## Lista de componentes principales

| Referencia | Componente |
|---|---|
| U1 | ESP32 NodeMCU-32S (38 pines, USB-C) en zócalos hembra 1×19 |
| U2 | LM324N, amplificador operacional cuádruple (DIP-14) en porta-integrados DIP-14 |
| U3 | LM7810, regulador lineal (TO-220) |
| — | Módulo buck LM2596 |
| — | Módulo transmisor V→I 0–5 V → 4–20 mA |
| R1–R9, R12–R14 | Resistencias axiales (DIN0207), valores abajo |
| C1, C3, C4 | Capacitores cerámicos de lenteja 104 (100 nF) |
| C2 | Capacitor moldeado café rojizo (el grande, junto a DAIKIN) |
| J1, J2, J4, J5 | Borneras de tornillo 5.08 mm |

## Resistencias

Mapeo real de la placa armada. Vista superior con las borneras (`0.5 - 4.5v`, `0 - 10v`, `NTC`) a la izquierda y la ESP32 abajo a la derecha. Las bandas se leen **de arriba hacia abajo** en las verticales y **de izquierda a derecha** en la horizontal.

| Posición | Ref. | Valor | Bandas | Cuerpo |
|---|---|---|---|---|
| Fila superior 1 (izquierda) | R5 | 4.7 kΩ | amarillo · morado · rojo · dorado | Azul (película metálica) |
| Fila superior 2 | R3 | 1 kΩ | café · negro · rojo · dorado | Azul |
| Fila superior 3 | R4 | 10 kΩ | café · negro · naranja · dorado | Azul |
| Fila superior 4 | R7 | 4.7 kΩ | amarillo · morado · rojo · dorado | Azul |
| Fila superior 5 | R8 | 1 kΩ | café · negro · rojo · dorado | Azul |
| Fila superior 6 (junto al LM2596) | R9 | 10 kΩ | café · negro · naranja · dorado | Azul |
| Vertical junto a `0.5 - 4.5v` | R2 | 10 kΩ | café · negro · naranja · dorado | Azul |
| Horizontal, sobre el LM324 | R6 | 10 kΩ | café · negro · naranja · dorado | Azul |
| Vertical junto a `0 - 10v` | R1 | 10 kΩ | café · negro · naranja · dorado | Azul |
| Vertical a la derecha de `NTC` | R12 | 10 kΩ | café · negro · naranja · dorado | Azul |
| Vertical bajo el LM7810 | R14 | 6.8 kΩ | café · café · negro · dorado · azul (5 bandas) | Azul |
| Vertical pegada a la ESP32 | R13 | 15 kΩ | café · verde · naranja · dorado | Beige (carbón) |
