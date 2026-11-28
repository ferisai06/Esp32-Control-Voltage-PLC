# Guía de uso

[← Volver al README](../README.md)

## Requisitos

- Placa alimentada con **24 V DC** en J5 y la ESP32 con `plc_ble.py` cargado.
- **Chrome en Android** o **Chrome / Edge** en Windows, macOS o Linux. Web Bluetooth no funciona en iPhone ni en Firefox.
- Abrir la página por **HTTPS** (GitHub Pages).

## Conectar

1. Toca **Conectar** y elige `ESP32-PLC` en la lista del navegador.
2. La píldora de estado cambia a **Conectado** y el LED BLE del visor 3D se enciende.
3. Al conectarse, la app pide el estado (`GET`) y muestra los valores y calibraciones guardados en la ESP32.

Si la conexión se corta, la app reintenta sola seis veces y muestra un aviso con la cuenta regresiva del estado seguro. **Reconectar** reintenta a mano.

Sin la placa, el botón **Demo** simula la ESP32 dentro del navegador (incluida la pérdida de conexión, desde la tarjeta de Seguridad).

## Controlar las salidas de voltaje

Cada tarjeta (AO1, AO2, AO3) permite:

- Mover el **deslizador** o usar **− / +** (pasos de 0.1 V; mantén presionado para repetir).
- Tocar un **atajo** (por ejemplo 2.5 V).
- Tocar el **número** para escribir el valor exacto.
- Apagar la salida con el interruptor **ON / OFF** (va a su estado seguro).

El número grande es el voltaje **pedido**; el medidor muestra la salida estimada con la respuesta del filtro RC.

## Canal 4–20 mA

- **Deslizador** de 4 a 20 mA, con **− / +** de 0.1 mA.
- **Atajos**: 4 mA (0 %), 8 mA (25 %), 12 mA (50 %), 16 mA (75 %), 20 mA (100 %).
- **Valor exacto**: toca el número y escribe `12` (mA) o `50%`.
- El medidor y la barra muestran la corriente **en vivo**, con la zona válida 4–20 mA marcada.

La corriente se fija moviendo AO3, así que **AO3 y el 4–20 mA cambian juntos**. Si AO3 está apagada, el lazo queda en su mínimo (≈ 4 mA); al pedir una corriente, la app la vuelve a encender.

## Simular fallas (AO2 · 0.5–4.5 V)

| Botón | Qué hace | Lo que debe hacer el PLC |
|---|---|---|
| Cable roto · 0 V | Pone la salida en 0 V sin calibración | Marcar alarma baja |
| Corto a Vcc · máx | Pone la salida al máximo (VMAX) | Marcar alarma alta |
| Señal normal | Regresa al último valor válido | Quitar la alarma |

## Seguridad

- **PARO** (botón rojo): AO1 0 V · AO2 0.5 V · AO3 0 V (lazo ≈ 4 mA).
- **Al desconectarse**: *Estado seguro* o *Mantener valor*. Se guarda en la ESP32.
- **Espera antes del estado seguro**: inmediato, 2, 5, 10 o 30 s, para tolerar cortes breves.
- **Mantener la pantalla encendida**: usa Screen Wake Lock para que Android no suspenda el Bluetooth.

## Calibración

Necesitas un multímetro. Elige la pestaña del canal en la tarjeta **Calibración**.

### Salidas de voltaje (AO1, AO2, AO3)

1. Multímetro en **V DC** en la bornera del canal.
2. **1 · Medir para calibrar**: la app pone varios voltajes **sin corrección**, espera 3 s a que se estabilicen y tú escribes lo que marca el multímetro.
3. La app calcula la recta `V_real = a · V_pedido + b`, muestra el error antes y después, y la guarda en la ESP32 con **Aplicar**.
4. **2 · Verificar**: repite la medición con la corrección aplicada para comprobar el error final.

**VMAX** se puede escribir a mano (voltaje con PWM al 100 %). **Restaurar originales** vuelve a `a = 1`, `b = 0` y al VMAX de fábrica.

### Transmisor 4–20 mA

1. Multímetro en **mA**, en serie entre la clema `4–20 mA` y la carga (o la entrada del PLC).
2. **1 · Medir corriente**: la app pone AO3 en 0, 1.25, 2.5, 3.75 y 5 V y tú escribes la corriente.
3. Se calcula `I = m · V + c` y se guarda en la ESP32 (`K=m,c`). También se puede escribir a mano.
4. Ajusta los trimpots **ZERO** y **SPAN** del módulo si la recta queda muy lejos de 4 mA y 20 mA.

### Tabla y CSV

Cada medición queda en la tabla (fase antes / después, error y % de escala completa) y se guarda en el navegador. **Exportar CSV** descarga todo para el reporte.

## Visor 3D

- Arrastra para girar, pellizca o usa la rueda para acercar.
- Toca los números **1–4** para ver la ficha de cada bloque de la PCB.
- **Vista explotada** levanta la ESP32, el LM2596, el transmisor y los circuitos integrados.
- Toca una bornera o su etiqueta para ir directo a su control.
- Los LEDs de encendido del LM2596 y del transmisor 4–20 mA se prenden al conectar la ESP32 (o en el modo demo) y se apagan al desconectarla; el LED azul de la ESP32 indica el enlace BLE.
- El botón **sol / luna** de la barra superior cambia entre modo claro y oscuro.
