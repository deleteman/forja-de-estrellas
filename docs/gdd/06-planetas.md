# 6. Planetas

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
