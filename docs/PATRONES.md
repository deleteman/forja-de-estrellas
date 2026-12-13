# Patrones de gameplay y correcciones

Este archivo se carga en cada sesión (lo importa CLAUDE.md). Tiene dos partes: los patrones de
juego que el diseñador ya confirmó y el registro de correcciones. Cada entrada es corta y se puede
comprobar. Si una corrección se repite o vale para más de un caso, se convierte en patrón y se
borra del registro. El archivo no debe pasar de 150 líneas: al acercarse, se juntan las entradas
parecidas.

## Patrones de gameplay

- **Lo que cambia se ve.** Todo cambio de la simulación que afecte al jugador tiene un efecto
  visible (surfaceFx, planetAlarms, flareLayer o un aviso) y una entrada en la historia del planeta
  o en el diario. Un número que solo cambia en una ficha no basta.
- **Si algo no avanza, la ficha dice por qué.** Ejemplos: «atascada: falta X», «Bombardeo: quedan
  X M años». El jugador nunca tiene que adivinar por qué no aparece la vida o no sube la etapa.
- **Los efectos del dios corren en segundos reales, también en pausa** (choques, cometas,
  asteroides). Su resultado llega al terminar la animación, no al tocar.
- **Derivar antes que guardar.** Lo que sale del tiempo y la semilla (vida en la superficie,
  decoración, nubes) no se guarda. Solo se guardan las ediciones del jugador y lo que no se puede
  recalcular.
- **El azar nuevo usa su propia semilla** (hashSeed) para no mover el del mundo: añadir algo no
  cambia lo que pasaba en una partida con la misma semilla.
- **Los poderes y los pinceles reutilizan las funciones de la simulación**, nunca un camino
  propio: sembrar con el pincel es Sembrar vida, con sus mismas condiciones y su mismo logro.
- **Las civilizaciones se defienden según su etapa**, con umbrales en `life.abilities`, nunca con
  comprobaciones sueltas en el código.
- **Nada se salta las reglas de la vida ni los elementos.** Un poder adelanta o ayuda; no regala
  una etapa sin sus elementos.
- **Cada contenido nuevo es una entrada en una tabla** (estrategia registrada) y sus números van en
  `data/`.

## Registro de correcciones

Formato: `- AAAA-MM-DD · área · Lo que hice mal → Regla a seguir (cómo comprobarlo).`

- 2026-11-09 · interfaz · La masa de la Estrella del editor solo salía en un aviso al volver a
  tocar el botón → Toda opción de un poder (masa, tipo, personalidad) se ve mientras está elegido:
  fila de botones encima de la barra con la elegida marcada, como la de Tribu (comprobar: con el
  poder elegido se sabe qué se va a poner sin tocar nada).
- 2026-11-09 · compartir · Enseñé y pedí los códigos con `window.prompt`, que recorta los textos
  largos (el código llegó con «...» en medio) → Los textos largos van en un diálogo HTML propio con
  `<textarea>`, nunca en prompt/alert; un código con caracteres que no son base64url se rechaza
  diciendo que llegó cortado (prueba en tests/share.test.ts).
- 2026-11-10 · interfaz · Iba a poner el botón de la Tienda en la barra de arriba del mapa → La
  tienda se abre desde la pantalla de logros (el polvo se gana y se gasta en el mismo sitio); antes
  de añadir un botón nuevo al mapa, pregunta dónde va (comprobar: el mapa no gana botones sin que
  el diseñador lo pida).
- 2026-11-10 · tienda · Puse en venta dos artículos con el mismo nombre (Plaga del mapa y Plaga de
  la superficie) → En la tienda, un nombre es un solo artículo; si dos poderes se llaman igual, se
  juntan o se renombran antes de venderlos (prueba en tests/shop.test.ts: nombres sin repetir).
- 2026-11-11 · editor · El editor editaba la partida de verdad (lo puesto se quedaba en ella y se
  guardaba solo; «Continuar» volvía al editor) → Lo que se diseña va en su taller, aparte de la
  partida: Probar arranca el diseño sin cambiarlo y Salir vuelve a la partida intacta (prueba en
  tests/workshop.test.ts: entrar, editar, probar y salir no tocan la partida guardada).
- 2026-11-13 · textos · Escribí una lección que no se entendía («los planetas en resonancia se
  tiran a la vez y se ordenan») → Una lección cuenta un hecho concreto con un ejemplo real que se
  entienda sin saber física, en una línea (comprobar: se lee en voz alta y se entiende a la primera).
- 2026-11-14 · render · El gas fino se veía más oscuro que el espacio (la opacidad se aplicaba dos
  veces: color × brillo y además alfa), así que al pintar alejado parecía que no había gas → Una
  imagen RGBA se guarda sin premultiplicar y quien la dibuja aplica el alfa una sola vez; todo lo
  que brilla compuesto sobre el fondo da algo igual o más claro que el fondo (prueba en
  tests/regionRender.test.ts: «el gas fino nunca se ve más oscuro que el espacio»).
- 2026-11-14 · render · El modo grilla seguía recortado a `rules.map` (la zona del principio) y en
  el infinito no se veía al moverse → Lo que se dibuja en el mapa se recorre por lo que ve la
  cámara, nunca por el tamaño del mapa, y de lejos tiene un dibujo barato (anillos, color medio)
  (prueba en tests/gridRanges.test.ts: «la grilla sigue a la cámara»).
- 2026-11-14 · interfaz · El minimapa llevaba la cámara a la celda exacta del dedo, pero cada
  píxel abarcaba cientos de celdas: tocando el punto de una galaxia se caía al lado y no se veía
  nada; y la cámara dejaba ir más allá del tope del gas, donde no se puede pintar (primero topé el
  centro de la vista y media pantalla seguía fuera) → Un control que resume mucho espacio en poco
  lleva a lo que enseña (imán a lo creado más cercano), no a la coordenada bruta; y lo que se ve
  (el recuadro entero, no su centro) nunca sale de donde se puede hacer algo (prueba en
  tests/minimap.test.ts: «tocar junto a lo creado lleva justo encima» y «el tope del gas»).
- 2026-11-14 · grilla · El supermasivo atrae hasta `supermassive.reachCells` (300) pero la grilla
  pintaba su gravedad como la de un agujero normal (unas 40 celdas), y Órbita dibujaba sobre él los
  alcances de una pareja → Lo que dibuja un rango (grilla o poder) sale de la misma función o
  número que usa la física, nunca de una fórmula aparte; al añadir un caso nuevo a la física, busca
  todo lo que dibuja ese alcance (pruebas en tests/galaxy.test.ts: «la grilla pinta su alcance de
  verdad» y «Órbita dibuja su alcance de verdad»).
- 2026-11-14 · interfaz · Achiqué la barra de poderes a 26 px solo con icono, pero la barra de la
  superficie usa la misma disposición y seguía con texto, que se solapaba con el icono → Al cambiar
  algo compartido (powerBarLayout, BAR_BUTTON), busca a todos los que lo usan y adáptalos en el
  mismo cambio (prueba en tests/uiLayout.test.ts: «barra de la superficie»).
- 2026-11-28 · escritorio · Saqué dos paquetes de Mac (arm64 y x64) y la carpeta «mac» era la de
  Intel: en un M3 se abrió esa, iba por Rosetta y bajaba de 10 fps → Un paquete por sistema, sin
  elegir arquitectura: en Mac, `universal` (comprobar: `file` del ejecutable dice «universal binary»
  con arm64 y x86_64, y en desktop/ hay un solo .zip de Mac).
- 2026-11-28 · escritorio · Di por bueno el paquete de Mac midiendo con el Electron de node_modules
  y tomé un «no imprime nada» como prueba del fusible, pero el .app tenía la firma rota (los
  fusibles tocan el binario y `identity: null` no vuelve a firmar) y en Apple Silicon moría al
  abrir → Lo que se entrega se comprueba abriendo el paquete mismo: `codesign --verify --deep
  --strict` y la app sigue viva unos segundos después de abrirla; la ausencia de salida no prueba
  nada (comprobar: los dos pasos sobre desktop/mac-universal/*.app antes de decir que funciona).
- 2026-11-27 · plan · Metí una tarea nueva en la fase 8, ya terminada, porque el índice de
  docs/PLAN.md la seguía llamando «Siguiente» → Una tarea nueva va en la fase en curso, que es la
  del último commit y la de la rama (comprobar: `git log -1` dice «Fase N:» y la tarea va en
  docs/fases/fase-N.md).
- 2026-11-29 · render · Recorté las rutas de las civilizaciones a la pantalla pero no el camino de
  las naves: una flota galáctica con zoom pintaba decenas de miles de puntos fuera y bajaba a 1 fps
  → Todo lo que se dibuja a lo largo de un segmento del mapa pasa por `visibleSpan` (comprobar: con
  zoom, el número de rects no depende del largo del camino; prueba en tests/ships.test.ts).
- 2026-11-29 · interfaz · La gráfica de clima solo salía en planetas con vida (las muestras de
  `planet.stats` solo se tomaban con vida), y el clima se mueve también sin ella → Lo que dibuja
  un número que tiene todo planeta se muestrea y se enseña donde ese número se mueve, no donde
  estaba la gráfica vecina (comprobar: un planeta sin vida con clima ≠ 0 enseña su gráfica;
  prueba en tests/climateGraph.test.ts).
- 2026-11-29 · nombres · Las civilizaciones nacidas por secesión (`civ_seceded`) no salían en
  Nombres, que solo escuchaba `civ_born` → Al añadir otra forma de crear algo con nombre, búscalo en
  NAMING de journal/named.ts (comprobar: toda llamada a `newCiv` acaba en la lista).
- 2026-11-29 · render · Hice las lunas de la vista de sistema de 1 a 3 px y dejé los planetas
  creciendo más despacio que el zoom (zoom^0,75): a ×4-×5 casi no se veían → Lo que el zoom acerca
  para tocarlo crece al menos como el zoom (`bodyScale` lineal; una luna a ×4 mide 5 px o más) y
  su tamaño se decide mirando el zoom al que se usa, no el de partida (prueba en
  tests/moonView.test.ts: «a ×4 una luna mide al menos 5 px» y tests/systemZoom.test.ts).
- 2026-11-29 · render · Hice tocables las lunas pero el cometa y el asteroide lanzados a una luna
  seguían volando al punto de su planeta (bolideLayer usaba `planetPosition`, que no sabe de lunas)
  → Al hacer tocable un cuerpo nuevo, todo lo que dibuja algo llegando a él saca su sitio de una sola
  función (`bodyOnScreen` de render/moonView.ts), nunca de la del planeta (prueba en
  tests/moonView.test.ts: «el cometa lanzado a una luna acaba en la luna»).
- 2026-11-29 · render · Hice crecer los planetas ×10 con el zoom sin rehacer su dibujo: de cerca
  eran discos lisos con un cuadrado de detalle, peor que nunca en los gigantes → Al dejar que algo
  se vea más grande, su dibujo a ese tamaño se rehace en el mismo cambio (de cerca, la superficie de
  verdad como globo: render/planetGlobe.ts), y se repasan todos los tipos, no solo el que se ve
  (prueba en tests/planetGlobe.test.ts: «de cerca, cada tipo enseña su superficie»).
- 2026-11-29 · fichas · La ficha de una luna enseñaba el año de su planeta y su distancia a la
  estrella → Un cuerpo que gira alrededor de otro dice lo de su propia órbita (la luna: cuánto tarda
  en dar la vuelta a su planeta y a qué distancia de él); al reutilizar una ficha para un cuerpo
  nuevo, se repasa fila a fila qué significa para él (prueba en tests/moonOrbit.test.ts).
- 2026-12-12 · logros · Añadí Luna verde, Jardineros y Manos a la obra con la lección vacía porque
  el GDD no la traía (y había 15 más así) → Ningún logro sin lección, nunca: si el GDD no la da, se
  escribe una (un hecho real con ejemplo, en una línea) y se avisa al diseñador para que la revise
  (prueba en tests/achievements.test.ts: «todo logro tiene su lección»).
- 2026-12-12 · arte · Pasé los dibujos de los edificios al 1-bit de Kenney porque es lo que ya
  usa la superficie → El arte nuevo de la superficie viva va hacia el estilo WorldBox: color tipo
  16 bits, contorno oscuro, luz arriba a la izquierda; Kenney es provisional y no es la referencia
  (comprobar: un sprite nuevo tiene color propio y no depende del tinte).
- 2026-12-12 · arte · Hice las variantes de los edificios por especie cambiando solo colores y un
  remate → Lo que distingue a una especie (o a una etapa) es la forma: silueta, proporciones y
  detalles propios; el color acompaña. Si no hay dibujo, se proponen ideas de forma al diseñador
  antes de generar nada (comprobar: en blanco y negro, cada especie se reconoce por su silueta).
- 2026-12-12 · arte · Leí la ciudad galáctica reptiliana como un caparazón cerrado con una grieta,
  y era una cúpula sobre un cráter con las ventanas en sus paredes → Si un dibujo tiene más de una
  lectura (qué es tapa y qué es hueco, qué es sombra y qué es lava), se dice la lectura y se pregunta
  antes de dibujarlo (comprobar: la tabla de «qué es cada dibujo» va al diseñador antes del sprite).
  Reforzada el mismo día: dije que el brazo del humano espacial era «pinzas de mantis», no esperé
  respuesta y era una garra de tres dedos. Decir la lectura no basta: se espera la confirmación
  antes de dibujar lo dudoso (forma de una mano, de un arma, de una pieza que puede ser dos cosas).
- 2026-12-12 · arte · Las versiones en detalle (×3) tenían contorno de 1 px y motas al azar por
  píxel: parecían dibujadas a mano, no WorldBox → El contorno crece con la escala (3 px a ×3, el
  diseñador lo quiere grueso; el lienzo gana ese margen), el
  color va en zonas planas de 2-3 tonos y solo hay texturas con forma (ladrillo, teja, celda), nunca
  ruido por píxel (comprobar: ningún `hsh(x, y, …)` por píxel suelto en scripts/sprites/).

