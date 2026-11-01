# Forja de Estrellas — Documento de Diseño (GDD)

Oct 31, 2026 · @Fernando Doglio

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
| WorldBox | Barra de poderes, mapa pixel art, leyes del mundo, civilizaciones emergentes | Fantasía (orcos, elfos), mapa de terreno |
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
| Planeta | Ficha con composición, temperatura y un mini mapa pixel con las luces de la civilización | Bendecir, maldecir, regalar un asteroide |

**El tiempo**

El jugador controla el tiempo con cuatro velocidades y pausa: ×1 (1 segundo = 1.000 años), ×10, ×100 y ×1.000 (1 segundo = 1 millón de años). Una estrella como el Sol vive unos 10.000 millones de años, así que a ×1.000 su vida entera dura 10 segundos; una gigante azul muere en un parpadeo. El contador de años siempre está visible, porque la escala del tiempo es parte de lo que el juego enseña.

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

**Fogonazos de las enanas rojas.** Cada 50 a 200 millones de años una enana roja lanza un fogonazo que daña la vida de cualquier planeta a menos de 0,3 UA. Como su zona templada está precisamente ahí, la vida junto a una enana roja es posible pero muy difícil (logro «Lo imposible»).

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

La gravedad entre cuerpos es la de Newton simplificada: los cuerpos se atraen según su masa y el cuadrado de la distancia, y el gas cae despacio hacia los cuerpos cercanos. Con menos de 100 cuerpos en pantalla, calcular todas las parejas es barato y basta. La atracción tiene un alcance máximo de unas pocas casillas: dos estrellas lejanas no acaban chocando solas.

**Estrellas múltiples.** Como en el cielo de verdad, muchas estrellas tienen pareja. Una nube grande que se enciende puede partirse en dos o más estrellas; el poder Órbita liga una estrella a otra, y dos que se cruzan cerca y despacio se capturan. Las estrellas de un sistema giran sobre raíles alrededor de su centro de masas, como los planetas, y el sistema entero se mueve como un solo cuerpo. Caben hasta 5: la pareja central y, por fuera, una estrella por nivel, cada una a al menos 5 veces la distancia de la anterior (así es estable, como Alfa Centauri).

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

**Ficha del planeta.** Nombre (editable), tipo, distancia a la estrella, temperatura media, composición en cinco barras (hierro, roca, agua, gases, carbono), lista de elementos presentes, si tiene vida y en qué etapa, e historial («deshelado en el año 4.100 millones»).

**Lo que el dios puede hacerle a un planeta.** Empujarlo a otra órbita o expulsarlo del sistema (planeta errante), chocarlo con otro (si ambos son rocosos y el choque es lateral, queda una luna), lanzarle un cometa de agua (sube la barra de agua) o un asteroide de un elemento concreto, y tirarlo al agujero negro más cercano. Los choques se ven: el planeta lanzado viaja hasta el otro, hay un destello y luego el desenlace, y lo que sale depende de los dos planetas y de la fuerza del golpe (cuanto más lejos se lanza, más fuerte llega):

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
4. Estrella tranquila: sin fogonazos frecuentes y con más de 1.000 millones de años de vida por delante.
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
| Átomo | Uranio | 5 | Icono radiactivo | Fabrica los elementos 93 a 98; riesgo de autodestrucción del 10 % |
| Espacial | Aluminio, titanio y platino | 20 | Naves saliendo del planeta | Coloniza planetas rocosos de su sistema; fabrica el 99 a 106 |
| Interestelar | Todo lo anterior y 500 millones de años de estabilidad | Indefinida | Rutas de luz entre estrellas | Coloniza sistemas a menos de 10 celdas; fabrica el 107 a 118 |

**Cuando falta un elemento.** Si el planeta no tiene uranio, la civilización se queda en Electrónica para siempre y la ficha lo dice: «atascada: falta uranio». El dios puede regalarle un asteroide con ese elemento (si existe ya en su universo) y verla despegar. Así la tabla periódica y las civilizaciones se necesitan mutuamente.

**Expansión y conflicto.** Una civilización interestelar reclama los sistemas con planetas habitables a su alcance y los colorea con su bandera. Cuando dos civilizaciones reclaman el mismo sistema hay guerra: gana la de etapa más alta y más sistemas, con un 20 % de sorpresa, y la perdedora pierde ese sistema o, si solo tenía uno, desaparece. Cada 100 millones de años una civilización tiene un 5 % de probabilidad de un colapso interno (plaga, guerra civil) que la baja una etapa. Dos civilizaciones que nacen en el mismo sistema (logro «Vecinos») se detectan en Electrónica y pueden aliarse o pelear.

**La superficie del planeta.** Desde la ficha de un planeta (o con doble toque en la vista de sistema) se entra en su superficie: un mapa de casillas que da la vuelta, con continentes y mares generados al azar pero siempre iguales para ese planeta. Cuánto mar hay lo decide su barra de agua; qué crece en cada casilla, su temperatura y su latitud. La vida se ve extenderse: un tinte verde en el mar con los microbios, pastos y bosques con la vida compleja, y desde Tribus ciudades que crecen, se iluminan de noche, echan humo en la era industrial y lanzan naves en la espacial. Varias civilizaciones en el mismo planeta se reparten el mapa con fronteras de su color.

Dentro de la superficie la barra de poderes cambia a una pestaña propia, como el lápiz de terreno de WorldBox:

| Herramienta | Qué hace | Efecto en el resto del juego |
| --- | --- | --- |
| Subir tierra / Hundir en el mar | Crea o inunda terreno | Cambia la barra de agua y con ella el tipo del planeta (rocoso u oceánico) |
| Bosque, Desierto, Hielo | Pinta un bioma | El bosque da sitio a la vida compleja; el desierto y el hielo se lo quitan |
| Volcán | Levanta una montaña humeante | Añade algo de roca y gases al planeta |
| Microbios, Animales, Tribu | Pone vida en una casilla | Las mismas reglas que Sembrar vida: sin agua, CHNOPS o elementos no hay atajos |
| Meteorito, Plaga, Sequía | Desastres de zona | Destruyen ciudades y bosques; una civilización que pierde la mitad de sus ciudades baja una etapa |

La superficie es una forma de ver y tocar el planeta, no un mundo aparte: todo lo que se pinta se traduce en los mismos números que usa el resto de la simulación, y un planeta que nadie mira no gasta nada.

**El diario del dios.** Una pestaña lista los acontecimientos con su año: nacimientos y muertes de estrellas, primeros elementos, primera vida, cada cambio de etapa, guerras y extinciones. Es la crónica de la partida y lo que el jugador enseña a los demás.

## 8. Poderes del dios

Los poderes viven en una barra inferior con pestañas por categoría, como en WorldBox. Seis son gratis desde el principio y bastan para completar el ciclo estelar; el resto se gana con logros (sección 10) o al subir de rango (sección 11), lo que ocurra antes, para que nadie se quede atascado.

| Poder | Categoría | Qué hace | Cómo se consigue |
| --- | --- | --- | --- |
| Pincel de gas | Creación | Pinta hidrógeno; con tres tamaños de pincel | Gratis |
| Borrador | Creación | Quita gas de una zona | Gratis |
| Comprimir | Creación | Junta el gas bajo el dedo; si pasa de 0,08 soles, se enciende una estrella | Gratis |
| Empujar | Movimiento | Da un impulso a un cuerpo en la dirección del gesto | Logro «Hágase la luz» |
| Lupa | Tiempo | Entra en un sistema y ve sus planetas | Gratis |
| Tiempo | Tiempo | Pausa y velocidades ×1 a ×1.000 | Gratis |
| Sembrar elemento | Creación | Añade al gas un elemento ya forjado en este universo | Gratis (solo los ya conseguidos) |
| Atraer | Movimiento | Tira de dos cuerpos hasta que chocan | Logro «Dos en uno» o rango Forjador |
| Poner en órbita | Movimiento | Coloca un cuerpo girando alrededor de otro | Rango Arquitecto |
| Cometa | Movimiento | Lanza un cometa de hielo a un planeta (sube su agua) | Logro «Agua» o rango Arquitecto |
| Asteroide de regalo | Vida | Lanza a un planeta un asteroide con el elemento elegido | Logro «Roca firme» |
| Calentar y enfriar | Energía | Sube o baja la temperatura de un planeta un escalón | Rango Arquitecto |
| Encender a la fuerza | Energía | Enciende una enana marrón como enana roja (gasta el doble de gas) | Logro «Casi, casi» |
| Provocar supernova | Destrucción | Hace explotar ya una estrella de más de 8 soles | Logro «Bum» |
| Agujero negro | Destrucción | Suelta un agujero negro de 10 soles donde toques | Logro «Oscuridad» |
| Estallido de rayos gamma | Destrucción | Un rayo en línea recta que esteriliza los planetas que cruza | Rango Dios de las estrellas |
| Sembrar vida | Vida | Pone microbios en un planeta que cumpla las condiciones (si no las cumple, mueren) | Logro «Caldo primordial» |
| Bendecir | Vida | La civilización avanza una etapa si tiene los elementos | Logro «Entre las estrellas» o rango Jardinero |
| Maldecir | Vida | La civilización baja una etapa | Rango Jardinero |
| Plaga | Vida | La civilización pierde la mitad de sus sistemas | Logro «Imperio» |
| Inspeccionar | Información | Ficha de cualquier cosa que toques: celda de gas, estrella, planeta, civilización | Gratis |
| Nombrar | Información | Pone nombre a estrellas, planetas y civilizaciones | Gratis |

Cada poder tiene una frase de ayuda de una línea, escrita por el diseñador, que dice qué fenómeno real es («Un estallido de rayos gamma es lo que sale disparado cuando una estrella muy masiva colapsa»). Los poderes destructivos preguntan antes de borrar una civilización interestelar, una sola vez por partida.

## 9. Leyes del universo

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

Hay 87 logros en ocho categorías, y son el hilo que da objetivo a la partida: cada uno nombra un fenómeno real, se consigue haciendo algo concreto y da puntos (1 a 5) que suben el rango del dios y desbloquean poderes. La pantalla principal muestra siempre las tres «misiones» más cercanas con una pista; los marcados como ocultos aparecen como «???» hasta conseguirlos. La columna «Lo que enseña» no se muestra en el juego hasta que el logro está conseguido: entonces aparece como texto de la medalla.

**A. Primeras luces** (tutorial sin tutorial)

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| Hágase la luz | Enciende tu primera estrella | Hace falta una masa mínima para que empiece la fusión | 1 · poder Empujar |
| Casi, casi | Crea una enana marrón | Con menos de 0,08 soles hay calor, pero no fusión | 1 · poder Encender a la fuerza |
| Pequeña pero matona | Crea una enana roja | Las estrellas pequeñas gastan despacio y viven muchísimo | 1 |
| Como en casa | Estrella entre 0,9 y 1,1 soles | Nuestro Sol es una estrella mediana y tranquila | 1 |
| Gigante azul | Estrella de más de 8 soles | Más masa, más calor (azul) y menos vida | 1 |
| Paciencia cósmica | Deja pasar 1.000 millones de años | El universo trabaja a escalas que no vemos | 1 |
| Bautizo | Pon nombre a una estrella | Las estrellas con nombre se recuerdan | 1 · nombrar planetas y civilizaciones |
| Familia numerosa | Diez estrellas vivas a la vez | Las estrellas nacen en grupos (cúmulos) | 1 |

**B. Forjador** (el ciclo de vida)

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| Cenizas | Tu primera estrella muere | Las estrellas mueren cuando se les acaba el combustible | 1 |
| Flor cósmica | Una nebulosa planetaria | Las estrellas medianas sueltan sus capas en una nube de colores | 1 · paleta de nebulosas extra |
| Diamante en bruto | Una enana blanca | Un núcleo de carbono y oxígeno del tamaño de la Tierra | 1 |
| Corazón de hierro | Toca una estrella masiva mientras parpadea en blanco | Fusionar hierro no da energía: es el principio del fin | 2 |
| Bum | Tu primera supernova | La explosión fabrica y esparce elementos | 2 · poder Provocar supernova |
| Faro | Una estrella de neutrones | Una cucharadita de su materia pesa como una montaña | 1 |
| Oscuridad | Un agujero negro por colapso | Por encima de unos 25 soles nada escapa, ni la luz | 2 · poder Agujero negro |
| Glotona | Alimenta una enana blanca hasta que explota | Límite de Chandrasekhar: 1,4 soles | 2 |
| Choque de titanes | Dos estrellas de neutrones chocan | Así se fabricó casi todo el oro del universo | 3 · escenario Cementerio |
| Dos en uno | Fusiona dos estrellas vivas y cambia su destino | La masa decide el final | 2 · poder Atraer |
| Tercera generación | Una estrella nacida de gas enriquecido por dos generaciones | Nuestro Sol es de tercera generación | 2 |
| Ondas (oculto) | Dos agujeros negros se fusionan | Las fusiones producen ondas gravitatorias | 2 |
| Espagueti (oculto) | Lanza una estrella a un agujero negro | Las mareas del agujero la estiran y la desgarran | 1 |
| Caníbal | Una estrella le roba gas a su compañera | En los sistemas dobles la materia cambia de dueño | 1 |

**C. Coleccionista** (la tabla periódica)

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| CHON | Carbono, nitrógeno y oxígeno | Los ladrillos de la vida los hacen estrellas como el Sol | 1 |
| La fila de arriba | Litio, berilio y boro | Se hacen en el espacio, por rayos cósmicos, no en estrellas | 2 |
| Edad del Bronce | Cobre y estaño | Juntos hacen bronce, la primera aleación de la humanidad | 1 |
| Edad del Hierro | Hierro | El último elemento que una estrella fabrica en vida | 1 |
| Fiebre del oro | Oro | Solo sale de una kilonova | 3 · cursor dorado |
| Muy nobles | Los seis gases nobles naturales | No reaccionan con casi nada | 2 |
| Tierras raras | Los 15 lantánidos | Están en los imanes y las pantallas de los móviles | 2 |
| Fugaz (oculto) | Toca el tecnecio mientras parpadea en una gigante roja | No tiene isótopos estables: desaparece solo | 3 |
| Radiactivo | Radio, radón, polonio, francio y astato por desintegración | El uranio se convierte poco a poco en otros elementos | 2 |
| Hecho por manos | Primer elemento sintético (93 o más) de una civilización | Más allá del uranio no existe nada en la naturaleza | 3 |
| Hasta el hierro | 26 elementos | Todo lo que una estrella hace viva | 1 |
| Mitad de la tabla | 59 elementos |  | 2 |
| Todo lo natural | 92 elementos | Los que existen sin laboratorio | 3 |
| Oganesón | 118 elementos, tabla completa | El elemento más pesado conocido vive menos de un milisegundo | 5 · título Forjador Supremo, universo dorado |

**D. Arquitecto de mundos** (planetas)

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

**E. Jardinero de la vida**

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| Caldo primordial | Aparece la primera vida | Agua, CHNOPS, una estrella tranquila y mucho tiempo | 3 · poder Sembrar vida |
| Ícaro | Intenta vida junto a una estrella de más de 8 soles y mira cómo muere antes | Las estrellas grandes no dan tiempo | 1 |
| Lo imposible | Vida junto a una enana roja | Posible, pero los fogonazos lo ponen muy difícil | 3 |
| Respira | Un planeta gana oxígeno en la atmósfera gracias a sus microbios | El oxígeno de la Tierra lo fabricó la vida | 2 |
| Tribu | Tu primera civilización |  | 1 |
| Herreros | Una civilización llega a la Edad de los metales | Sin cobre o hierro no hay herramientas | 1 |
| Chimeneas | Etapa Industrial | Hierro y carbón | 1 |
| Átomo | Etapa Átomo | Sin uranio no hay energía nuclear | 2 |
| Despegue | Etapa Espacial | Aluminio y titanio para las naves | 2 |
| Entre las estrellas | Etapa Interestelar |  | 3 · poder Bendecir |
| Regalo de los dioses | Desatasca una civilización regalándole el elemento que le faltaba | Sin el elemento no hay tecnología | 2 |
| Panspermia (oculto) | Un cometa lleva vida de un planeta a otro | Hipótesis real sobre cómo viaja la vida | 2 |
| Vecinos | Dos civilizaciones independientes en el mismo sistema |  | 2 |
| Imperio | Una civilización con 10 sistemas |  | 2 · poder Plaga |
| Guerra de las galaxias | Primera guerra interestelar |  | 2 |
| Jardín | Cinco planetas con vida a la vez |  | 3 |
| Supervivientes | Una civilización sobrevive a una supernova cercana por estar ya en el espacio | Vivir en un solo planeta es arriesgado | 3 |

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
| Demolición | Tres planetas destruidos en menos de un millón de años |  | 1 |

**G. Científico loco** (leyes del universo)

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| Gravedad doble | 1.000 millones de años con gravedad al doble | Las estrellas se encienden antes y mueren antes | 2 |
| Universo perezoso | Enciende una estrella con gravedad a la mitad | Hace falta mucho más gas | 1 |
| Universo oscuro | 1.000 millones de años con la fusión a cero | Sin fusión no hay luz ni elementos | 1 |
| Ajuste fino | Consigue vida con alguna ley alterada | El universo parece ajustado para la vida, y por poco | 3 |
| Primordial | CHON con metalicidad inicial a cero | Todo salió del hidrógeno | 2 |
| Modo caos | 1.000 millones de años en Modo caos con una civilización viva al final |  | 2 |

**H. Retos y comunidad**

| Logro | Cómo se consigue | Lo que enseña | Puntos y recompensa |
| --- | --- | --- | --- |
| Alquimista veloz | Oro antes del año 3.000 millones | Hay que planear: dos masivas, dos neutrones, un choque | 3 |
| Ahorrador | CHON con una sola estrella |  | 2 |
| El de verdad | Recrea el Sistema Solar: un sol, cuatro rocosos dentro y cuatro gigantes fuera |  | 3 · escenario Barrio del Sol |
| Arquitecto | Comparte un escenario con su código |  | 1 |
| Fan | Juega un escenario de otra persona |  | 1 |
| Cronista | Lee 30 fichas de elementos |  | 1 |
| Maestro de retos | Completa los cinco retos incluidos |  | 3 |

Los puntos suman 154 en total. Los logros que quedan vacíos en «Lo que enseña» son de pura diversión, y está bien que los haya: no todo tiene que ser lección.

## 11. Rangos, puntos y desbloqueos

Los 154 puntos de logro suben al dios por seis rangos, y cada rango desbloquea poderes aunque el jugador no haya conseguido el logro concreto que los da. La regla es «el logro o el rango, lo que llegue antes», para que un objetivo difícil nunca bloquee el resto del juego.

| Rango | Puntos | Título en pantalla | Desbloquea |
| --- | --- | --- | --- |
| Chispa | 0 | Chispa | Los seis poderes básicos y Sembrar elemento |
| Forjador | 15 | Forjador de estrellas | Atraer, Provocar supernova, escenario Guardería |
| Arquitecto | 40 | Arquitecto de mundos | Poner en órbita, Cometa, Calentar y enfriar, escenario Cementerio |
| Jardinero | 70 | Jardinero de la vida | Sembrar vida, Bendecir, Maldecir, interruptor Supernovas peligrosas |
| Dios de las estrellas | 105 | Dios de las estrellas | Estallido de rayos gamma, Modo caos, mapa grande |
| Forjador Supremo | Tabla completa (118) | Forjador Supremo | Universo dorado, créditos del juego con el nombre del jugador |

**Cómo se presentan los objetivos.** En la esquina superior derecha hay siempre tres misiones: los tres logros no conseguidos más cercanos a lo que el jugador está haciendo (si acaba de encender una gigante azul, aparecen «Bum», «Corazón de hierro» y «Faro»). Cada una muestra solo el nombre y la pista; al tocarla se ve la condición completa. Los ocultos no aparecen nunca en las misiones. Al conseguir un logro suena una campana, la medalla entra desde arriba con el texto de «Lo que enseña» y se queda 3 segundos, sin pausar el juego.

**Pantalla de logros.** Ocho pestañas (una por categoría), cada logro como medalla pixel art de 16 × 16 dibujada por el diseñador, con la fecha de partida en que se consiguió y, si aplica, el asterisco de leyes alteradas. Arriba, la barra de progreso al siguiente rango.

## 12. Escenarios, retos y códigos para compartir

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
| Toque largo sobre un cuerpo | Lo selecciona para Atraer, Poner en órbita o chocar |
| Dos dedos | Mover el mapa y hacer zoom (de región a sistema sin cambiar de pantalla) |
| Doble toque en una estrella | Entra con la Lupa en su sistema |
| Doble toque en un planeta (en su sistema) | Entra en su superficie |
| Botón Atrás del móvil | Sale de la superficie o del sistema, o cierra la ficha, nunca cierra el juego sin preguntar |

**Disposición de la pantalla.** Abajo, la barra de poderes con pestañas por categoría y el poder activo resaltado. Arriba a la izquierda, el año del universo y los controles de tiempo. Arriba a la derecha, las tres misiones. En el lateral derecho, tres botones: tabla periódica, logros y leyes. El mapa ocupa todo lo demás y nunca lo tapa un menú mientras el tiempo corre.

**Estilo visual.** Pixel art sobre fondo casi negro con un leve ruido de estrellas lejanas. El gas se dibuja como niebla pixelada cuyo color va del azul grisaceo (hidrógeno puro) al violeta y al dorado según la metalicidad, para que la riqueza del gas se vea sin abrir ninguna ficha. Las estrellas son círculos con halo cuyo color sigue la escala real de temperatura: granate, rojo, naranja, amarillo, blanco, azul, de menos a más masa. Las supernovas son el momento de lucirse: onda expansiva, destello blanco de un fotograma, partículas de colores por elemento (hierro gris, oro dorado) y vibración del móvil. La kilonova es dorada; el agujero negro, un disco negro con un anillo brillante que distorsiona el gas alrededor. Las civilizaciones son puntitos de luz en la cara nocturna del planeta y, en la vista de región, un pequeño anillo de color alrededor de su estrella.

**Sonido.** Un zumbido grave y continuo de fondo que sube de tono con la velocidad del tiempo. Encender una estrella hace un «whoomp» sordo; la supernova, un trueno largo con cola; la kilonova, una campanada; un elemento nuevo, un tintineo corto; una civilización que sube de etapa, tres notas ascendentes. Todo apagable por separado (música, efectos, vibración), y los efectos nunca tapan la campana de logro.

## 14. Plan de desarrollo por fases con Claude Code

Nueve fases, cada una pensada para un fin de semana y cada una termina con algo jugable en el móvil. El diseñador (el hijo) tiene trabajo real en todas: nunca espera a que «el juego esté hecho» para participar. Los logros se implementan en la fase en que existen sus mecánicas, así que el objetivo del jugador crece con el juego.

| Fase | Qué incluye | Jugable cuando | Logros que llegan | Tarea del diseñador | Tarea de programación (padre + Claude Code) |
| --- | --- | --- | --- | --- | --- |
| 0. Preparación | Repositorio, proyecto web vacío, este GDD en `docs/`, `CLAUDE.md` con las reglas resumidas | Se abre una pantalla negra en el móvil desde la red de casa | Ninguno | Elegir el nombre definitivo del juego y dibujar el icono | Crear el proyecto, publicar en GitHub Pages, probar en el móvil |
| 1. Chispa | Pintar gas, comprimir, estrella por masa con color y tamaño, tiempo, fichas básicas | Se enciende una estrella y se ve de qué color sale | A (8) | Decidir los colores de las estrellas y probar cuánto gas «se siente bien» para encender | Mapa de gas, gravedad simple, render pixel, controles táctiles |
| 2. Forja | Ciclo de vida completo, cinco finales, combos, nebulosas, tabla periódica, logros, sonido básico | La primera supernova ilumina el hierro | B (14), C parcial (10) | Escribir las fichas de los primeros 30 elementos y las medallas | Máquina de estados de la estrella, `elements.json`, sistema de logros |
| 3. Mundos | Disco, planetas, tipos, zonas, Lupa, cometas y asteroides, radiactividad | Un planeta con agua en zona templada | D (13), C resto natural | Fichas de los elementos 31 a 92, diseño de los 8 tipos de planeta en pixel art | Sistema planetario, zonas por brillo, fichas de planeta |
| 4. Vida | Vida, etapas, civilizaciones, expansión, guerras, poderes de vida, diario, elementos sintéticos | Una civilización llega al espacio | E (17), F (8), C sintéticos | Nombres y banderas de civilizaciones, textos del diario, fichas 93 a 118 | Máquina de estados de civilización, reclamaciones de sistemas, eventos |
| 5. Superficie | Entrar en un planeta: continentes aleatorios, biomas, vida por casillas, ciudades y fronteras, pinceles de terreno, poner vida, desastres | Una tribu puesta a mano llega a tener ciudades con luces | Unos 5 en D, E y F | Biomas en `surface.json`, tiles de terreno y ciudades, nombres de ciudad | Generación con semilla, vista de superficie, pinceles con efecto en la simulación |
| 6. Leyes y retos | Deslizadores, interruptores, editor, códigos, retos, rangos, misiones | Un amigo abre un escenario con un código | G (6), H (7) | Diseñar los cinco retos y tres escenarios, probarlos con amigos | Formato `FE1-`, compresión, pantalla de retos, rangos |
| 7. Pulido | Sonido completo, vibración, icono de app, rendimiento, APK opcional con Capacitor | Se instala desde la pantalla de inicio y va fluido con 100 cuerpos | Ninguno nuevo | Grabar o elegir los sonidos, pulir medallas, revisar textos | Optimización, pruebas en móviles distintos, empaquetado |
| 8. Universo grande | Mundo por trozos, zoom de estrella a galaxia, minimapa, tamaños de mundo hasta el infinito | Dos cúmulos lejanos unidos por las rutas de una civilización | Ninguno nuevo | Tamaños de mundo, minimapa, aspecto de un cúmulo desde lejos | Gas por trozos, trozos dormidos, rejilla espacial, guardado por trozos |

**Cómo trabajar con Claude Code.** El flujo que funciona es una sesión corta por mecánica: el diseñador describe lo que quiere con sus palabras («cuando dos estrellas de neutrones chocan tiene que salir un destello dorado y aparecer el oro»), el padre lo traduce en una petición a Claude Code apuntando a la sección del GDD, se prueba en el móvil en el momento y se ajusta. Tres hábitos que ahorran tiempo: tener el GDD en `docs/GDD.md` y pedir a Claude Code que lo lea antes de cada mecánica; mantener los datos que escribe el diseñador (elementos, logros, escenarios) en archivos JSON separados del código, para que pueda editarlos sin tocar nada más; y pedir siempre pruebas automáticas de las reglas numéricas (masa a destino, vida de la estrella, zona templada), que son las que más se rompen al ajustar números.

**Qué puede hacer el diseñador sin programar.** Editar `elements.json` y `achievements.json` (textos, puntos, pistas), dibujar sprites de 8 × 8 y 16 × 16 en cualquier editor de pixel art (Piskel es gratis y va en el navegador), ajustar las constantes de `rules.json` (masas umbral, duraciones, probabilidades) y ver el efecto al recargar, y diseñar escenarios y retos desde el propio juego.

## 15. Stack técnico y arquitectura

Juego web en TypeScript con Canvas 2D, publicado como aplicación web instalable (PWA) en GitHub Pages: sin tiendas, sin certificados, sin coste, y cada cambio llega al móvil con recargar. Si más adelante se quiere un APK de verdad, Capacitor envuelve el mismo código sin reescribir nada.

| Pieza | Elección | Por qué |
| --- | --- | --- |
| Lenguaje y herramientas | TypeScript con Vite | Recarga instantánea, tipos que evitan errores tontos en las reglas, y es lo que Claude Code maneja mejor |
| Render | Canvas 2D a baja resolución (384 × 256) escalado con `image-rendering: pixelated` | Pixel art nítido y barato; PixiJS solo si el rendimiento lo pide en la fase 7 |
| Simulación | Paso de tiempo fijo (60 pasos por segundo de juego), independiente del dibujado | Resultados iguales en cualquier móvil y pruebas reproducibles |
| Gas | Rejilla de 96 × 64 celdas, cada una con densidad y un vector de 8 grupos de elementos | Barato de simular y suficiente para colorear la metalicidad |
| Cuerpos | Lista de hasta 150 entidades (estrellas, restos, planetas, cometas) con masa, posición, velocidad, edad y estado | Gravedad entre todas las parejas cabe de sobra en ese tamaño |
| Planetas | Órbitas circulares a velocidad fija alrededor de su estrella, no gravedad real | Estables, baratas y nunca se desmontan solas |
| Datos de diseño | `elements.json`, `achievements.json`, `rules.json`, `scenarios.json` | El diseñador los edita sin tocar código |
| Guardado | `localStorage` con guardado automático cada 30 segundos y 3 ranuras | Sin servidor; exportar partida como código para cambiar de móvil |
| Pruebas | Vitest sobre las reglas puras (masa a destino, vida, zona templada, nucleosíntesis, logros) | Son las que se rompen al ajustar números |
| Publicación | GitHub Pages con despliegue automático al hacer push; manifest y service worker para instalar en la pantalla de inicio | Gratis y un solo comando |

**Estructura del proyecto**

```
forja-de-estrellas/
  CLAUDE.md              reglas resumidas para Claude Code y enlace al GDD
  docs/GDD.md            este documento exportado en Markdown
  data/                  lo que edita el diseñador
    elements.json        118 fichas
    achievements.json    87 logros con condición, pista, puntos y recompensa
    rules.json           umbrales de masa, duraciones, probabilidades
    scenarios.json       escenarios y retos incluidos
  art/                   sprites y medallas en PNG
  src/
    sim/                 gas, gravedad, estrellas, planetas, vida, civilizaciones (sin dibujar nada)
    rules/               funciones puras: destino por masa, vida, zonas, nucleosíntesis
    achievements/        evaluación de condiciones sobre los eventos del diario
    render/              canvas, partículas, interfaz
    input/               gestos táctiles y poderes
    share/               códigos FE1-, compresión
  tests/
```

**Dos decisiones que simplifican todo.** La simulación no sabe nada del dibujado: `sim/` produce un estado y una lista de eventos («supernova en (12, 40) de 14 soles»), y `render/` y `achievements/` solo leen eso. Y los logros no se comprueban con código especial para cada uno, sino como condiciones sobre el diario de eventos y el estado («existe evento kilonova», «número de elementos ≥ 59»), de modo que añadir un logro nuevo es añadir una línea en `achievements.json`.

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
