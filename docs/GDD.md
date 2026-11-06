# Forja de Estrellas — Documento de Diseño (GDD)

Nov 6, 2026 · @Fernando Doglio

**Estado del juego (versión 0.3.0):** hechas las fases 0 a 5, también la 4.5 de estrellas múltiples. Este documento describe lo que el juego ya hace y, marcado como «llega con la fase N», lo que falta: leyes del universo, rangos, escenarios y retos (fase 6), pulido (fase 7) y universo grande (fase 8).

## 1. Visión

Forja de Estrellas es un simulador de dios en 2D para móvil donde empiezas con un universo que solo tiene hidrógeno y fabricas todo lo demás con estrellas: los elementos, los planetas, la vida y las civilizaciones. La física y la química no son el temario, son el motor: cada regla del juego es una regla real del universo, simplificada pero no inventada.

Frase de venta: «Eres el dios de un rincón vacío de la galaxia. Lo único que existe es hidrógeno. El oro lo tienes que fabricar tú.»

**Pilares de diseño**

1. **Preparar y mirar qué pasa** (de WorldBox). El jugador crea condiciones y el universo responde solo. Las civilizaciones, las guerras y las extinciones emergen, nadie las programa a mano.
2. **Caos con consecuencias** (de Melon Playground). Chocar, explotar y tragar con agujeros negros es espectacular, y siempre cambia algo: cada destrucción esparce elementos o borra una civilización.
3. **Construir y compartir** (de Geometry Dash). Escenarios y retos que se diseñan, se guardan como un código corto y se pasan a los amigos.
4. **La ciencia es la recompensa, no el deber.** Nada se explica antes de jugar. La tabla periódica se descubre forjándola, y la ficha de cada elemento aparece cuando ya lo has conseguido.

**Jugador objetivo:** 10 a 14 años con curiosidad por la ciencia, sesiones de 5 a 20 minutos, móvil en horizontal. Diseñador principal: un jugador de 11 años que ya domina WorldBox, Melon Playground y el editor de Geometry Dash.

| Referencia | Qué tomamos | Qué dejamos fuera |
| --- | --- | --- |
| WorldBox | Barra de poderes, mapa pixel art, leyes del mundo, civilizaciones emergentes y, dentro de cada planeta, el terreno que se pinta | Fantasía (orcos, elfos) |
| Melon Playground | Sandbox destructivo, experimentar sin objetivo | Muñecos y armas |
| Geometry Dash | Editor, compartir niveles con un código, retos con dificultad | Plataformas y ritmo |
| Universe Sandbox | Idea de simular gravedad y estrellas | Realismo numérico, 3D, complejidad |
| Spore | Etapas de una civilización que avanza | Control directo de las criaturas |

## 2. Bucle de juego y escalas

El bucle es un ciclo: cada generación de estrellas muere y enriquece el gas del que nace la siguiente, y con gas más rico aparecen planetas rocosos, agua, vida y civilizaciones. Nuestro Sol es una estrella de tercera generación, y el juego reproduce exactamente ese camino.

&#91;embedded content: bucle principal · ciclo estelar y rama de los planetas\]

Cada vuelta del bucle enriquece el gas. Las civilizaciones avanzadas cierran el círculo fabricando en laboratorios los elementos 93 a 118, que ninguna estrella produce.

**Una partida típica**

1. Pintar una nube de hidrógeno con el dedo y comprimirla hasta que se encienda la primera estrella.
2. Acelerar el tiempo, verla vivir y morir, y mirar qué elementos se iluminan en la tabla periódica.
3. Hacer una segunda generación con el gas enriquecido y conseguir el primer planeta rocoso.
4. Buscar las condiciones para la vida, cuidar (o torturar) a la primera civilización y perseguir los logros que faltan.

**Tres escalas, un solo mapa**

| Escala | Qué se ve | Qué se hace |
| --- | --- | --- |
| Región | Un rincón de galaxia de 96 × 64 celdas con gas, estrellas, restos y nebulosas | Pintar gas, comprimir, empujar, chocar, lanzar poderes |
| Sistema | Una estrella con sus planetas en órbita y la zona templada dibujada | Ver fichas de planetas, lanzar cometas, sembrar vida |
| Planeta | Ficha con composición, temperatura, historia y estadísticas de la vida, y un mini mapa pixel con las luces de la civilización | Bendecir, maldecir, regalar un asteroide |
| Superficie | El mapa del planeta casilla a casilla (plano o en globo), con relieve, ríos, nubes, vida, ciudades y fronteras | Pintar terreno, poner vida, lanzar desastres |

**El tiempo**

El jugador controla el tiempo con cuatro velocidades y pausa: ×1 (1 segundo = 60.000 años), ×10, ×100 y ×1.000 (1 segundo = 60 millones de años). Una estrella como el Sol vive unos 10.000 millones de años, así que a ×1.000 su vida entera dura menos de tres minutos; una gigante azul muere en un parpadeo. El contador de años siempre está visible, porque la escala del tiempo es parte de lo que el juego enseña. Si el móvil no da para tanto, cada paso cubre más años y la velocidad real se enseña aparte.

Algunas cosas duran segundos de verdad, no años, para que se puedan ver: el parpadeo del hierro, la nebulosa, el disco que se condensa en planetas, el viaje de un cometa o de un planeta lanzado contra otro, el día y la noche y las nubes de la superficie. Por eso siguen pasando aunque el juego esté en pausa.

## 3. Reglas físicas: masa, vida y muerte de las estrellas

Una sola regla gobierna el juego: la masa de la bola de gas decide el color, la vida y la muerte de la estrella. El jugador no la lee en ningún sitio, la descubre comprimiendo más o menos gas. La masa se mide en soles (1 sol = la masa de nuestro Sol).

| Masa (soles) | Qué nace | Color y tamaño | Vida (millones de años) | Cómo muere | Qué deja |
| --- | --- | --- | --- | --- | --- |
| menos de 0,08 | Enana marrón | Granate oscuro, minúscula | Brilla débil 100 y se apaga | Se enfría sin más | Nada |
| 0,08 a 0,5 | Enana roja | Roja, pequeña, con fogonazos | Más de 1.000.000 (no muere en una partida) | No muere | Sigue ahí |
| 0,5 a 2 | Estrella tipo Sol | Amarilla o naranja, mediana | 10.000 (a 1 sol) | Se hincha en gigante roja y suelta una nebulosa planetaria | Enana blanca de carbono y oxígeno |
| 2 a 8 | Estrella blanca | Blanca, grande | 200 a 2.000 | Igual, más rápido y con nebulosa mayor | Enana blanca |
| 8 a 25 | Gigante azul | Azul, enorme | 10 a 50 | Supernova | Estrella de neutrones |
| más de 25 | Hipergigante | Azul brillante, gigantesca | 3 a 10 | Supernova (o colapso directo si pasa de 40) | Agujero negro |

La vida de una estrella sale de una fórmula simple que Claude Code puede implementar tal cual (resultado en millones de años, masa en soles):

```latex
T = 10000 \cdot M^{-2.5}
```

Con ella, una estrella de 2 soles vive 1.770 millones de años, una de 8 vive 55 y una de 25 vive 3. Una de 0,5 soles viviría 56.000 millones, más que la edad del universo. El brillo crece aún más deprisa que la masa (L = M elevado a 3,5), y de él depende dónde está la zona templada de sus planetas (sección 6).

**Fases visibles de una estrella tipo Sol.** Secuencia principal (amarilla y estable, el 90 % de su vida), gigante roja (se hincha 50 veces, se vuelve roja y engulle los planetas interiores, el 9 %), nebulosa planetaria (expulsa sus capas en una nube de colores que se expande 3 segundos y enriquece el gas), enana blanca (un punto blanco que se va apagando). Las masivas añaden un aviso: cuando empiezan a fundir hierro, la estrella parpadea en blanco 2 segundos antes de explotar. Es la señal para mirar.

**Fogonazos de las enanas rojas.** Cada 50 a 200 millones de años una enana roja lanza un fogonazo que llega a 0,3 UA, y se ve en la vista de sistema (una protuberancia, una onda y el aviso «¡Fogonazo!»). Las jóvenes son muy activas y se calman con la edad. Como su zona templada está precisamente ahí, la vida junto a una enana roja es posible pero muy difícil (logro «Lo imposible»): a la vida que aún no es civilización, un fogonazo puede matarla (35 %), hacerla mutar hacia arriba o hacia abajo una etapa (15 % cada una) o dejarla igual.

**Las estrellas comen gas.** Cada estrella se traga poco a poco el gas espeso que tiene encima, así que sus alrededores se vacían con el tiempo; si al engordar cambia de tipo, el diario lo apunta. Un velo de gas fino no se traga nunca, para que el mapa no se quede vacío.

**La enana blanca se enfría.** Nace brillando como un sol y se apaga hasta una dosmilésima en 5.000 millones de años, así que su zona templada se va acercando y puede aparecer vida junto a ella (logro «Calor prestado»). Si traga gas se calienta; si lo traga sola, lo acumula y estalla en novas que lanzan el gas lejos y dañan a sus planetas cercanos. Comprimir gas encima la engorda sin novas, hacia la supernova Ia.

**Combos: lo que pasa cuando chocan cuerpos**

| Choque o evento | Resultado | Lo que fabrica |
| --- | --- | --- |
| Dos estrellas vivas | Una estrella con la suma de masas y un destino nuevo | Lo que toque a su nueva masa |
| Enana blanca que recibe gas hasta pasar de 1,4 soles | Supernova de tipo Ia, no deja resto | Mucho hierro y níquel |
| Dos enanas blancas | Supernova de tipo Ia | Hierro, níquel, manganeso, cromo |
| Dos estrellas de neutrones | Kilonova: destello dorado y queda un agujero negro | Oro, platino, uranio y todos los pesados |
| Estrella de neutrones y agujero negro | Kilonova más débil | Pesados, en menor cantidad |
| Dos agujeros negros | Un agujero negro mayor y una onda gravitatoria que sacude la pantalla | Nada |
| Estrella que pasa junto a un agujero negro | Se estira y se desgarra (espaguetificación), el gas cae en espiral | Nada, pero el gas se recicla |
| Supernova a menos de 3 celdas de un planeta con vida | Extinción en ese planeta | Los elementos de siempre |
| Estallido de rayos gamma (poder) | Esteriliza todos los planetas en línea recta | Nada |
| Estrella gigante junto a una compañera pequeña | La grande le roba gas poco a poco (caníbal) | Cambia las masas de ambas |

La gravedad entre cuerpos es la de Newton simplificada: los cuerpos se atraen según su masa y el cuadrado de la distancia, y el gas cae despacio hacia los cuerpos cercanos. Con menos de 100 cuerpos en pantalla, calcular todas las parejas es barato y basta. La atracción llega entera hasta 6 casillas y se apaga en 4 más, así que dos estrellas lejanas no acaban chocando solas. Un cuerpo pesado alcanza más lejos (hasta 4 veces, según la raíz de su masa): un agujero negro atrae desde mucho más lejos que una enana roja.

**Estrellas múltiples.** Como en el cielo de verdad, muchas estrellas tienen pareja. Una nube grande que se enciende puede partirse en dos o más estrellas; el poder Órbita liga dos estrellas (la más ligera gira siempre alrededor de la más pesada, y un centro pesado liga desde más lejos), y dos que se cruzan cerca y despacio se capturan. Las estrellas de un sistema giran sobre raíles alrededor de su centro de masas, como los planetas, y el sistema entero se mueve como un solo cuerpo. Caben hasta 5: la pareja central y, por fuera, una estrella por nivel, cada una a al menos 5 veces la distancia de la anterior (así es estable, como Alfa Centauri). Ninguna órbita sale del mapa: si no cabe, Órbita no la liga, y un sistema que llega al borde rebota. Pendiente para más adelante: que un centro muy pesado, como un agujero negro, tenga muchas estrellas, cada una en su propia órbita.

| Pareja | Qué pasa | Por qué |
|---|---|---|
| Pareja cerrada (menos de 3 UA) | Los planetas giran alrededor de las dos, más allá de 3 veces su separación, y reciben la luz de ambas | Así son los planetas con dos soles reales |
| Pareja abierta | Cada estrella tiene sus planetas, por dentro de un tercio de la distancia a su compañera | Más lejos, la compañera los arranca |
| Zona prohibida | Un planeta que cae en ella sale despedido | Ninguna órbita es estable ahí |
| Gigante roja junto a su pareja | Le pasa gas: la compañera engorda y puede cambiar de tipo | Las gigantes sueltan sus capas |
| Enana blanca junto a una estrella viva | Novas repetidas y, al pasar de 1,4 soles, supernova Ia | Quema de golpe el hidrógeno que roba |
| Dos cadáveres en pareja | Se acercan en espiral millones de años y chocan: kilonova, Ia o fusión de agujeros | Pierden energía en ondas gravitatorias |
| Supernova en el sistema | La compañera puede salir disparada como estrella fugitiva | La estrella pierde de golpe casi toda su masa |

La vida en un planeta con dos soles tarda vez y media más en aparecer: el clima cambia más.

## 4. Nucleosíntesis: de dónde sale cada elemento

Cada elemento tiene en el juego una única fábrica principal, y para completar la tabla hay que provocar todos los tipos de muerte estelar y además criar una civilización avanzada. Esta tabla es la fuente de verdad para el archivo `elements.json` del proyecto.

| Fábrica | Elementos que desbloquea | Cómo se provoca en el juego |
| --- | --- | --- |
| El principio (ya están) | Hidrógeno (1), helio (2) | Empezar la partida |
| Rayos cósmicos sobre restos de supernova | Litio (3), berilio (4), boro (5) | Dejar pasar 100 millones de años tras una supernova |
| Estrella tipo Sol en fase de gigante roja | Carbono (6), nitrógeno (7), oxígeno (8), flúor (9) y, por el proceso lento, estroncio (38), bario (56) y plomo (82) | Dejar vivir y morir una estrella de 0,5 a 8 soles |
| Interior de una estrella masiva (viva) | Del neón (10) al hierro (26): neón, sodio, magnesio, aluminio, silicio, fósforo, azufre, cloro, argón, potasio, calcio, escandio, titanio, vanadio, cromo, manganeso, hierro | Una estrella de más de 8 soles llega al final de su vida |
| Supernova de colapso | Del cobalto (27) al estaño (50): cobalto, níquel, cobre, zinc, galio, germanio, arsénico, selenio, bromo, kriptón, rubidio, itrio, circonio, niobio, molibdeno, rutenio, rodio, paladio, plata, cadmio, indio, estaño | La explosión de esa misma estrella |
| Supernova de tipo Ia (enana blanca) | Grandes cantidades de hierro, níquel, manganeso, cromo, titanio y vanadio | Alimentar una enana blanca o chocar dos |
| Kilonova (choque de estrellas de neutrones) | Del antimonio (51) al uranio (92): telurio, yodo, xenón, cesio, los 15 lantánidos, hafnio, tántalo, wolframio, renio, osmio, iridio, platino, oro, mercurio, talio, bismuto, torio, uranio | Chocar dos estrellas de neutrones |
| Desintegración radiactiva en planetas | Polonio (84), astato (85), radón (86), francio (87), radio (88), actinio (89), protactinio (91) | Un planeta rocoso con uranio y torio, 500 millones de años después |
| Laboratorios de una civilización | Del neptunio (93) al oganesón (118) | Una civilización en etapa Átomo o superior, un elemento cada 10 a 50 millones de años |
| Efímeros | Tecnecio (43) y prometio (61) | Aparecen parpadeando en una gigante roja y hay que tocarlos antes de que desaparezcan |

Tres detalles de diseño salen de aquí. El hierro es la frontera: una estrella viva no fabrica nada más pesado porque fusionar hierro no da energía, así que todo lo que hay después del 26 exige una explosión o un choque. El oro, el platino y el uranio solo salen de la kilonova, lo que convierte «chocar dos cadáveres de estrella» en la receta más codiciada del juego. Y los últimos 26 elementos no existen en la naturaleza: para completar la tabla hay que cuidar una civilización hasta que tenga laboratorios, lo que une la parte química con la parte WorldBox.

**Cuánto se fabrica.** Cada fábrica añade a las celdas de gas vecinas una cantidad de cada grupo de elementos proporcional a la masa de la estrella. Para la simulación no hace falta seguir 118 elementos por celda: basta con 8 grupos (hidrógeno, helio, ligeros, CNO, neón a hierro, cobalto a estaño, pesados, sintéticos), y la tabla periódica se ilumina por eventos («ha habido una kilonova») y no por cantidades. La riqueza del gas en todo lo que no es hidrógeno ni helio se llama metalicidad, se muestra como un porcentaje al tocar una celda, y es lo que decide si una estrella nueva tendrá planetas rocosos.

## 5. La tabla periódica como colección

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

## 6. Planetas

Una estrella tiene planetas solo si nació de gas con metalicidad de al menos el 1 %; con hidrógeno puro no hay polvo del que hacerlos. El número de planetas (0 a 8) crece con la metalicidad y con la masa de la estrella, y su composición copia la del gas local: si cerca hubo supernovas hay hierro y silicio, si solo hubo gigantes rojas hay mucho carbono y oxígeno.

**Formación.** Al encenderse la estrella, el gas sobrante se aplana en un disco que gira 2 segundos y se condensa en bolitas. Dentro de la línea de hielo (donde el agua se congela) salen planetas pequeños y rocosos; fuera, gigantes de gas y hielo. Es la razón de que en el Sistema Solar los rocosos estén dentro y los gigantes fuera, y el juego la reproduce sin explicarla.

Para que no salgan todos los sistemas iguales, la formación tiene azar con semilla: la escala del sistema (más apretado o más abierto), dos planetas más o menos, composiciones que varían, a veces un júpiter caliente pegado a la estrella (8 %) o un rocoso helado más allá de la línea de hielo (25 %), y lunas y anillos desde que nacen. El gas que el jugador sembró con un elemento concreto llega seguro a los planetas.

**Zonas de temperatura.** La zona templada (donde puede haber agua líquida) está a una distancia que depende del brillo de la estrella: a la raíz cuadrada del brillo, en unidades astronómicas. Para el Sol es 1 UA; para una enana roja de 0,2 soles, unas 0,06 UA (pegada a la estrella, bajo sus fogonazos); para una gigante azul de 10 soles, unas 56 UA (lejos, y la estrella muere en 30 millones de años). La zona se dibuja como un anillo verde al hacer zoom en el sistema, y cambia cuando la estrella envejece: al hincharse en gigante roja, el anillo se aleja y los planetas que eran templados se tuestan.

| Tipo de planeta | Condición | Aspecto | ¿Vida posible? |
| --- | --- | --- | --- |
| Rocoso | Dentro de la línea de hielo, con silicio, hierro y magnesio en el gas | Gris o marrón | Sí, si está en zona templada y tiene agua |
| Oceánico | Rocoso en zona templada con hidrógeno y oxígeno abundantes | Azul con nubes | Sí, el mejor candidato |
| Mundo de lava | Rocoso demasiado cerca de la estrella | Rojo con grietas brillantes | No |
| Bola de nieve | Rocoso demasiado lejos | Blanco azulado | No, salvo que la estrella se hinche y lo deshiele |
| Planeta de hierro | Mucho hierro y poco silicio (gas de supernova Ia) | Gris metálico, pequeño y denso | No |
| Planeta de carbono | Más carbono que oxígeno en el gas | Negro con brillos (diamante) | No |
| Gigante gaseoso | Fuera de la línea de hielo, estrella con mucho gas sobrante | Franjas naranjas | No, pero protege a los interiores de cometas |
| Gigante helado | Muy lejos, gas frío con agua, metano y amoniaco | Azul verdoso | No |

**Vista de sistema.** La estrella con sus planetas en órbita (escala logarítmica, para que quepan los cercanos y los lejanos), la zona templada, sus datos siempre a la izquierda y, con pellizco o rueda, zoom que acerca las órbitas y agranda los planetas. Las compañeras de un sistema múltiple bailan con ella y, al tocar los datos del sistema, se abre su ficha: estrellas, separación de la pareja, si se pasan gas, novas y la barra de cada enana blanca hacia la supernova Ia. Un planeta en peligro lleva un anillo rojo.

**Ficha del planeta.** Tres pestañas. Ficha: nombre (editable), tipo, distancia a la estrella, temperatura media, composición en cinco barras (hierro, roca, agua, gases, carbono), cada elemento presente como casilla que al tocarla dice su nombre (los sembrados, marcados), y un mini mapa de su superficie. Historia: lo que le ha pasado, con su año («deshelado en el año 4.100 millones», «una plaga», «conquistado por los Zorlak»). Vida: la población, las civilizaciones con su bandera y su retrato, el reparto de tierra, mar y biomas, desde cuándo hay vida y de dónde vino, y una gráfica pequeña de la población en el tiempo.

**Lo que el dios puede hacerle a un planeta.** Empujarlo a otra órbita o expulsarlo del sistema (planeta errante, que vaga por el mapa y otra estrella puede capturar), chocarlo con otro, lanzarle un cometa de agua (sube la barra de agua) o un asteroide de un elemento concreto (viajan un segundo y medio y su efecto llega al chocar), tirarlo al agujero negro más cercano y borrarlo. Los choques se ven: el planeta lanzado viaja hasta el otro, hay un destello y luego el desenlace, y lo que sale depende de los dos planetas y de la fuerza del golpe (cuanto más lejos se lanza, más fuerte llega):

| Choque | Golpe | Resultado |
| --- | --- | --- |
| Rocoso con rocoso | Suave | Se juntan en un planeta más grande |
| Rocoso con rocoso | Medio | Sale una luna y el planeta queda fundido (océano de magma) unos millones de años: nada sobrevive |
| Rocoso con rocoso | Brutal | Se rompen los dos y queda un cinturón de asteroides |
| Bola de nieve con rocoso | Suave o medio | El rocoso gana el agua de varios cometas |
| Rocoso contra gigante | Brutal | El rocoso se rompe y el gigante gana anillos |
| Rocoso con rocoso | Fuerte | El golpe arranca la roca: queda un planeta de hierro, fundido (como se cree de Mercurio) |
| Gigante con gigante | Suave a fuerte | Se funden en un gigante mayor, con las lunas y los anillos de los dos |
| Gigante con gigante | Brutal | Nace una enana marrón que gira lejos con la estrella, como compañera |
| Cualquiera | Brutal y rasante | El más pequeño sale despedido y se convierte en planeta errante |
| Cualquier otro con un gigante | — | El gigante se lo traga y gana sus metales |

Si en un choque se rompe un planeta con vida, sus restos pueden llevar microbios a otro planeta habitable del mismo sistema.

Las órbitas son circulares y estables por diseño: los planetas no se calculan con gravedad real, giran alrededor de su estrella a velocidad fija, lo que mantiene la simulación barata y evita que el sistema se desmonte solo.

## 7. Vida y civilizaciones

La vida aparece sola cuando un planeta cumple cinco condiciones durante 500 millones de años seguidos, y a partir de ahí avanza por etapas cuyo ritmo depende de los elementos que tenga a mano. Es la parte WorldBox del juego: el dios prepara, observa y, si quiere, interviene.

**Las cinco condiciones**

1. Planeta rocoso u oceánico en la zona templada.
2. Agua: hidrógeno y oxígeno en el gas del que nació (o un cometa de agua regalado).
3. CHNOPS: carbono, hidrógeno, nitrógeno, oxígeno, fósforo y azufre presentes en el planeta.
4. Estrella tranquila: sin fogonazos frecuentes y con más de 1.000 millones de años de luz por delante (una enana blanca que aún brilla también cuenta).
5. Sin catástrofes: ninguna supernova a menos de 3 celdas ni estallido de rayos gamma durante ese tiempo.

De aquí salen dos lecciones sin palabras: junto a una gigante azul nunca hay vida porque la estrella muere antes (logro «Ícaro»), y junto a una enana roja casi nunca, porque la zona templada está bajo los fogonazos (logro «Lo imposible»). Las estrellas tipo Sol son el punto dulce, y el jugador llega solo a esa conclusión.

| Etapa | Requiere | Dura (millones de años) | Qué se ve en el planeta | Qué puede hacer |
| --- | --- | --- | --- | --- |
| Microbios | Las cinco condiciones | 1.500 | Un leve tinte verde en los océanos | Nada; puede extinguirse por fogonazo |
| Vida compleja | Oxígeno en la atmósfera (lo generan los microbios) | 1.000 | Continentes verdes, animales (icono) | Sobrevive a catástrofes menores |
| Tribus | Tiempo | 200 | Puntitos de fuego de noche | Nombre y bandera propios |
| Edad de los metales | Cobre y estaño, o hierro | 50 | Pequeñas ciudades | Crece la población |
| Industrial | Hierro y carbono | 20 | Humo, luces amarillas | Cambia el clima del planeta (sube 1 °C) |
| Electrónica | Silicio, cobre, oro o plata, y algún lantánido | 5 | Luces blancas, satélites | Detecta otras civilizaciones del mapa |
| Átomo | Uranio | 5 | Icono radiactivo | Fabrica los elementos 93 a 98; riesgo del 10 % de guerra nuclear |
| Espacial | Aluminio, titanio y platino | 20 | Naves saliendo del planeta | Coloniza planetas de su sistema, también hostiles (vive en cúpulas); sobrevive a una supernova cercana; huye a otro planeta si su estrella lo abrasa; fabrica el 99 a 106 |
| Interestelar | Todo lo anterior y 500 millones de años de estabilidad | Indefinida | Rutas de luz entre estrellas | Reclama sistemas a menos de 15 celdas; mueve su planeta a la zona templada si la estrella cambia; fabrica el 107 a 118 |

**Cuando falta un elemento.** Si el planeta no tiene uranio, la civilización se queda en Electrónica para siempre y la ficha lo dice: «atascada: falta uranio». El dios puede regalarle un asteroide con ese elemento (si existe ya en su universo) y verla despegar. Así la tabla periódica y las civilizaciones se necesitan mutuamente.

**Quién es cada civilización.** Al nacer recibe un nombre y una bandera (sílabas y colores de `data/names.json`), una personalidad (pacífica, expansiva o científica, que cambia sus ritmos de expansión, de laboratorio y su gusto por aliarse) y una raza de `data/races.json`: humanoides, reptilianos, insectoides, altos blancos o grises, más probable según el tipo y la temperatura del planeta. La raza tiene su clima: en él el clima no la mata y prefiere esos planetas para colonizar. Cada civilización tiene un retrato pixel art de 32 × 32 con rasgos al azar (cabeza, piel, ojos, pelo, altura), que se ve en su pestaña Vida, al tocar una ciudad, en la lista de Nombres y en el aviso de nacimiento.

**Expansión y conflicto.** Una civilización espacial coloniza los planetas de su sistema y una interestelar reclama otros sistemas a su alcance y los colorea con su bandera (cuando no hay planeta libre, puede asentarse en uno ya ocupado de un sistema ajeno). Cuando dos civilizaciones reclaman el mismo sistema hay guerra: gana la de etapa más alta y más sistemas, con un 20 % de sorpresa, y la perdedora pierde ese sistema o, si solo tenía uno, desaparece; sus pueblos pasan a la ganadora. Cada 100 millones de años una civilización tiene un 5 % de probabilidad de un colapso interno (plaga, guerra civil) que la baja una etapa. Dos civilizaciones que nacen en el mismo sistema (logro «Vecinos») se detectan en Electrónica y pueden aliarse o pelear.

**Varias civilizaciones en un planeta.** Al llegar a Tribus pueden nacer dos o tres pueblos a la vez en el mismo planeta (30 %), y el pincel Tribu pone tantos como se quiera. Se reparten el mapa con fronteras y, tras 50 millones de años de convivir, se alían o pelean por el planeta.

**Guerra nuclear.** En la etapa Átomo una civilización tiene un 10 % de probabilidad de destruirse: donde estaban sus ciudades quedan cráteres que brillan, la escena se tiñe de verde y solo sobreviven los microbios. La radiación dura 300 millones de años, y mientras dura la vida no avanza ni aparece, no se siembra ni se coloniza.

**Huir de la muerte de la estrella.** Cuando una estrella se hincha en gigante roja, los planetas templados se tuestan. Una civilización interestelar mueve su planeta a la nueva zona templada (logro «Éxodo»; y acercarlo a una enana blanca, «Sol de segunda mano»). Una espacial se muda a otro planeta de su sistema que no abrase y pierde entre el 25 y el 60 % de su gente («Mudanza a la desesperada»). Sin refugio, o por encima de 800 K, donde ni las cúpulas aguantan, el calor la mata.

**Otras formas de que llegue la vida.** Panspermia: un cometa puede llevar microbios de un planeta con vida a otro habitable a menos de 12 celdas. Los restos de un planeta con vida roto en un choque pueden sembrar otro del mismo sistema («Arca de piedra»). Y el dios puede ponerla a mano con Sembrar vida o con los pinceles de vida de la superficie.

**La superficie del planeta.** Desde la ficha de un planeta (o con doble toque en la vista de sistema) se entra en su superficie: un mapa de 192 × 96 casillas que da la vuelta, con tres zooms, que también se puede ver como un globo que gira. Los continentes y mares se generan al azar pero son siempre iguales para ese planeta. Cuánto mar hay lo decide su barra de agua; qué crece en cada casilla, su temperatura, su altura y su latitud (biomas de `data/surface.json`). Los gigantes se ven como bandas de nubes que se mueven, sin pinceles.

- **Relieve.** Cuatro niveles: mar profundo, costa, llano y montaña. La montaña frena a la vida y separa fronteras, no admite ciudades ni campos, y los caminos la rodean; el mar profundo no tiene peces ni puertos.
- **Ríos.** Nacen en las montañas y bajan por lo más bajo hasta el mar. Las ciudades buscan su orilla y los campos los siguen.
- **Tiempo.** Nubes que cruzan el mapa (más cuanta más agua tiene el planeta, estiradas y en franjas por latitud) y estaciones en las que los casquetes crecen en un hemisferio y menguan en el otro. Solo se ven: la vida usa la temperatura media.
- **Día y noche.** La línea de la noche avanza, y de noche se encienden las luces de las ciudades.
- **La vida se ve extenderse.** Un tinte verde con brillo en el mar con los microbios, y bancos de peces y ballenas con la vida compleja; pastos y bosques con textura, manadas y aves en tierra. Desde Tribus, ciudades que crecen con la etapa (de choza a metrópolis), con campos, caminos, puertos y barcos, luces de noche, humo en la era industrial y naves que despegan en la espacial. Las fronteras llevan el color de la bandera de cada civilización y tocar cualquier cosa dice qué es.
- **Población.** Un contador junto al nombre del planeta: los seres inteligentes (ciudades × habitantes de su etapa, de 3.000 por ciudad en Tribus a 300 millones en Interestelar), o si no los animales. Sube y baja contando, y una caída brusca sale en rojo.
- **Cambios bruscos.** Una catástrofe se ve: ruinas que arden, el mapa de antes fundiéndose con el nuevo, un destello y una sacudida, y un aviso con la entrada nueva de la historia. Una supernova cercana o un rayo gamma dejan el mapa marrón y vacío durante 100 millones de años.

Dentro de la superficie la barra de poderes cambia a una pestaña propia, como el lápiz de terreno de WorldBox:

| Herramienta | Qué hace | Efecto en el resto del juego |
| --- | --- | --- |
| Mover | Arrastra el mapa (o gira el globo) | Ninguno |
| Subir / Hundir | Sube o baja un nivel de relieve: mar profundo → costa → llano → montaña | Cambia la barra de agua y con ella el tipo del planeta (rocoso u oceánico); dejar sin tierra a una civilización la ahoga |
| Bosque, Desierto, Hielo | Pinta un bioma | El bosque da sitio a la vida compleja; el desierto y el hielo se lo quitan |
| Volcán | Levanta una montaña humeante | Añade algo de roca y gases al planeta |
| Microbios, Animales, Tribu | Pone vida en una casilla | Las mismas reglas que Sembrar vida: sin agua, CHNOPS o elementos no hay atajos |
| Meteorito (logro «Cinturón») | Cráteres en un radio de 5 casillas | Destruye ciudades y bosques; sin civilización, la mitad de las veces devuelve la vida compleja a microbios |
| Plaga (logro «Chimeneas») | Vacía de ciudades una zona durante 50 millones de años | Puede hacer bajar una etapa a la civilización |
| Sequía (logro «Jardín») | Lo verde de la zona pasa a desierto | Quita sitio a la vida compleja y a los campos |

Una civilización que pierde la mitad de sus ciudades por un desastre baja una etapa. Con el pincel Tribu aparece una fila para elegir su personalidad (al azar, pacífica, expansiva o científica). Mientras se pinta, las nubes se ven tenues.

La superficie es una forma de ver y tocar el planeta, no un mundo aparte: todo lo que se pinta se traduce en los mismos números que usa el resto de la simulación, y un planeta que nadie mira no gasta nada.

**El diario del dios.** Una pantalla lista los acontecimientos con su año: nacimientos y muertes de estrellas, primeros elementos, primera vida, cada cambio de etapa, colonias, guerras y extinciones, con los nombres de las estrellas, planetas y civilizaciones implicadas (los textos son plantillas del diseñador en `data/journal.json`). Tocar una entrada lleva a lo más concreto que siga existiendo: la ficha del planeta en su sistema, la vista del sistema, la estrella o el punto del mapa. La pestaña Nombres recoge todo lo que tiene nombre, con su retrato o su bandera y el año en que desapareció. Es la crónica de la partida y lo que el jugador enseña a los demás.

## 8. Poderes del dios

Los poderes viven en una barra inferior con seis pestañas (Crear, Mover, Energía, Destruir, Vida e Info), como en WorldBox. Los básicos son gratis desde el principio y bastan para completar el ciclo estelar; el resto se gana con logros (sección 10) o al subir de rango (sección 11), lo que ocurra antes, para que nadie se quede atascado. Los poderes se usan en tiempo real, también con el juego en pausa. Mientras no lleguen los rangos (fase 6), los poderes que solo se ganarían con un rango son gratis.

| Poder | Pestaña | Qué hace | Cómo se consigue |
| --- | --- | --- | --- |
| Pincel | Crear | Pinta hidrógeno; con tres tamaños de pincel | Gratis |
| Borrar | Crear | Quita gas de una zona | Gratis |
| Comprimir | Crear | Junta el gas bajo el dedo en una protoestrella que se enciende al soltar si pasa de 0,08 soles; sobre una estrella, la alimenta | Gratis |
| Sembrar | Crear | Añade al gas un elemento ya forjado en este universo; la nube lo recuerda y pasa a las estrellas y planetas que nazcan de ella | Gratis (solo los ya conseguidos) |
| Empujar | Mover | Da un impulso a un cuerpo en la dirección del gesto; sobre un planeta, lo cambia de órbita o lo lanza contra otro | Logro «Hágase la luz» |
| Atraer | Mover | Toca dos cuerpos y se juntan hasta chocar | Logro «Dos en uno» o rango Forjador |
| Órbita | Mover | Toca dos estrellas: la más ligera gira alrededor de la más pesada. Enseña los dos alcances (cerrada, que se pasan gas, y lejana) | Rango Arquitecto (hoy, gratis) |
| Cometa | Mover | Lanza un cometa de hielo a un planeta (sube su agua) | Logro «Agua» o rango Arquitecto |
| Encender | Energía | Enciende una enana marrón como enana roja (gasta el doble de gas) | Logro «Casi, casi» |
| Calentar y Enfriar | Energía | Sube o baja la temperatura de un planeta un escalón | Rango Arquitecto (hoy, gratis) |
| Supernova | Destruir | Hace explotar ya una estrella de más de 8 soles | Logro «Bum» |
| Agujero | Destruir | Suelta un agujero negro de 10 soles donde toques | Logro «Oscuridad» |
| Al agujero | Destruir | Tira un planeta al agujero negro más cercano | Gratis |
| Rayos gamma | Destruir | Arrastra para lanzar un rayo en línea recta que esteriliza los planetas que cruza | Rango Dios de las estrellas (hoy, gratis) |
| Borrar cuerpo | Destruir | Quita una estrella (se deshace en gas con su composición), un agujero negro (se evapora) o un planeta; los planetas que se quedan sin estrella salen despedidos | Gratis |
| Asteroide | Vida | Lanza a un planeta un asteroide con el elemento elegido | Logro «Roca firme» |
| Sembrar vida | Vida | Pone microbios en un planeta que cumpla las condiciones (si no las cumple, mueren) | Logro «Caldo primordial» |
| Bendecir | Vida | La civilización avanza una etapa si tiene los elementos | Logro «Entre las estrellas» o rango Jardinero |
| Maldecir | Vida | La civilización baja una etapa | Rango Jardinero (hoy, gratis) |
| Plaga | Vida | La civilización pierde la mitad de sus sistemas | Logro «Imperio» |
| Ficha | Info | Ficha de cualquier cosa que toques: celda de gas, estrella, planeta, civilización | Gratis |
| Lupa | Info | Entra en un sistema y ve sus planetas (también con doble toque en la estrella) | Gratis |
| Nombrar | Info | Pone nombre a estrellas y, tras «Bautizo», a planetas y civilizaciones | Gratis |

El tiempo (pausa y velocidades) no es un poder: va en los botones de arriba. Dentro de la superficie, la barra cambia a los pinceles de terreno, vida y desastres (sección 7).

Cada poder tiene una frase de ayuda de una línea, escrita por el diseñador, que dice qué fenómeno real es («Un estallido de rayos gamma es lo que sale disparado cuando una estrella muy masiva colapsa»). Los poderes destructivos preguntan antes de borrar una civilización interestelar, una sola vez por partida.

## 9. Leyes del universo

*Llega con la fase 6.* Los valores de partida ya están en `rules.json` (`laws`), pero aún no hay pantalla para cambiarlos.

Las leyes son deslizadores e interruptores que cambian las constantes del universo antes o durante la partida, el equivalente a las leyes del mundo de WorldBox. Son la herramienta de experimentación más potente del juego: la pregunta «¿qué pasaría si la gravedad fuera el doble?» se responde moviendo un dedo y esperando mil millones de años.

| Ley | Rango (normal = 1) | Qué cambia | Lo que se ve al moverla |
| --- | --- | --- | --- |
| Gravedad | 0,5 a 2 | Fuerza con que el gas cae y los cuerpos se atraen; la masa mínima para encender una estrella | Al doble, las estrellas se encienden con la mitad de gas, queman más rápido y mueren antes; a la vida casi no le da tiempo |
| Fuerza de la fusión | 0 a 2 | Cuánta energía da fusionar; a 0 nada se enciende | A 0 el universo es oscuro y frío; a 2 las estrellas brillan más y la zona templada se aleja |
| Ritmo de las estrellas | 0,5 a 3 | Multiplica la velocidad de todas las vidas estelares | A 3 todo el ciclo cabe en una sesión corta, pero la vida no llega a aparecer |
| Facilidad de la vida | 0 a 2 | Tiempo que tardan en cumplirse las etapas de la vida; a 0 no hay vida | A 2 el universo se llena de civilizaciones y de guerras |
| Metalicidad inicial | 0 a 1 | Cuánto hay en el gas de partida además de hidrógeno y helio | A 0 es el universo primordial: hay que fabricarlo todo; a 1 el gas ya es como el de nuestro barrio y salen planetas desde la primera estrella |
| Tamaño del mapa | 64 × 48, 96 × 64 o 128 × 96 celdas (desde la fase 8, pequeño, mediano, grande o infinito) | Cuántas estrellas caben | El grande admite más civilizaciones a la vez, a costa de rendimiento en móviles viejos |

**Interruptores**

- Supernovas peligrosas: si está apagado, una supernova cercana no extingue la vida. Pensado para partidas de «jardín».
- Civilizaciones: apagado, la vida se queda en animales y el juego es solo astronomía y química.
- Desintegración radiactiva: apagado, no aparecen los elementos por desintegración (más sencillo para empezar).
- Modo caos: cada 100 millones de años un evento aleatorio (estrella errante, agujero negro vagabundo, cometa gigante). Para quien quiere ver el mundo arder.

**Regla de honestidad.** Los logros conseguidos con las leyes alteradas se marcan con un asterisco en la lista, salvo los de la categoría Científico loco, que precisamente piden alterarlas. Así el jugador puede hacer trampas para divertirse sin que la colección «de verdad» pierda valor.

## 10. Logros

Hay 116 logros en ocho categorías (102 ya en el juego, de la A a la F, y 14 que llegan con la fase 6), y son el hilo que da objetivo a la partida: cada uno nombra un fenómeno real, se consigue haciendo algo concreto y da puntos (1 a 5) que suben el rango del dios y desbloquean poderes. La pantalla principal muestra siempre las tres «misiones» más cercanas con una pista; los marcados como ocultos aparecen como «???» hasta conseguirlos. La columna «Lo que enseña» no se muestra en el juego hasta que el logro está conseguido: entonces aparece como texto de la medalla.

Las tablas A a F copian `data/achievements.json`, que es la fuente de verdad: si el diseñador cambia un logro allí, esta lista se actualiza después. Los marcados «(pendiente)» están diseñados pero aún no están en el juego.

**A. Primeras luces** (tutorial sin tutorial)

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| Hágase la luz | Enciende tu primera estrella | Hace falta una masa mínima para que empiece la fusión | 1 · poder Empujar |
| Casi, casi | Crea una enana marrón | Con menos de 0,08 soles hay calor, pero no fusión | 1 · poder Encender a la fuerza |
| Pequeña pero matona | Crea una enana roja | Las estrellas pequeñas gastan despacio y viven muchísimo | 1 |
| Como en casa | Una estrella de entre 0,9 y 1,1 soles | Nuestro Sol es una estrella mediana y tranquila | 1 |
| Gigante azul | Una estrella de más de 8 soles | Más masa, más calor (azul) y menos vida | 1 |
| Paciencia cósmica | Deja pasar 1.000 millones de años | El universo trabaja a escalas que no vemos | 1 |
| Bautizo | Pon nombre a una estrella | Las estrellas con nombre se recuerdan | 1 · nombrar planetas y civilizaciones |
| Familia numerosa | Diez estrellas vivas a la vez | Las estrellas nacen en grupos (cúmulos) | 1 |

**B. Forjador** (el ciclo de vida y las estrellas múltiples)

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| Cenizas | Tu primera estrella muere | Las estrellas mueren cuando se les acaba el combustible | 1 |
| Flor cósmica | Una nebulosa planetaria | Las estrellas medianas sueltan sus capas en una nube de colores | 1 · paleta de nebulosas extra |
| Diamante en bruto | Una enana blanca | Un núcleo de carbono y oxígeno del tamaño de la Tierra | 1 |
| Corazón de hierro | Toca una estrella masiva mientras parpadea en blanco | Fusionar hierro no da energía: es el principio del fin | 2 |
| Bum | Tu primera supernova | La explosión fabrica y esparce elementos | 2 · poder Provocar supernova |
| Faro | Una estrella de neutrones | Una cucharadita de su materia pesa como una montaña | 1 |
| Oscuridad | Un agujero negro por colapso | Por encima de unos 25 soles nada escapa, ni la luz | 2 · poder Agujero negro |
| Glotona | Alimenta una enana blanca hasta que explote | Límite de Chandrasekhar: 1,4 soles | 2 |
| Choque de titanes | Dos estrellas de neutrones chocan | Así se fabricó casi todo el oro del universo | 3 · escenario Cementerio |
| Dos en uno | Fusiona dos estrellas vivas y cambia su destino | La masa decide el final | 2 · poder Atraer |
| Tercera generación | Una estrella nacida de gas enriquecido por dos generaciones | Nuestro Sol es de tercera generación | 2 |
| Ondas (oculto) | Dos agujeros negros se fusionan | Las fusiones producen ondas gravitatorias | 2 |
| Espagueti (oculto) | Lanza una estrella a un agujero negro | Las mareas del agujero la estiran y la desgarran | 1 |
| Caníbal | Una estrella le roba gas a su compañera | En los sistemas dobles la materia cambia de dueño | 1 |
| Bailando juntas | Forma una estrella doble | Casi la mitad de las estrellas como el Sol tienen pareja | 1 |
| Tres son multitud | Un sistema de tres estrellas | Alfa Centauri, la más cercana, son tres estrellas | 2 |
| Cinco soles | Un sistema de cinco estrellas | Hay sistemas reales de seis y hasta siete estrellas | 3 |
| Vampira estelar | Una estrella le roba gas a su pareja | Las gigantes sueltan sus capas y la compañera se las queda | 2 |
| Nova repetida | Tres novas de la misma enana blanca | Una nova no destruye la estrella: puede repetirse muchas veces | 2 |
| Estrella fugitiva | Una supernova lanza lejos a su compañera | Las estrellas fugitivas cruzan la galaxia a toda velocidad | 2 |
| Cuenta atrás de oro | Dos estrellas de neutrones en pareja acaban en kilonova | Se acercan en espiral perdiendo energía en ondas gravitatorias | 3 |

**C. Coleccionista** (la tabla periódica)

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| CHON | Consigue carbono, nitrógeno y oxígeno | Los ladrillos de la vida los hacen estrellas como el Sol | 1 |
| Edad del Bronce | Consigue cobre y estaño | Juntos hacen bronce, la primera aleación de la humanidad | 1 |
| Edad del Hierro | Consigue hierro | El último elemento que una estrella fabrica en vida | 1 |
| Fiebre del oro | Consigue oro | Solo sale de una kilonova | 3 · cursor dorado |
| Hasta el hierro | Consigue 26 elementos | Todo lo que una estrella hace viva | 1 |
| Mitad de la tabla | Consigue 59 elementos |  | 2 |
| La fila de arriba | Consigue litio, berilio y boro | Se hacen en el espacio, por rayos cósmicos, no en estrellas | 2 |
| Fugaz (oculto) | Toca el tecnecio mientras parpadea en una gigante roja | No tiene isótopos estables: desaparece solo | 3 |
| Radiactivo | Radio, radón, polonio, francio y astato por desintegración | El uranio se convierte poco a poco en otros elementos | 2 |
| Tierras raras | Consigue los 15 lantánidos | Están en los imanes y las pantallas de los móviles | 2 |
| Muy nobles | Los seis gases nobles naturales | No reaccionan con casi nada | 2 |
| Todo lo natural | Consigue 92 elementos | Los que existen sin laboratorio | 3 |
| Hecho por manos | Primer elemento sintético (93 o más) de una civilización | Más allá del uranio no existe nada en la naturaleza | 3 |
| Oganesón | Consigue el elemento 118 | Es el último elemento de la tabla: dura menos de una milésima de segundo | 3 |

**D. Arquitecto de mundos** (planetas, choques y superficie)

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| Polvo de estrellas | Tu primer planeta | Los planetas se hacen con los restos de estrellas muertas | 1 |
| Roca firme | Un planeta rocoso | Hace falta silicio, hierro y magnesio en el gas | 1 · poder Asteroide de regalo |
| Rey de los planetas | Un gigante gaseoso | Lejos de la estrella el gas frío se junta en bolas enormes | 1 |
| Ricitos de oro | Un planeta en la zona templada | Ni muy cerca ni muy lejos | 1 |
| Agua | Un planeta con océanos | Hidrógeno más oxígeno a la temperatura justa | 2 · poder Cometa |
| Infierno | Un mundo de lava | Demasiado cerca de la estrella | 1 |
| Bola de nieve | Un mundo helado | Demasiado lejos | 1 |
| Deshielo | Una bola de nieve se funde cuando su estrella se hincha | La zona templada se mueve con la edad de la estrella | 2 |
| Diamante (oculto) | Un planeta de carbono | Con más carbono que oxígeno, la roca es diamante | 2 |
| Corazón de metal | Un planeta de hierro | Como Mercurio, casi todo núcleo | 1 |
| Sistema completo | Un sistema con 8 planetas |  | 2 |
| Vagabundo | Expulsa un planeta de su sistema | Hay planetas errantes vagando entre las estrellas | 1 |
| Luna | Choca dos planetas rocosos y queda una luna | Así nació nuestra Luna | 2 |
| Bienvenido a casa | Una estrella captura un planeta errante | Hay planetas que vagan entre las estrellas sin sol propio | 2 |
| Cinturón | Rompe dos planetas rocosos en un choque brutal | Los cinturones de asteroides son restos de planetas que chocaron o no llegaron a formarse | 2 · pincel Meteorito |
| Saturno | Un gigante gana anillos | Los anillos de Saturno son restos de lunas rotas | 2 |
| Agua del cielo | Una bola de nieve choca con un planeta rocoso | Parte del agua de la Tierra pudo llegar con impactos de hielo | 1 |
| Gran fusión | Dos rocosos se juntan en un planeta más grande | Así crecen los planetas mientras se forman | 1 |
| Corazón de hierro desnudo | Un golpe fuerte deja un planeta de hierro | Se cree que Mercurio perdió su roca en un choque gigante | 2 |
| Carambola | Un golpe rasante lanza un planeta fuera del sistema | Muchos planetas errantes salieron despedidos así | 2 |
| Gigante de gigantes | Dos gigantes se funden en uno | Los gigantes jóvenes pueden chocar mientras se mueven por el disco | 2 |
| Una estrella de más (oculto) | Dos gigantes chocan a lo bestia y nace una enana marrón | Con unas 13 veces la masa de Júpiter, un gigante empieza a brillar un poco | 3 |
| Pangea | Toda la tierra de un planeta en un solo continente | Hace 300 millones de años casi toda la tierra de la Tierra formaba un solo continente | 2 |
| Archipiélago | Un planeta con diez islas o más | Las islas separadas hacen que la vida evolucione por caminos distintos | 2 |

**E. Jardinero de la vida**

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| Caldo primordial | Aparece la primera vida | Agua, CHNOPS, una estrella tranquila y mucho tiempo | 3 · poder Sembrar vida |
| Lo imposible | Vida junto a una enana roja | Posible, pero los fogonazos lo ponen muy difícil | 3 |
| Respira | Un planeta gana oxígeno en la atmósfera gracias a sus microbios | El oxígeno de la Tierra lo fabricó la vida | 2 |
| Tribu | Tu primera civilización | Las civilizaciones tienen nombre y bandera | 1 |
| Herreros | Una civilización llega a la Edad de los metales | Sin cobre o hierro no hay herramientas | 1 |
| Chimeneas | Etapa Industrial | Hierro y carbón | 1 · pincel Plaga |
| Átomo | Etapa Átomo | Sin uranio no hay energía nuclear | 2 |
| Despegue | Etapa Espacial | Aluminio y titanio para las naves | 2 |
| Entre las estrellas | Etapa Interestelar | Para viajar entre estrellas hace falta tiempo sin desastres | 3 · poder Bendecir |
| Regalo de los dioses | Desatasca una civilización regalándole el elemento que le faltaba | Sin el elemento no hay tecnología | 2 |
| Jardín | Cinco planetas con vida a la vez | La vida aparece donde se dan las condiciones | 3 · pincel Sequía |
| Ícaro | Intenta vida junto a una estrella de más de 8 soles y mira cómo muere antes | Las estrellas grandes no dan tiempo | 1 |
| Panspermia (oculto) | Un cometa lleva vida de un planeta a otro | Hipótesis real sobre cómo viaja la vida | 2 |
| Vecinos | Dos civilizaciones independientes en el mismo sistema | Si nacen cerca, acabarán encontrándose | 2 |
| Imperio | Una civilización con 10 sistemas | Cuantos más sistemas, más difícil de borrar | 2 · poder Plaga |
| Colonos de las estrellas | Una civilización con más de 5 sistemas colonizados | Cada colonia es un punto de partida hacia la siguiente estrella | 2 |
| Guerra de las galaxias | Primera guerra interestelar | Gana la más avanzada... casi siempre | 2 |
| Supervivientes | Una civilización sobrevive a una supernova cercana por estar ya en el espacio | Vivir en un solo planeta es arriesgado | 3 |
| Doble atardecer | Aparece la vida en un planeta con dos soles | Con dos soles el clima cambia más, y a la vida le cuesta más | 3 |
| Éxodo | Una civilización interestelar aleja su planeta de una gigante roja | Al hincharse, una gigante roja abrasa los planetas que antes eran templados | 3 |
| Sol de segunda mano | Una civilización acerca su planeta al calor de una enana blanca | Una enana blanca se enfría durante miles de millones de años: su zona templada se va acercando | 3 |
| Mudanza a la desesperada | Una civilización espacial huye a otro planeta de su sistema cuando la gigante roja abrasa el suyo | Los planetas exteriores se calientan cuando la estrella se hincha | 2 |
| Calor prestado (oculto) | Aparece la vida junto a una enana blanca | Una estrella muerta puede seguir dando luz durante miles de millones de años | 3 |
| Arca de piedra (oculto) | Los restos de un planeta con vida siembran otro | La vida podría viajar dentro de rocas lanzadas por un choque | 2 |
| Primera ciudad | Funda una tribu con tus propias manos | Las primeras ciudades nacieron junto a tierras que daban cosecha | 1 |
| Arquitecto de continentes | Sube tierra en un planeta que no tenía y que acabe teniendo una civilización | Sin tierra firme no hay fuego, ni metales, ni ciudades | 3 |

**F. Dios caótico** (destrucción)

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| Fin del mundo | Destruye un planeta con civilización |  | 1 |
| Esterilizador | Un estallido de rayos gamma acaba con la vida de un planeta | Los estallidos son el fenómeno más energético del universo | 1 |
| Agujero errante | Un agujero negro se traga un sistema entero |  | 2 |
| Billar cósmico | Un choque en cadena de tres cuerpos |  | 2 |
| Extinción | Una supernova cercana acaba con la vida de un planeta | La vida depende de su barrio | 2 |
| Apocalipsis | Borra una civilización interestelar |  | 3 |
| Silencio (oculto) | Universo sin ninguna estrella viva tras haber tenido 20 | Todo acaba apagándose | 2 |
| Por fin en el pasto | Elimina a todos los insectos de un planeta, por los medios que sean | Sin bichos se está más tranquilo... pero el planeta queda vacío | 2 |
| Como los dinosaurios | Un meteorito acaba con la vida compleja de un planeta | Hace 66 millones de años un asteroide acabó con los dinosaurios | 2 |
| Demolición (pendiente) | Tres planetas destruidos en menos de un millón de años |  | 1 |

**G. Científico loco** (leyes del universo; llegan con la fase 6)

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| Gravedad doble | 1.000 millones de años con gravedad al doble | Las estrellas se encienden antes y mueren antes | 2 |
| Universo perezoso | Enciende una estrella con gravedad a la mitad | Hace falta mucho más gas | 1 |
| Universo oscuro | 1.000 millones de años con la fusión a cero | Sin fusión no hay luz ni elementos | 1 |
| Ajuste fino | Consigue vida con alguna ley alterada | El universo parece ajustado para la vida, y por poco | 3 |
| Primordial | CHON con metalicidad inicial a cero | Todo salió del hidrógeno | 2 |
| Modo caos | 1.000 millones de años en Modo caos con una civilización viva al final |  | 2 |

**H. Retos y comunidad** (llegan con la fase 6)

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| Alquimista veloz | Oro antes del año 3.000 millones | Hay que planear: dos masivas, dos neutrones, un choque | 3 |
| Ahorrador | CHON con una sola estrella |  | 2 |
| El de verdad | Recrea el Sistema Solar: un sol, cuatro rocosos dentro y cuatro gigantes fuera |  | 3 · escenario Barrio del Sol |
| Arquitecto | Comparte un escenario con su código |  | 1 |
| Fan | Juega un escenario de otra persona |  | 1 |
| Cronista | Lee 30 fichas de elementos |  | 1 |
| Maestro de retos | Completa los cinco retos incluidos |  | 3 |

Los puntos suman 214 en total: 188 en los logros que ya están en el juego y 26 en los pendientes. Los logros que quedan vacíos en «Lo que enseña» son de pura diversión, y está bien que los haya: no todo tiene que ser lección.

## 11. Rangos, puntos y desbloqueos

Los 214 puntos de logro suben al dios por seis rangos, y cada rango desbloquea poderes aunque el jugador no haya conseguido el logro concreto que los da. La regla es «el logro o el rango, lo que llegue antes», para que un objetivo difícil nunca bloquee el resto del juego.

*Llega con la fase 6.* Hasta entonces, los poderes que solo daría un rango son gratis. Los umbrales de la tabla se pensaron para 154 puntos y hay que revisarlos ahora que hay 214.

| Rango | Puntos | Título en pantalla | Desbloquea |
| --- | --- | --- | --- |
| Chispa | 0 | Chispa | Los seis poderes básicos y Sembrar elemento |
| Forjador | 15 | Forjador de estrellas | Atraer, Provocar supernova, escenario Guardería |
| Arquitecto | 40 | Arquitecto de mundos | Poner en órbita, Cometa, Calentar y enfriar, escenario Cementerio |
| Jardinero | 70 | Jardinero de la vida | Sembrar vida, Bendecir, Maldecir, interruptor Supernovas peligrosas |
| Dios de las estrellas | 105 | Dios de las estrellas | Estallido de rayos gamma, Modo caos, mapa grande |
| Forjador Supremo | Tabla completa (118) | Forjador Supremo | Universo dorado, créditos del juego con el nombre del jugador |

**Cómo se presentan los objetivos** (las misiones llegan con la fase 6). En la esquina superior derecha hay siempre tres misiones: los tres logros no conseguidos más cercanos a lo que el jugador está haciendo (si acaba de encender una gigante azul, aparecen «Bum», «Corazón de hierro» y «Faro»). Cada una muestra solo el nombre y la pista; al tocarla se ve la condición completa. Los ocultos no aparecen nunca en las misiones. Al conseguir un logro suena una campana, la medalla entra desde arriba con el texto de «Lo que enseña» y se queda 3 segundos, sin pausar el juego.

**Pantalla de logros.** Una pestaña por categoría, cada logro como medalla pixel art de 16 × 16 dibujada por el diseñador, con la fecha de partida en que se consiguió y, si aplica, el asterisco de leyes alteradas. Arriba, la barra de progreso al siguiente rango (fase 6). Al conseguir un logro, la medalla entra desde arriba con su texto.

## 12. Escenarios, retos y códigos para compartir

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

## 13. Controles, interfaz, estilo visual y sonido

El juego se juega con un dedo en un móvil en horizontal, con la misma disposición que WorldBox para que el diseñador se sienta en casa desde el primer minuto.

**Controles táctiles**

| Gesto | Qué hace |
| --- | --- |
| Un dedo arrastrando | Aplica el poder seleccionado (pintar gas, comprimir, empujar en la dirección del arrastre) |
| Toque corto sobre un cuerpo | Abre su ficha |
| Toque en un cuerpo y luego en otro | Con Atraer u Órbita, elige la pareja |
| Dos dedos | Mover el mapa y hacer zoom; en la vista de sistema, zoom de las órbitas |
| Doble toque en una estrella | Entra con la Lupa en su sistema |
| Doble toque en un planeta (en su sistema) | Entra en su superficie |
| Un dedo en la superficie, con Mover | Gira el mapa o el globo; arrastrar de borde a borde del globo da media vuelta |
| Teclado (en el ordenador) | Espacio pausa, `g` enciende el modo grilla, Escape cierra |
| Botón Atrás del móvil | Sale de la superficie o del sistema, o cierra la ficha, nunca cierra el juego sin preguntar |

**Disposición de la pantalla.** Abajo, la barra de poderes con pestañas por categoría y el poder activo resaltado. Arriba a la izquierda, el año del universo, los controles de tiempo y el botón del modo grilla. Arriba a la derecha, las tres misiones (fase 6). En el lateral derecho, los botones de tabla periódica, logros, diario y partida nueva (las leyes llegarán con la fase 6), y debajo la versión del juego. El mapa ocupa todo lo demás y nunca lo tapa un menú mientras el tiempo corre.

**Modo grilla.** Dibuja las celdas del mapa y los alcances de las reglas alrededor de cada cuerpo: la gravedad plena y dónde se apaga, la panspermia, la expansión interestelar, el peligro de supernova, la captura en pareja y la pareja cerrada que se pasa gas. Una leyenda enciende o apaga cada uno y marca con `*` los que quedan dentro de la gravedad. Con una estrella elegida, solo se ven los suyos.

**En la superficie.** Arriba a la izquierda, el nombre del planeta, su tipo, temperatura, mar y población. En la columna izquierda, Vida, Historia y Atrás; junto a Atrás, el zoom y Globo/Plano. Abajo, la barra de pinceles.

**Estilo visual.** Pixel art sobre fondo casi negro con un leve ruido de estrellas lejanas. El gas se dibuja como niebla pixelada cuyo color va del azul grisaceo (hidrógeno puro) al violeta y al dorado según la metalicidad, para que la riqueza del gas se vea sin abrir ninguna ficha. Las estrellas son círculos con halo cuyo color sigue la escala real de temperatura: granate, rojo, naranja, amarillo, blanco, azul, de menos a más masa. Las supernovas son el momento de lucirse: onda expansiva, destello blanco de un fotograma, partículas de colores por elemento (hierro gris, oro dorado) y vibración del móvil. La kilonova es dorada; el agujero negro, un disco negro con un anillo brillante que distorsiona el gas alrededor. Las civilizaciones son puntitos de luz en la cara nocturna del planeta y, en la vista de región, un pequeño anillo de color alrededor de su estrella. El texto usa una fuente pixel propia de 3 × 5.

**Sonido.** Un zumbido grave y continuo de fondo que sube de tono con la velocidad del tiempo. Encender una estrella hace un «whoomp» sordo; la supernova, un trueno largo con cola; la kilonova, una campanada; un elemento nuevo, un tintineo corto; una civilización que sube de etapa, tres notas ascendentes. Todo apagable por separado (música, efectos, vibración), y los efectos nunca tapan la campana de logro.

## 14. Plan de desarrollo por fases con Claude Code

Diez fases (la 4.5 se añadió por el camino), cada una pensada para un fin de semana y cada una termina con algo jugable en el móvil. El detalle de cada una, con sus tareas marcadas, está en `docs/PLAN.md`. El diseñador (el hijo) tiene trabajo real en todas: nunca espera a que «el juego esté hecho» para participar. Los logros se implementan en la fase en que existen sus mecánicas, así que el objetivo del jugador crece con el juego.

| Fase | Estado | Qué incluye | Jugable cuando | Logros que llegan | Tarea del diseñador | Tarea de programación (padre + Claude Code) |
| --- | --- | --- | --- | --- | --- | --- |
| 0. Preparación | Hecha | Repositorio, proyecto web vacío, este GDD en `docs/`, `CLAUDE.md` con las reglas resumidas | Se abre una pantalla negra en el móvil desde la red de casa | Ninguno | Elegir el nombre definitivo del juego y dibujar el icono | Crear el proyecto, publicar en GitHub Pages, probar en el móvil |
| 1. Chispa | Hecha | Pintar gas, comprimir, estrella por masa con color y tamaño, tiempo, fichas básicas | Se enciende una estrella y se ve de qué color sale | A (8) | Decidir los colores de las estrellas y probar cuánto gas «se siente bien» para encender | Mapa de gas, gravedad simple, render pixel, controles táctiles |
| 2. Forja | Hecha | Ciclo de vida completo, cinco finales, combos, nebulosas, tabla periódica, logros, sonido básico | La primera supernova ilumina el hierro | B (14), C parcial (10) | Escribir las fichas de los primeros 30 elementos y las medallas | Máquina de estados de la estrella, `elements.json`, sistema de logros |
| 3. Mundos | Hecha | Disco, planetas, tipos, zonas, Lupa, cometas y asteroides, radiactividad | Un planeta con agua en zona templada | D (13), C resto natural | Fichas de los elementos 31 a 92, diseño de los 8 tipos de planeta en pixel art | Sistema planetario, zonas por brillo, fichas de planeta |
| 4. Vida | Hecha | Vida, etapas, civilizaciones, expansión, guerras, poderes de vida, diario, elementos sintéticos | Una civilización llega al espacio | E (17), F (8), C sintéticos | Nombres y banderas de civilizaciones, textos del diario, fichas 93 a 118 | Máquina de estados de civilización, reclamaciones de sistemas, eventos |
| 4.5 Estrellas múltiples | Hecha | Estrellas que nacen partidas, Órbita, capturas, planetas con dos soles, paso de gas, novas, espiral y fugitivas | Una enana blanca roba gas a su pareja hasta la supernova Ia | 7 en B y 1 en E | Probar cuántas parejas se sienten bien | Sistemas sobre raíles, tabla de interacciones de pareja |
| 5. Superficie | Hecha | Entrar en un planeta: continentes, relieve, ríos, nubes y estaciones, globo, vida por casillas, ciudades y fronteras, razas con retrato, población y estadísticas, pinceles de terreno, poner vida, desastres | Una tribu puesta a mano llega a tener ciudades con luces | 10 en D, E y F | Biomas en `surface.json`, tiles de terreno y ciudades, nombres de ciudad | Generación con semilla, vista de superficie, pinceles con efecto en la simulación |
| 6. Leyes y retos | Siguiente | Deslizadores, interruptores, editor, códigos, retos, rangos, misiones | Un amigo abre un escenario con un código | G (6), H (7) | Diseñar los cinco retos y tres escenarios, probarlos con amigos | Formato `FE1-`, compresión, pantalla de retos, rangos |
| 7. Pulido | Pendiente | Sonido completo, vibración, icono de app, rendimiento, APK con Capacitor (ya hay una APK de prueba) | Se instala desde la pantalla de inicio y va fluido con 100 cuerpos | Ninguno nuevo | Grabar o elegir los sonidos, pulir medallas, revisar textos | Optimización, pruebas en móviles distintos, empaquetado |
| 8. Universo grande | Pendiente | Mundo por trozos, zoom de estrella a galaxia, minimapa, tamaños de mundo hasta el infinito | Dos cúmulos lejanos unidos por las rutas de una civilización | Ninguno nuevo | Tamaños de mundo, minimapa, aspecto de un cúmulo desde lejos | Gas por trozos, trozos dormidos, rejilla espacial, guardado por trozos |

**Cómo trabajar con Claude Code.** El flujo que funciona es una sesión corta por mecánica: el diseñador describe lo que quiere con sus palabras («cuando dos estrellas de neutrones chocan tiene que salir un destello dorado y aparecer el oro»), el padre lo traduce en una petición a Claude Code apuntando a la sección del GDD, se prueba en el móvil en el momento y se ajusta. Tres hábitos que ahorran tiempo: tener el GDD en `docs/GDD.md` y pedir a Claude Code que lo lea antes de cada mecánica; mantener los datos que escribe el diseñador (elementos, logros, escenarios) en archivos JSON separados del código, para que pueda editarlos sin tocar nada más; y pedir siempre pruebas automáticas de las reglas numéricas (masa a destino, vida de la estrella, zona templada), que son las que más se rompen al ajustar números.

**Qué puede hacer el diseñador sin programar.** Editar `elements.json` y `achievements.json` (textos, puntos, pistas), dibujar sprites de 8 × 8 y 16 × 16 en cualquier editor de pixel art (Piskel es gratis y va en el navegador), ajustar las constantes de `rules.json` (masas umbral, duraciones, probabilidades) y ver el efecto al recargar, y diseñar escenarios y retos desde el propio juego.

## 15. Stack técnico y arquitectura

Juego web en TypeScript con Canvas 2D, publicado como aplicación web instalable (PWA) en GitHub Pages: sin tiendas, sin certificados, sin coste, y cada cambio llega al móvil con recargar. Para instalarlo como app, Capacitor envuelve el mismo código sin reescribir nada: `npm run apk` ya deja una APK de prueba en `apk/`, que va siempre en horizontal.

| Pieza | Elección | Por qué |
| --- | --- | --- |
| Lenguaje y herramientas | TypeScript con Vite | Recarga instantánea, tipos que evitan errores tontos en las reglas, y es lo que Claude Code maneja mejor |
| Render | Canvas 2D a baja resolución (256 de alto y de 384 a 640 de ancho, según la pantalla) escalado con `image-rendering: pixelated`; fuente pixel propia de 3 × 5 con caché | Pixel art nítido y barato; PixiJS solo si el rendimiento lo pide en la fase 7 |
| Simulación | Paso de tiempo fijo (60 pasos de 1.000 años por segundo a ×1), independiente del dibujado; azar con semilla | Resultados iguales en cualquier móvil y pruebas reproducibles |
| Gas | Rejilla de 96 × 64 celdas, cada una con densidad y un vector de 8 grupos de elementos | Barato de simular y suficiente para colorear la metalicidad |
| Cuerpos | Lista de hasta 150 entidades (estrellas, restos, planetas, cometas) con masa, posición, velocidad, edad y estado | Gravedad entre todas las parejas cabe de sobra en ese tamaño |
| Planetas | Órbitas circulares a velocidad fija alrededor de su estrella, no gravedad real | Estables, baratas y nunca se desmontan solas |
| Estrellas múltiples | Sistemas sobre raíles: las estrellas giran alrededor del centro de masas y el sistema se mueve como un cuerpo | Estables y sin gravedad entre ellas |
| Superficie | Se genera con la semilla del mundo y el id del planeta; solo se guardan las casillas que pinta el jugador, y la vida en casillas sale del tiempo transcurrido | Cien planetas no cuestan nada y la partida no crece |
| Datos de diseño | Los archivos de `data/` (lista abajo) | El diseñador los edita sin tocar código |
| Guardado | `localStorage` con guardado automático cada 30 segundos; formato con versión (hoy la 13) y una migración por cada cambio, para que las partidas viejas sigan abriendo. Las ranuras y exportar la partida como código, en la fase 6 | Sin servidor |
| Pruebas | Vitest sobre las reglas puras y la simulación (más de 1.000 pruebas); toda regla numérica tiene la suya y nada se da por hecho sin la suite en verde | Son las que se rompen al ajustar números |
| Publicación | GitHub Pages con despliegue automático al hacer push; manifest y service worker para instalar en la pantalla de inicio | Gratis y un solo comando |

**Estructura del proyecto**

```
forja-de-estrellas/
  CLAUDE.md              reglas resumidas para Claude Code y notas del proyecto
  docs/GDD.md            este documento
  docs/PLAN.md           el plan por fases, con las tareas marcadas
  data/                  lo que edita el diseñador
    rules.json           todos los números de las reglas
    elements.json        118 fichas
    families.json        familias de la tabla periódica y sus colores
    sources.json         pistas y textos de «forjado por primera vez»
    stars.json           tipos y fases de estrella, con sus colores
    planets.json         tipos de planeta
    achievements.json    102 logros con condición, pista, puntos y recompensa
    journal.json         plantillas del diario
    names.json           sílabas de nombres y paleta de banderas
    races.json           razas, su clima y sus rasgos de retrato
    surface.json         biomas, sus colores y lo que tiene cada etapa en la superficie
    scenarios.json       escenarios y retos incluidos (fase 6)
  art/                   sprites y medallas en PNG
  android/               el proyecto de Capacitor para la APK
  src/
    sim/                 gas, gravedad, estrellas, planetas, vida, civilizaciones (sin dibujar nada)
    rules/               funciones puras: destino por masa, vida, zonas, nucleosíntesis, superficie
    achievements/        evaluación de condiciones sobre los eventos del diario
    journal/             el diario del dios y el índice de nombrados
    render/              canvas, pantallas, superficie, interfaz
    input/               gestos táctiles, poderes y pinceles
    save/                guardado con versión y migraciones
    share/               códigos FE1-, compresión (fase 6)
  tests/
```

**Dos decisiones que simplifican todo.** La simulación no sabe nada del dibujado: `sim/` produce un estado y una lista de eventos («supernova en (12, 40) de 14 soles»), y `render/` y `achievements/` solo leen eso. Y los logros no se comprueban con código especial para cada uno, sino como condiciones sobre el diario de eventos y el estado («existe evento kilonova», «número de elementos ≥ 59»), de modo que añadir un logro nuevo es añadir una línea en `achievements.json`. Lo mismo vale para el resto del contenido: cada destino de estrella, tipo de planeta, poder, pincel, catástrofe o cosa que se ve en la superficie es un módulo propio registrado en una tabla, así que añadir uno nunca obliga a tocar los que ya hay.

**Rendimiento objetivo.** 60 fotogramas por segundo con 100 cuerpos y 20 civilizaciones en un móvil de gama media de hace cuatro años. A ×1.000 la simulación puede correr varios pasos por fotograma; si no llega, baja la velocidad efectiva y lo muestra, antes que dar tirones.

## 16. Simplificaciones científicas y glosario

El juego es un modelo de juguete: las reglas son reales, los números están redondeados y algunos procesos se han reducido a una sola causa para que se puedan descubrir jugando. Conviene que el diseñador conozca las trampas, porque tarde o temprano alguien le preguntará.

| Lo que el juego simplifica | Lo que pasa de verdad |
| --- | --- |
| Cada elemento tiene una sola fábrica | Muchos elementos tienen varias fuentes; por ejemplo, parte del oro y del platino puede venir también de supernovas raras |
| Los umbrales de masa son números redondos (0,08, 8, 25) | Son aproximados y dependen de la composición de la estrella y de su rotación |
| Las órbitas de los planetas son círculos fijos | Son elipses y los planetas se perturban entre sí |
| Los continentes no se mueven y el mar sube o baja con la barra de agua | Las placas tectónicas mueven los continentes y el nivel del mar depende también del clima y del hielo |
| La supernova es peligrosa a 3 celdas | En la realidad, a menos de unos 30 años luz; la escala del mapa no es a escala |
| La vida aparece en 500 millones de años si se cumplen cinco condiciones | Nadie sabe cuánto tarda ni cuáles son exactamente las condiciones |
| Las civilizaciones avanzan por tener ciertos elementos | La tecnología depende de muchísimas más cosas; es una metáfora jugable |
| El tecnecio parpadea 2 segundos | Se detecta de verdad en gigantes rojas, pero su vida media es de millones de años, no de segundos de juego |
| Las enanas rojas no mueren | Viven billones de años, más que la edad actual del universo, así que ninguna ha muerto todavía |
| Los elementos 93 a 118 los hacen las civilizaciones | Es correcto en esencia: en la naturaleza solo hay trazas de neptunio y plutonio |
| Las estrellas de un sistema múltiple giran sobre raíles fijos | Se mueven por su gravedad mutua, en elipses, y las órbitas cambian poco a poco |
| La enana blanca se apaga siguiendo una curva fija | Su enfriamiento depende de su masa y su composición, y tarda aún más |
| Las nubes y las estaciones de la superficie solo se ven | En un planeta de verdad el tiempo y las estaciones cambian dónde puede vivir cada ser |
| La población es ciudades × habitantes por ciudad de su etapa | La población real depende de la comida, la medicina, la tecnología y muchas cosas más |
| Las razas alienígenas y sus rasgos | Nadie sabe cómo sería la vida inteligente de otro planeta, ni si existe |

**Glosario para el diseñador**

| Término | En una frase |
| --- | --- |
| Fusión | Juntar núcleos ligeros para hacer uno más pesado; suelta energía hasta llegar al hierro |
| Nucleosíntesis | La fabricación de elementos nuevos dentro de las estrellas y en sus explosiones |
| Metalicidad | Para un astrónomo, todo lo que no es hidrógeno ni helio es «metal»; la metalicidad es cuánto hay de eso |
| Secuencia principal | La fase larga y tranquila de una estrella mientras fusiona hidrógeno |
| Gigante roja | Estrella mediana al final de su vida: se hincha, se enfría y se vuelve roja |
| Nebulosa planetaria | Las capas que suelta una gigante roja al morir; no tiene nada que ver con planetas, el nombre es un error histórico |
| Enana blanca | El núcleo que queda de una estrella mediana: carbono y oxígeno comprimidos al tamaño de la Tierra |
| Supernova | La explosión de una estrella masiva (o de una enana blanca que engorda demasiado) |
| Estrella de neutrones | Lo que queda tras una supernova mediana: 1,4 soles en 20 kilómetros |
| Kilonova | El choque de dos estrellas de neutrones; la fábrica del oro |
| Agujero negro | Lo que queda cuando colapsa una estrella muy masiva; nada escapa de él |
| Límite de Chandrasekhar | 1,4 soles: por encima, una enana blanca no se sostiene y explota |
| Zona templada | La distancia a una estrella a la que el agua puede ser líquida |
| Línea de hielo | La distancia a partir de la cual el agua se congela en el disco; separa planetas rocosos de gigantes |
| CHNOPS | Carbono, hidrógeno, nitrógeno, oxígeno, fósforo y azufre: los seis elementos de los que está hecha la vida |
| Estallido de rayos gamma | El destello más energético del universo, lanzado al colapsar una estrella muy masiva o chocar dos de neutrones |
| Unidad astronómica (UA) | La distancia de la Tierra al Sol, unos 150 millones de kilómetros |
| Panspermia | La hipótesis de que la vida puede viajar de un planeta a otro en cometas y asteroides |
| Nova | Una enana blanca que quema de golpe el hidrógeno que ha robado; brilla mucho, pero no se destruye y puede repetirse |
| Estrella fugitiva | Una estrella lanzada a toda velocidad cuando su compañera explota como supernova |
| Planeta errante | Un planeta que vaga entre las estrellas sin sol propio, normalmente expulsado de su sistema |
| Planeta circumbinario | Un planeta que gira alrededor de las dos estrellas de una pareja cerrada |
| Acreción | Cuando un cuerpo se traga poco a poco el gas que lo rodea |
