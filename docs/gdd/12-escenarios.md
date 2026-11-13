# 12. Escenarios, retos y códigos para compartir

*Llega con la fase 6.*

Un escenario es un rincón de galaxia preparado (gas, estrellas ya existentes, leyes y, opcionalmente, un objetivo) que se guarda como un código de texto de unos 200 caracteres y se comparte por WhatsApp o como QR. Es la parte Geometry Dash: diseñar algo para que otro lo juegue, sin servidores ni cuentas.

**El editor.** Es el propio juego con el tiempo parado y todos los poderes gratis. El diseñador pinta gas, coloca estrellas de la masa que quiera (también restos: enanas blancas, estrellas de neutrones, agujeros negros), fija las leyes, decide qué elementos están ya descubiertos y escribe un título y una descripción de una línea. Al guardar, el estado se comprime a un código que se copia al portapapeles.

**El taller (11 de noviembre de 2026).** Lo que se diseña no toca la partida: al entrar al editor la partida se guarda tal cual y se trabaja sobre una copia, el diseño. «Probar» arranca el diseño desde el principio con el tiempo corriendo; lo que pase en la prueba no cambia el diseño, y «Volver al editor» lo abre otra vez como estaba. «Salir del editor» vuelve a la partida (el diseño se pierde si no se guardó como QR). En el editor y en la prueba no se ganan logros por lo que pasa en el universo (sí los de compartir, como Arquitecto).

**Los retos** añaden al escenario un objetivo, restricciones y un límite de tiempo del universo, con tres medallas según lo rápido que se cumpla. Los cinco retos incluidos sirven de modelo para los que invente el diseñador:

| Reto | Objetivo | Restricción | Oro / plata / bronce (millones de años) |
| --- | --- | --- | --- |
| La receta del oro | Forja oro | Solo dos estrellas | 40 / 100 / 300 |
| Jardín rojo | Vida junto a una enana roja | Sin cometas | 500 / 2.000 / 6.000 |
| Ladrillos | Carbono, nitrógeno y oxígeno | Una sola estrella | 100 / 200 / 400 |
| Tercera generación | Una estrella con planeta rocoso partiendo de hidrógeno puro | Metalicidad inicial 0 | 50 / 150 / 400 |
| Supervivencia | Una civilización llega al espacio con Modo caos activado | Sin apagar el Modo caos | 8.000 / 11.000 / 14.000 |

*Tiempos ajustados el 10 de noviembre de 2026 a lo que da la simulación (antes eran 3.000 / 5.000 /
8.000 para el oro, etc., y con las estrellas de ahora todo era oro). Jugados en una prueba
automática: dos estrellas de 15 soles y Atraer dan oro hacia los 27 M años; una estrella de 6 soles
da CNO en su nebulosa a los 88 M años (una masiva no: su supernova no da nitrógeno); una masiva y
otra estrella con su gas dan un rocoso a los 34 M años; Sembrar vida en una enana roja con planeta
habitable, a los 131 M años (sola, hacia los 3.500). Supervivencia con ayuda llega a Espacial hacia
los 2.600 M años sin caos; con caos depende de cómo se defienda.*

**Cómo se juega un reto.** Se elige en la pantalla Retos del menú principal (o llega en un código):
empieza un universo nuevo con su escenario y arriba del mapa sale una franja con el objetivo y lo
que queda para la medalla («Oro si lo logras en 12 M años»). Las leyes son las del reto: cambiar
una, o abrir el editor, lo anula. «Solo N estrellas» cuenta las que han brillado desde el principio
(una nube que se parte en pareja cuenta como una); pasarse lo hace fallar. Pasado el tiempo del
bronce el reto falla, pero el universo sigue como partida normal; la franja ofrece Reintentar. Las
restricciones mandan sobre lo comprado («Sin cometas» pone candado al Cometa); el resto de candados
son los de siempre. La mejor medalla de cada reto se guarda para siempre.

**Escenarios incluidos.** Vacío (solo hidrógeno, el modo normal), Guardería (una nebulosa grande lista para comprimir), Barrio del Sol (gas enriquecido como el nuestro, para tener planetas desde la primera estrella), Cementerio (enanas blancas y estrellas de neutrones para chocar) y Fin de los tiempos (un universo viejo, sin gas para estrellas nuevas, con pocas estrellas y cuatro civilizaciones). Se eligen en Universo nuevo. Los dos últimos se compran en la Tienda del dios (sección 11); el Cementerio también lo regala Choque de titanes. Barrio del Sol es libre (13 de noviembre de 2026: ya no lo regala El de verdad).

**Los escenarios no dan logros (13 de noviembre de 2026).** Solo cuenta el universo empezado de cero. Un universo que sale de un escenario incluido, de un código o de un reto no gana logros por lo que pasa en él; la pregunta antes de empezarlo lo avisa y la pantalla de Logros lo recuerda («Escenario: aquí no se ganan logros»), y las misiones no salen. Sí cuentan siempre los logros de fuera de la simulación: compartir, abrir un código (Fan) y ganar retos. Las medallas de los retos se ganan igual.

**El código.** Es el estado del escenario reducido: posiciones y masas de los cuerpos, sus planetas (distancia, clase, barras y la etapa de su vida), mapa de gas en bloques de 4 × 4 celdas (un byte por bloque, en escala logarítmica), leyes y objetivo. Va comprimido y escrito en base44 (cifras, mayúsculas y «$%*+-./:»), que el QR guarda en su modo alfanumérico. Empieza siempre por `FE2-` (versión del formato); los `FE1-` de antes se siguen abriendo. Si un universo no cabe en un QR legible (unos 1.250 caracteres), el gas se agrupa en bloques más grandes hasta que cabe. Un código que no se pueda leer muestra un mensaje claro y nunca rompe la partida en curso.

**Compartir y abrir (11 de noviembre de 2026: el código de texto se sustituye por el QR).** Compartir enseña el QR del escenario con su título, con Compartir (la imagen por la hoja del móvil: WhatsApp...) y Guardar imagen. Abrir código lee el QR con la cámara o desde una foto de la galería (la imagen que llegó por WhatsApp); pegar un código de texto queda solo para los `FE1-` de antes. Al abrir un escenario, sus estrellas vivas sin planetas guardados forman los suyos en ese momento; la vida que trae sigue desde su etapa y, si es una civilización, nace una nueva (nombre, raza y bandera nuevos; sus sistemas y alianzas no viajan). Lo que pasa al montar el universo no da logros.
