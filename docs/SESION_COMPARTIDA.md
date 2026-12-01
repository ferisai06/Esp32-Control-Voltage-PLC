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
| **Rearmar** después de un PARO | ✓ | — (solo en la laptop) |
| Comandos por voz o texto | ✓ | ✓: se interpretan **en la laptop** con su motor de IA |
| **Foto del tablero con Gemini Vision** | ✓ | ✓: la foto va a la laptop y se revisa **con la key de la laptop** |
| Confirmar o cancelar la tarjeta de un comando | ✓ | ✓: la tarjeta aparece en todos los dispositivos |
| Escribir bobinas o registros del PLC | ✓ | ✓: la laptop valida antes de escribir |
| Mover salidas a mano, rutinas, calibración, conexión de ESP32 y PLC, mapa de registros | ✓ | — |

Todo lo que pide un invitado pasa por **el mismo validador y la misma confirmación** que en la laptop. Por ejemplo, si hay PARO TOTAL, una escritura pedida desde el celular se rechaza con `E_LATCHED`.

## Cómo funciona

- **Conexión directa entre navegadores** con WebRTC (cifrada con DTLS) usando la librería PeerJS. El servidor público de PeerJS solo sirve para que los dispositivos se encuentren; las lecturas, fotos y comandos viajan directo entre ellos.
- La librería y el generador del código QR se descargan **solo al iniciar o unirse a una sesión**: si no se usa, la app no carga nada extra.
- **La laptop envía el estado dos veces por segundo**, solo cuando hay alguien conectado: latch, salida activa, lecturas del PLC, pulsos y la referencia del generador. El mapa de registros y la tarjeta de confirmación se envían cuando cambian.
- **El celular manda un latido cada 3 s.** La laptop descarta a un dispositivo que no responde en 20 s.
- **Identificador de la sesión:** es aleatorio de 12 caracteres (`plcsl-…`) y solo se comparte por el QR o el enlace. Se conserva mientras la pestaña de la laptop esté abierta.
- **Contenido recibido:** el celular quita scripts y atributos de eventos del HTML de la tarjeta antes de mostrarlo.

## Requisitos y límites

- Funciona mejor con todos los dispositivos en **la misma red Wi-Fi**. Entre redes distintas (por ejemplo, celular con datos móviles) puede fallar si la red bloquea conexiones directas, porque la app no usa un servidor de retransmisión (TURN).
- Necesita internet para descargar PeerJS y para el servidor que presenta a los dispositivos. Para una red sin internet se puede levantar un servidor PeerJS propio y abrir la app con `?peer=IP:puerto`.
- Máximo **5 invitados**; el sexto recibe «sesión llena».
- La pantalla del celular oculta el visor 3D y las tarjetas que no puede usar, para ahorrar batería y evitar confusiones.

## Pruebas

`tests/t09_sesion_compartida.js` levanta un servidor PeerJS local y abre una laptop y un celular emulado. Comprueba la conexión, las lecturas en vivo, un comando confirmado desde el celular, una foto revisada con Gemini Vision (simulado), una escritura al PLC, PARO desde el celular, el rechazo con PARO activo, el límite de 6 dispositivos y el fin de la sesión. Ver [PRUEBAS.md](PRUEBAS.md).
