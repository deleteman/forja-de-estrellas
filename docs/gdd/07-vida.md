# 7. Vida y civilizaciones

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
| Interestelar | Todo lo anterior y 500 millones de años de estabilidad | 100 (antes indefinida: luego viene la Galáctica) | Rutas de luz entre estrellas | Reclama el sistema libre más cercano, a cualquier distancia, con una nave que tarda según lo lejos que esté (14 nov 2026; antes, a menos de 15 celdas); mueve su planeta a la zona templada si la estrella cambia; fabrica el 107 a 118 |
| Galáctica (14 nov 2026) | Oro y torio (los de las kilonovas) y 10 sistemas, provisional hasta que el diseñador lo fije; su laboratorio no tiene elementos nuevos (ya están los 118) | Indefinida | Rutas más gruesas y brillantes; estrellas con su bandera | Llega enseguida a cualquier sitio, con varias naves a la vez; mueve estrellas para apartarlas de un peligro; enciende estrellas con el gas de su territorio; forma planetas con el polvo de sus sistemas y recicla planetas sin vida propia en otros nuevos |

**Cuando falta un elemento.** Si el planeta no tiene uranio, la civilización se queda en Electrónica para siempre y la ficha lo dice: «atascada: falta uranio». El dios puede regalarle un asteroide con ese elemento (si existe ya en su universo) y verla despegar. Así la tabla periódica y las civilizaciones se necesitan mutuamente.

**Quién es cada civilización.** Al nacer recibe un nombre y una bandera (sílabas y colores de `data/names.json`), una personalidad (pacífica, expansiva o científica, que cambia sus ritmos de expansión, de laboratorio y su gusto por aliarse) y una raza de `data/races.json`: humanoides, reptilianos, insectoides, altos blancos o grises, más probable según el tipo y la temperatura del planeta. La raza tiene su clima: en él el clima no la mata y prefiere esos planetas para colonizar. Cada civilización tiene un retrato pixel art de 32 × 32 con rasgos al azar (cabeza, piel, ojos, pelo, altura), que se ve en su pestaña Vida, al tocar una ciudad, en la lista de Nombres y en el aviso de nacimiento.

**Expansión y conflicto.** Una civilización espacial coloniza los planetas de su sistema y una interestelar reclama otros sistemas a su alcance y los colorea con su bandera (cuando no hay planeta libre, puede asentarse en uno ya ocupado de un sistema ajeno). Cuando dos civilizaciones reclaman el mismo sistema hay guerra: gana la de etapa más alta y más sistemas, con un 20 % de sorpresa, y la perdedora pierde ese sistema o, si solo tenía uno, desaparece; sus pueblos pasan a la ganadora. Cada 100 millones de años una civilización tiene un 5 % de probabilidad de un colapso interno (plaga, guerra civil) que la baja una etapa. Dos civilizaciones que nacen en el mismo sistema (logro «Vecinos») se detectan en Electrónica y pueden aliarse o pelear.

**Interestelares y galácticas (14 de noviembre de 2026, ideas del hijo del diseñador).** La interestelar deja de tener un límite de alcance. Cada vez que le toca expandirse, elige el sistema con algo que reclamar más cercano a los suyos, esté donde esté. Para ir lanza una nave que se ve en el mapa y tarda en proporción a la distancia; la ficha dice «Nave hacia X: llega en Y M años». Al llegar se aplica lo de siempre: colonia, asentarse o guerra. Si el destino ya no sirve, la nave busca el siguiente destino libre más cercano. Tiene una sola nave en camino a la vez. La galáctica es la etapa siguiente, con poderes casi de dios: llega enseguida a cualquier sitio y puede tener varias expansiones en marcha a la vez. Además usa los mismos caminos que los poderes del dios, nunca uno propio: aparta su estrella de una supernova o de un visitante (Empujar), enciende una estrella cuando el gas de uno de sus sistemas basta (Comprimir), forma un planeta nuevo en un sistema suyo con polvo suficiente (el disco y la formación de planetas de siempre, con la mezcla del clima de su raza) y deshace en polvo un planeta sin vida propia para formar otro. Cada una de estas acciones tiene su efecto visible y su entrada en el diario. Sus ritmos y umbrales, como el resto, van en `rules.json` (`life.expansion` y `life.abilities`).

**Imperios grandes (14 de noviembre de 2026, provisional).** Para que una galáctica no lo cubra todo: por encima de 10 sistemas, cada sistema de más alarga el tiempo entre expansiones (`expansion.sprawlFrom`, `sprawlSystems`), y desde 30 sistemas, de vez en cuando su sistema más lejano a la capital se independiza con una cuarta parte de los suyos (los más cercanos a él). La nueva civilización es de la misma raza, empieza una etapa por debajo y no es aliada: si sus naves se cruzan, hay guerra. Se ve con un anillo en el sistema, un aviso y una entrada en el diario y en la historia de sus planetas (`expansion.secession`).

**Eclipses.** Un eclipse de una luna grande puede frenar a una sociedad con un mito o adelantarla con el estudio del cielo, y el dios puede elegir cuál de las dos. Las reglas están en el anexo 1, sección 2.

**Varias civilizaciones en un planeta.** Al llegar a Tribus pueden nacer dos o tres pueblos a la vez en el mismo planeta (30 %), y el pincel Tribu pone tantos como se quiera. Se reparten el mapa con fronteras y, tras 50 millones de años de convivir, se alían o pelean por el planeta.

**Guerra nuclear.** En la etapa Átomo una civilización tiene un 10 % de probabilidad de destruirse: donde estaban sus ciudades quedan cráteres que brillan, la escena se tiñe de verde y solo sobreviven los microbios. La radiación dura 300 millones de años, y mientras dura la vida no avanza ni aparece, no se siembra ni se coloniza. Si otra civilización vivía en el mismo planeta, sobrevive y queda al mando, pero la guerra la hunde una etapa (15 nov 2026); la historia, el diario y un aviso dicen quién la desató y quién sobrevive.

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

**El diario del dios.** Una pantalla lista los acontecimientos con su año: nacimientos y muertes de estrellas, primeros elementos, primera vida, cada cambio de etapa, colonias, guerras y extinciones, con los nombres de las estrellas, planetas y civilizaciones implicadas (los textos son plantillas del diseñador en `data/journal.json`). Tocar una entrada lleva a lo más concreto que siga existiendo: la ficha del planeta en su sistema, la vista del sistema, la estrella o el punto del mapa. La pestaña Nombres recoge todo lo que tiene nombre, con su retrato o su bandera y el año en que desapareció. Es la crónica de la partida y lo que el jugador enseña a los demás. La pestaña Civilizaciones (14 de noviembre de 2026) lista solo las que están vivas ahora, ordenadas por etapa. Cada fila lleva su bandera, retrato, nombre, etapa, raza, personalidad y número de planetas y sistemas. Al tocar una se despliegan sus planetas, el natal primero, con su tipo y su población. Al tocar un planeta, la cámara va a su sistema, y con doble toque, a su superficie. Así se encuentra enseguida a cualquier civilización y se elige dónde verla.
