# 5. La tabla periódica como colección

La tabla periódica es la Pokédex del juego: 118 casillas, casi todas apagadas al empezar, que se encienden la primera vez que ese elemento existe en tu universo. Es el objetivo a largo plazo y la razón para probar todas las muertes estelares.

**Qué pasa al forjar un elemento nuevo.** El juego se pausa medio segundo, la casilla se ilumina con el color de su familia (metales alcalinos, gases nobles, lantánidos...) y aparece la ficha. En la tabla queda grabado dónde y cuándo ocurrió: «Oro: forjado por primera vez en la colisión de Zorlak y Pepinus, año 2.300 millones». Los nombres de las estrellas los pone el jugador, así que el registro es suyo.

**La ficha de cada elemento** la escribe el diseñador (el hijo) en `elements.json`, y tiene siempre los mismos campos:

| Campo | Ejemplo (oro) |
| --- | --- |
| Número, símbolo y nombre | 79, Au, Oro |
| Familia | Metal de transición |
| Dato curioso (una frase) | Todo el oro que se ha extraído en la historia cabría en un cubo de 22 metros de lado |
| Dónde se forja | Kilonova (choque de dos estrellas de neutrones) |
| Para qué lo usan las civilizaciones | Electrónica y joyas; desbloquea la etapa Electrónica junto al silicio y el cobre |
| Pixel art de la casilla | Pepita dorada de 8 × 8 |

**Progreso y vista.** La pantalla de la tabla muestra el porcentaje completado, las familias enteras conseguidas y un filtro «qué me falta y dónde se hace» que da la pista sin dar la solución («se fabrica en un choque muy violento»). Hitos de colección: 10, 26 (hasta el hierro), 59 (mitad), 92 (todos los naturales) y 118.

**Elementos con truco**, que dan los logros más buscados:

- Tecnecio y prometio no tienen isótopos estables. Aparecen parpadeando en una gigante roja durante 2 segundos y solo cuentan si el jugador toca la estrella en ese momento.
- Polonio, astato, radón, francio, radio, actinio y protactinio no salen de ninguna estrella: nacen de la desintegración del uranio y el torio en un planeta rocoso, 500 millones de años después de formarse. El planeta muestra un pequeño icono radiactivo cuando ocurre.
- Del neptunio (93) al oganesón (118) solo los fabrican civilizaciones con laboratorios: la etapa Átomo produce del 93 al 98, la Espacial del 99 al 106 y la Interestelar del 107 al 118. Si la civilización desaparece a medias, la colección se queda a medias.
- Litio, berilio y boro se hacen en el espacio vacío, por rayos cósmicos que rompen átomos en los restos de una supernova. No hay que hacer nada más que esperar, pero nadie se lo espera.
