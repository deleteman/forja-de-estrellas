# Fase 8 · Universo grande

**Objetivo:** que el universo deje de ser una sola pantalla: un mapa mucho más grande (o sin bordes) que se recorre arrastrando y con zoom, desde ver una estrella de cerca hasta ver una galaxia entera de cúmulos, civilizaciones y rutas. Unas 10 horas. Va después de Pulido porque cambia por dentro el gas, la gravedad y el guardado, y conviene hacerlo con las medidas de rendimiento de la fase 7 en la mano; si apetece antes, puede ir justo detrás de la fase 5.

**Jugable cuando:** el diseñador enciende un cúmulo, se aleja con dos dedos hasta verlo como una mancha de luz, viaja arrastrando a una zona vacía lejana, enciende allí otro cúmulo y, con el minimapa, vuelve al primero; una civilización interestelar acaba uniendo ambos con sus rutas.

**Las tres opciones**

| Opción | Cómo es | A favor | En contra |
| --- | --- | --- | --- |
| A · Mapa fijo más grande | La misma rejilla de gas, pero de 256 × 192 celdas (o la que se elija) | Casi no cambia el código: solo la ley de tamaño y la cámara | El gas cuesta memoria y tiempo por cada celda aunque esté vacía: a 256 × 192 son 8 veces más celdas que hoy (unos 2 MB de gas y 8 veces más difusión por paso); más allá no cabe en móviles modestos |
| B · Mundo por trozos con bordes (recomendada) | El espacio se divide en trozos de 32 × 32 celdas que solo existen si tienen algo; el mundo tiene un tamaño máximo grande (p. ej. 1.024 × 1.024 celdas) y bordes suaves | El coste depende de lo que el jugador crea, no del tamaño del mapa; los bordes evitan perderse y que los cuerpos se vayan para siempre | Hay que reescribir el gas, el guardado y el dibujo por trozos; es la mayor parte del trabajo de la fase |
| C · Infinito | Igual que B pero sin bordes: los trozos se crean donde haga falta | La sensación de espacio sin fin; mismo coste que B | Cuerpos que se alejan solos para siempre, jugadores que se pierden y partidas que crecen sin límite; necesita minimapa, «volver al centro» y algo que recoja lo que se escapa |

**Recomendación.** Construir B de forma que C sea solo un ajuste: el código trabaja siempre con trozos y coordenadas sin límite, y el borde es una regla (`map.size` en `rules.json`: pequeño, mediano, grande o infinito). Así el infinito llega casi gratis y se puede ofrecer como una opción más de la ley Tamaño del mapa, con su aviso. El universo empieza vacío y lo llena el jugador, así que «infinito» no significa generar contenido sin fin: significa no poner paredes.

**Lo que hay que cambiar por dentro (y por qué)**

- **Gas:** de una rejilla única a un diccionario de trozos (`Map` con clave «trozo x, trozo y»), cada uno con sus capas de grupos. Un trozo sin gas ni cuerpos cerca se borra; la difusión y la deriva solo corren en trozos activos y en el borde de sus vecinos.
- **Trozos dormidos:** lo que está lejos de toda cámara y de todo cuerpo vivo no se simula. Las estrellas siguen envejeciendo siempre (es barato), pero el gas de un trozo quieto no hace falta difundirlo cada paso.
- **Gravedad y choques:** hoy cada cuerpo mira a todos los demás. Con cientos de cuerpos repartidos hace falta una rejilla espacial (cada cuerpo solo mira su zona y las vecinas) y, para la atracción lejana, agrupar los cuerpos de cada trozo en su centro de masas.
- **Dibujo y zoom:** solo se dibujan los trozos visibles. Al alejarse, cada trozo se dibuja como un único color medio y las estrellas como puntos; más lejos aún, solo cúmulos y rutas de civilizaciones. El zoom va de ver una estrella de cerca a ver todo lo creado de una vez.
- **Coordenadas:** posiciones en celdas con decimales sin límite (los números de JavaScript aguantan de sobra); el trozo de cada cosa se calcula al vuelo.
- **Guardado y códigos `FE1-`:** solo se guardan los trozos con algo, cada uno comprimido. Hace falta una migración que convierta la rejilla vieja en trozos, y los códigos de escenario guardan su recuadro, no el mundo entero.
- **Lo que mide distancias en celdas** (alcance de las civilizaciones, supernovas peligrosas, rayos gamma) sigue igual, porque ya trabaja con posiciones y no con la rejilla.

**Tareas de programación**

- [x] M · Medir antes de tocar: con el panel de rendimiento que ya hay (src/render/perf: tecla `f`, `?bench=region`), cuánto cuesta hoy el gas por celda y la gravedad por cuerpo, y cuántas celdas y cuerpos aguanta el móvil del diseñador a 60 fotogramas por segundo. Esa cifra decide el tamaño de los trozos y el máximo de cuerpos activos.
- [x] M · Gas por trozos en `src/sim/chunks.ts`: crear, borrar y recorrer trozos; difusión y deriva entre trozos vecinos; mismas funciones de fuera (pintar, comprimir, sembrar, expulsar), así que el resto de la simulación no se entera del cambio.
- [x] M · Trozos dormidos y despertar: un trozo se duerme si no tiene cuerpos vivos ni gas en movimiento y nadie lo mira; se despierta al pintar en él, al entrar un cuerpo o al acercarse la cámara.
- [x] M · Rejilla espacial para gravedad y choques, con prueba de que da los mismos resultados que el cálculo de todos contra todos en un caso pequeño.
- [x] M · Cámara sin límites con zoom amplio (de ×6 a ver todo lo creado), dibujo por niveles de detalle y minimapa en una esquina que enseña dónde hay cosas y permite saltar tocándolo; botón «volver al centro».
- [x] M · Tamaños de mundo en `rules.json` (`map.size`: pequeño = el de hoy, mediano, grande, infinito) con bordes suaves que frenan y devuelven a los cuerpos; en infinito, los cuerpos muy lejos de todo lo demás se apuntan en el diario («se pierde en el vacío») y dejan de simularse.
- [x] M · Guardado por trozos con migración desde el formato de la rejilla única, y prueba que carga una partida de la fase 6 sin cambios en las estrellas ni en el gas.
- [x] M · Pruebas: misma masa total antes y después de pasar gas entre trozos; un trozo dormido no cambia y uno despertado sigue igual que si no hubiera dormido (en un caso sin cuerpos); la rejilla espacial da la misma gravedad que el cálculo completo; los bordes devuelven a un cuerpo; la migración del guardado conserva todo; rendimiento con el máximo de cuerpos activos por debajo del umbral medido.
- [ ] E · Cúmulos y nubes de gas primordial ya repartidos al empezar una partida grande (opcional en la pantalla de nueva partida), para que no esté todo vacío.
- [ ] E · Marcadores: el jugador pone nombre a una zona («Nebulosa del Dragón») y aparece en el minimapa.
- [ ] E · Vista de galaxia: al alejarse del todo, los cúmulos se ven como brazos de una espiral dibujada a mano por el diseñador.
- [x] M · Galaxias alrededor de un agujero negro (pedido del diseñador): la gravedad y Órbita ya llegan más lejos con la masa (`physics.reachByMass`); falta que un centro masivo admita muchas más estrellas que `multiples.maxStars` (hoy 5), que con el mapa grande el tope de `reachByMass.maxScale` suba, y que muchas órbitas alrededor del mismo centro no cuesten de más (la rejilla espacial).

- [x] M · (14 nov, idea del hijo del diseñador.) Interestelares sin límite de alcance (docs/gdd/07-vida.md, «Interestelares y galácticas»): `updateClaims` en expansion.ts busca el sistema más cercano sin el tope `reachCells`, y la expansión se hace con una nave (`world.ships`: origen, destino, salida y llegada) que tarda en proporción a la distancia (`life.expansion.shipCellsPerMy`), se dibuja como un punto sobre la ruta y se resuelve al llegar con lo de siempre (colonia, asentarse o guerra). Si al llegar el destino ya no sirve, la nave busca el siguiente libre más cercano. Hay una nave por civilización y la ficha dice «Nave hacia X: llega en Y M años». Va en esta fase porque, con el mapa grande, buscar en todo el mapa tiene que ser barato (rejilla espacial o recorrer solo los sistemas vivos). Migración del guardado (`ships` vacío). Pruebas: elige el más cercano aunque esté a 100 celdas, tarda lo que dice la regla y cambia de destino si el suyo se ocupa.
- [x] M · (14 nov, idea del hijo del diseñador.) Etapa Galáctica después de Interestelar (docs/gdd/07-vida.md): una entrada nueva en `life.stages` con requisitos de elementos, un mínimo de sistemas (un requisito nuevo del árbol de etapas, `systems`) y su laboratorio. Sus habilidades nuevas van en `life.abilities`, cada una como un módulo registrado en una tabla (`src/sim/galactic/`): llegada al instante y varias expansiones a la vez (`galacticShips`), apartar su estrella de un peligro con Empujar, encender una estrella con Comprimir cuando el gas basta, formar un planeta con el polvo de un sistema suyo y reciclar en polvo un planeta sin vida propia para formar otro. Todas reutilizan las funciones de la simulación, cada una con su evento, su efecto visible y su ritmo en rules.json. Pruebas: no llega sin los sistemas ni sin los elementos; cada habilidad hace exactamente lo mismo que su poder del dios; reciclar nunca toca un planeta con vida.
- [x] M · (14 nov, pedido del diseñador.) Vista geopolítica (docs/gdd/13-interfaz.md). La regla pura de influencia va en src/rules/geo.ts: fuerza por sistema (población más planetas), radio según la fuerza y la etapa, y en cada punto la civilización dominante o la pareja disputada, con sus números en `geo`. La capa se dibuja en los dos renders, a baja resolución (una muestra cada pocas celdas), con rayado en las zonas disputadas y parpadeo si hay guerra. Se enciende sola por debajo de un nivel de zoom y también desde la leyenda del modo grilla. Solo se recalcula cuando llega un evento de civilización (`civ_claimed`, `war`, `civ_stage`, `civ_died`…), suscrita al diario. Pruebas: una civilización sola pinta su zona y nada más; entre dos, gana la de más planetas y población; con fuerzas parecidas sale disputada; una civilización muerta desaparece del velo.
- [x] M · (14 nov, pedido del diseñador: la Galáctica lo conquistaba todo y el juego caía a 2 fps.) Rendimiento con muchas colonias (panspermia que miraba planetas × planetas × findBody; findBody con índice; geopolítica por cubos y como mucho cada EVENT_SECONDS; rutas y anillos solo en pantalla) y balance: freno por tamaño (`expansion.sprawlFrom`/`sprawlSystems`) y secesión (`expansion.secession`, src/sim/secession.ts, evento `civ_seceded`). Pruebas en tests/galacticBalance.test.ts.

**Tareas del diseñador**

- [ ] (14 nov.) Números del freno y la secesión (`expansion.sprawlFrom`, `sprawlSystems`, `secession`): ¿la nueva empieza una etapa por debajo? ¿Cuánto se lleva?
- [ ] (14 nov.) Números de la vista geopolítica (`geo`), el nivel de zoom en que se enciende y cómo se ven el rayado y la frontera.
- [ ] (14 nov.) Decidir los números de las galácticas (elementos, sistemas mínimos y ritmo de cada habilidad) y la velocidad de las naves interestelares; nombre, color y medalla de la etapa y posibles logros (por ejemplo, el primer planeta forjado por una civilización).
- [ ] (De la fase 6.) Diseñar al menos tres escenarios propios con el editor.
- [ ] (De la fase 6.) Probar los QR con dos amigos en móviles distintos y apuntar lo que no entienden.
- [ ] (De la fase 6.) Escribir las descripciones de las leyes (una frase cada una, qué pasa si la subes o la bajas).
- [ ] (De la fase 6.) Medallas G, H y de órbitas, los iconos de título y repasar los precios de la tienda (`data/shop.json`).
- [ ] (De la fase 6.) Probar en el móvil: cámara y foto, Compartir y Guardar imagen en la APK, el taller del editor, los cuatro escenarios y el año en la ficha.
- [x] Decidir los tamaños de mundo y si el infinito se ofrece desde el principio o se desbloquea (por ejemplo, con el rango Dios de las estrellas).
- [ ] Dibujar el aspecto de un cúmulo visto desde muy lejos. (El minimapa y el icono de «volver al centro» los hizo Claude a petición del diseñador, 14 nov.)
- [ ] Probar a perderse: ¿se encuentra uno a sí mismo sin ayuda? Apuntar qué falta.

**Peticiones de ejemplo para Claude Code**

> Lee el estado de docs/fases/fase-08.md. Antes de cambiar nada, mide en el móvil cuánto cuesta la difusión del gas por celda y la gravedad por cuerpo, y propón el tamaño de trozo y el máximo de cuerpos activos con esos números.

> Implementa src/sim/chunks.ts con el gas por trozos, manteniendo las mismas funciones que usa hoy la simulación. Prueba que la masa total se conserva al difundir entre trozos y que un trozo vacío se borra.

> Añade la cámara sin límites con niveles de detalle y el minimapa, y los tamaños de mundo de rules.json con bordes suaves. Mantén cada archivo por debajo de 1.000 líneas.

**Hecho cuando** un universo grande con cien cuerpos repartidos va fluido en el móvil del diseñador, el minimapa lleva de un cúmulo a otro, una partida guardada antes de esta fase carga igual, y las pruebas de trozos, gravedad y guardado pasan.

## Estado y siguiente paso

Hecho (13–14 nov), con pruebas: gas por trozos, trozos dormidos, pasos por tiempo, rejilla
espacial, cuerpos activos; tamaños e infinito; bordes, vacío, guardado por trozos; cámara, minimapa
y botón casa; naves interestelares; grilla; supermasivo y galaxias; barras solo icono; etapa
Galáctica provisional. Commits 694a4bf, b61fd61, a57e464, ab66852 y fd99efd.
En el commit del 16 nov: vista geopolítica (rules/geo.ts, sim/geo.ts, render/geoLayer.ts); rendimiento y
balance de los imperios (sim/panspermia.ts, sim/state.ts findBody, render/civLayer.ts, geoLayer
por cubos; freno `claimIntervalYears` en rules/civs.ts; secesión en sim/secession.ts con `newCiv`,
historia `seceded`, diario, aviso y fx/secession.ts; tests/galacticBalance.test.ts).
Medido (300 estrellas): la comprobación de la vida con 188 sistemas pasó de ~60 ms a ~2 ms; con el
balance, la mayor ronda los 22–34 sistemas y aparecen rivales.
Abierto: números de la Galáctica, de `geo`, del freno y la secesión (provisionales); «estrellas
con su bandera», medalla de la etapa; escenarios/FE1- de un infinito.
Confirmado (17 nov): el diseñador probó la galáctica en el navegador con la escena
`?bench=galactic` (galáctica de 40 sistemas y tres rivales; no toca la partida guardada).
Siguiente: los números provisionales de arriba (tareas del diseñador) o pasar a la fase 9.
