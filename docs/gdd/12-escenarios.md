# 12. Escenarios, retos y códigos para compartir

*Llega con la fase 6.*

Un escenario es un rincón de galaxia preparado (gas, estrellas ya existentes, leyes y, opcionalmente, un objetivo) que se guarda como un código de texto de unos 200 caracteres y se comparte por WhatsApp o como QR. Es la parte Geometry Dash: diseñar algo para que otro lo juegue, sin servidores ni cuentas.

**El editor.** Es el propio juego con el tiempo parado y todos los poderes gratis. El diseñador pinta gas, coloca estrellas de la masa que quiera (también restos: enanas blancas, estrellas de neutrones, agujeros negros), fija las leyes, decide qué elementos están ya descubiertos y escribe un título y una descripción de una línea. Al guardar, el estado se comprime a un código que se copia al portapapeles.

**Los retos** añaden al escenario un objetivo, restricciones y un límite de tiempo del universo, con tres medallas según lo rápido que se cumpla. Los cinco retos incluidos sirven de modelo para los que invente el diseñador:

| Reto | Objetivo | Restricción | Oro / plata / bronce (millones de años) |
| --- | --- | --- | --- |
| La receta del oro | Forja oro | Solo dos estrellas | 3.000 / 5.000 / 8.000 |
| Jardín rojo | Vida junto a una enana roja | Sin cometas | 6.000 / 9.000 / 12.000 |
| Ladrillos | Carbono, nitrógeno y oxígeno | Una sola estrella | 1.500 / 3.000 / 6.000 |
| Tercera generación | Una estrella con planeta rocoso partiendo de hidrógeno puro | Metalicidad inicial 0 | 2.000 / 4.000 / 7.000 |
| Supervivencia | Una civilización llega al espacio con Modo caos activado | Sin apagar el Modo caos | 8.000 / 11.000 / 14.000 |

**Escenarios incluidos.** Vacío (solo hidrógeno, el modo normal), Guardería (una nebulosa grande lista para comprimir), Barrio del Sol (gas enriquecido como el nuestro, para tener planetas desde la primera estrella), Cementerio (enanas blancas y estrellas de neutrones para chocar) y Fin de los tiempos (un universo viejo con pocas estrellas y muchas civilizaciones). Los dos últimos se desbloquean por rango.

**El código.** Es el estado del escenario en JSON reducido (posiciones y masas de los cuerpos, mapa de gas en celdas de 4 × 4, leyes, objetivo), comprimido y codificado en base64url. Empieza siempre por `FE1-` (versión del formato) para que futuras versiones puedan seguir abriendo códigos antiguos. Un código que no se pueda leer muestra un mensaje claro y nunca rompe la partida en curso.
