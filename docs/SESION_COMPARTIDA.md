# Sesión compartida · laptop + celulares

[← Volver al README](../README.md)

La laptop que tiene la ESP32 (por Bluetooth) y el PLC (por USB) puede **compartir su sesión con hasta 5 dispositivos más** (6 en total): celulares, tablets u otras computadoras. El uso típico es dejar la laptop conectada al banco y usar la **cámara del celular** para que Gemini revise el cableado, o dictar comandos desde el celular mientras se camina por el tablero.

<p align="center"><img src="img/sesion_laptop.jpg" alt="Diálogo de sesión compartida en la laptop con código QR, enlace y lista de dispositivos" width="560"> <img src="img/sesion_celular.jpg" alt="Vista del celular unido a la sesión: estado de la laptop, comandante de seguridad y voz + IA con cámara" width="240"></p>

## Cómo usarla

1. En la laptop, con la ESP32 y el PLC conectados, pulsa el botón del **celular con ondas** de la barra superior y luego **Iniciar sesión compartida**.
2. Escanea el **código QR** con la cámara del celular (o copia el enlace). El celular abre la app ya unida a la sesión. No hace falta Bluetooth, Web Serial ni key de Gemini en el celular: funciona también en iPhone.
3. Para salir, toca **Salir** en el celular. Para cerrar la sesión para todos, **Terminar sesión** en la laptop. Desde ahí también se puede **Sacar** a un dispositivo.

La barra del celular indica el estado: conectado (con el número de dispositivos, el estado de la ESP32 y del PLC), sin señal, reconectando, sesión llena o sesión terminada. Si la conexión se corta, el celular reintenta solo cada 3 s.

## Qué puede hacer cada dispositivo

| Acción | Laptop (anfitrión) | Celular (invitado) |
|---|---|---|
| Ver lecturas del PLC, gráfica, pulsos de los botones y temperatura | ✓ | ✓ (en vivo, 2 veces por segundo) |
| Ver el estado del comandante (PARO TOTAL / LISTO / EJECUTANDO) | ✓ | ✓ |
| **PARO TOTAL** | ✓ | ✓, inmediato |
| Reset (salidas al mínimo) | ✓ | ✓ |
| **Rearmar** después de un PARO | ✓ | ✓, con confirmación en el celular |
| **Deslizadores, atajos, ON/OFF y 4–20 mA** de las 3 salidas | ✓ | ✓: el comando viaja a la laptop, que lo valida y lo envía a la ESP32 |
| Elegir la salida activa | ✓ | ✓ |
| **Rutinas** (perfil, pasos, tiempo, ciclo, pausa) | ✓ | ✓: la laptop la ejecuta y el avance se ve en todos |
| Comandos por voz o texto | ✓ | ✓: se interpretan **en la laptop** con su motor de IA |
| **Foto del tablero con Gemini Vision** | ✓ | ✓: la foto va a la laptop y se revisa **con la key de la laptop** |
| Confirmar o cancelar la tarjeta de un comando | ✓ | ✓: la tarjeta aparece en todos los dispositivos |
| Escribir bobinas o registros del PLC | ✓ | ✓: la laptop valida antes de escribir |
| Calibración, conexión de ESP32 y PLC, mapa de registros, ajustes y keys | ✓ | — |

Todo lo que pide un invitado pasa por **el mismo validador y la misma confirmación** que en la laptop. Por ejemplo, si hay PARO TOTAL, una escritura pedida desde el celular se rechaza con `E_LATCHED` y un deslizador movido en el celular no cambia la salida. Si dos personas mueven la misma salida, gana el último comando y todos ven el valor real que confirmó la ESP32.

## Cómo funciona

- **Conexión directa entre navegadores** con WebRTC (cifrada con DTLS) usando la librería PeerJS. El servidor público de PeerJS solo sirve para que los dispositivos se encuentren; las lecturas, fotos y comandos viajan directo entre ellos.
- La librería y el generador del código QR se descargan **solo al iniciar o unirse a una sesión**: si no se usa, la app no carga nada extra.
- **La laptop envía el estado dos veces por segundo**, solo cuando hay alguien conectado: latch, salida activa, lecturas del PLC, pulsos y la referencia del generador. El mapa de registros y la tarjeta de confirmación se envían cuando cambian.
- **El celular manda un latido cada 3 s.** La laptop descarta a un dispositivo que no responde en 20 s.
- **Identificador de la sesión:** es aleatorio de 12 caracteres (`plcsl-…`) y solo se comparte por el QR o el enlace. Se conserva mientras la pestaña de la laptop esté abierta.
- **Controles del invitado:** el celular no habla con la ESP32. Cada deslizador o botón manda el comando (`S1=…`, `R3=…`, `E2=…`) a la laptop, que revisa el formato, el PARO, el rango de la salida y que no haya una rutina usando ese canal; si pasa, lo envía. Las respuestas de la ESP32 (`V1=…`, `E1=…`, `K=…`) se reenvían a todos, así cada pantalla muestra lo que de verdad aplicó la placa. Al unirse, el celular recibe el estado completo de las salidas.
- **Rutinas:** el plan (perfil, pasos, tiempo y ciclo) se valida en la laptop y se ejecuta ahí; los invitados ven el paso actual y pueden pausarla o detenerla.
- **Contenido recibido:** el celular quita scripts y atributos de eventos del HTML de la tarjeta antes de mostrarlo.

## Requisitos y límites

- Funciona mejor con todos los dispositivos en **la misma red Wi-Fi**. Entre redes distintas (por ejemplo, celular con datos móviles) puede fallar si la red bloquea conexiones directas, porque la app no usa un servidor de retransmisión (TURN).
- Necesita internet para descargar PeerJS y para el servidor que presenta a los dispositivos. Para una red sin internet se puede levantar un servidor PeerJS propio y abrir la app con `?peer=IP:puerto`.
- Máximo **5 invitados**; el sexto recibe «sesión llena».
- La pantalla del celular oculta solo lo que no puede usar (conexión de la ESP32 y del PLC, ajustes, mapa de registros, calibración y registro).

## Pruebas

`tests/t09_sesion_compartida.js` levanta un servidor PeerJS local y abre una laptop y un celular emulado. Comprueba la conexión, las lecturas en vivo, un comando confirmado desde el celular, una foto revisada con Gemini Vision (simulado), una escritura al PLC, atajo y deslizador desde el celular aplicados en la laptop, un cambio de la laptop visto en el celular, una rutina iniciada desde el celular, PARO desde el celular, el rechazo con PARO activo (escritura y deslizador), Rearmar desde el celular, el límite de 6 dispositivos y el fin de la sesión (24 comprobaciones). Ver [PRUEBAS.md](PRUEBAS.md).
