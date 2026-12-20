# Patrones de gameplay y correcciones

Este archivo se carga en cada sesión (lo importa CLAUDE.md). Tiene dos partes: los patrones de
juego que el diseñador ya confirmó y el registro de correcciones. Cada entrada es corta y se puede
comprobar. Si una corrección se repite o vale para más de un caso, se convierte en patrón y se
borra del registro. El archivo no debe pasar de 150 líneas: al acercarse, se juntan las entradas
parecidas.

## Patrones de gameplay

- **Lo que cambia se ve.** Todo cambio de la simulación que afecte al jugador tiene un efecto
  visible (surfaceFx, planetAlarms, flareLayer o un aviso) y una entrada en la historia del planeta
  o en el diario. Un número que solo cambia en una ficha no basta. Reforzado 15 dic: líder y
  notables solo se notaban en su ficha → marca en el mapa; y la líder destituida no perdía su ánimo
  ni lo contaba → una acción que quita algo a otra persona se lo quita y lo apunta en su historia.
  Reforzado 15 dic (reacciones): de noche la gente llevaba un dibujo («enciende la luz») sin luz de
  verdad ni nada en su historia → un dibujo sobre alguien es algo que hace de verdad y su historia
  lo dice; lo de cada día se apunta sin repetir la línea (tests/reactions.test.ts «noche»).
- **Si algo no avanza, la ficha dice por qué.** Ejemplos: «atascada: falta X», «Bombardeo: quedan
  X M años». El jugador nunca tiene que adivinar por qué no aparece la vida o no sube la etapa.
- **Los efectos del dios corren en segundos reales, también en pausa** (choques, cometas,
  asteroides). Su resultado llega al terminar la animación, no al tocar.
- **Derivar antes que guardar.** Lo que sale del tiempo y la semilla (vida en la superficie,
  decoración, nubes) no se guarda. Solo se guardan las ediciones del jugador y lo que no se puede
  recalcular. Reforzado 15 dic (dos veces): la edad se fijaba al nacer, y luego salía de
  `world.year`, que va a saltos de stepYears (1000) → lo que depende del tiempo se calcula cada vez
  con `world.year + pendingYears`, el año que enseña el reloj (tests/surfaceView.test.ts).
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
- **Lo que se ve de cerca se redibuja a ese tamaño, con todo lo de debajo.** Al dejar que algo crezca
  con el zoom se rehace su dibujo (planetas: globo de verdad, tests/planetGlobe.test.ts) y su suelo al
  mismo detalle (pueblos: textura, bordes fundidos, sombra al pie, tests/townGround.test.ts); un
  color liso solo es reserva mientras se hornea. Se repasan todos los tipos, no solo el que se ve.
  Reforzado 13 dic: la nieve de las estaciones iba en cuadrados lisos sobre el suelo de 48 px → lo
  que cambia el bioma un rato entra en tileLooks como un bioma más (tests/seasonGround.test.ts).

## Registro de correcciones

Formato: `- AAAA-MM-DD · área · Lo que hice mal → Regla a seguir (cómo comprobarlo).`

- 2026-12-13 · render · En el suelo a 48 px, el agua que entra por la costa llevaba un color propio
  (el del mar con el sombreado de la tierra, sin microbios ni olas) y el río solo cambiaba de color
  sobre el dibujo del pasto, recto → Lo que entra por un borde copia a la casilla vecina (su color y
  su animación), y lo que se pinta «como otra cosa» (río = agua) usa también su dibujo y sus bordes
  (comprobar: en tests/surfaceDetail.test.ts el color de lo que entra es el `fill` de la vecina y el
  río lleva el dibujo del agua y orillas).
- 2026-12-16 · render · Entre la nieve de las estaciones y el bosque entraban dos parejas a la vez
  (copas en la nieve y el hielo, con grietas de mar helado y línea recta, en el bosque) → Por un
  borde entra solo un lado: al añadir una pareja o un bioma que la active, se mira que su vecina
  no entre ya en ella (tests/surfaceDetail.test.ts «nunca entran las dos casillas una en la otra»).
- 2026-12-16 · animales · Puse a saltos a peces, ballenas y aves, que antes nadaban y volaban
  seguido → En tierra a saltos; en agua y aire, deslizándose y ondulando; antes de cambiar cómo se
  mueve algo que ya se veía, se mira cómo era (tests/fauna.test.ts «nadan y vuelan»).
- 2026-11-09 · interfaz · La masa de la Estrella del editor solo salía en un aviso al volver a
  tocar el botón → Toda opción de un poder (masa, tipo, personalidad) se ve mientras está elegido:
  fila de botones encima de la barra con la elegida marcada, como la de Tribu (comprobar: con el
  poder elegido se sabe qué se va a poner sin tocar nada). Reforzada 15 dic: en la ficha de una
  persona, Rasgo y Oficio abrían opciones y los demás botones aplicaban sin avisar → en una fila,
  lo que abre opciones se distingue de lo que aplica, y lo que aplica responde a la vista.
- 2026-12-16 · interfaz · El cerrar de la ficha de una persona llevaba el dibujo de la X y además
  el texto «x» → Un botón con icono que ya dice lo que hace no repite su texto; se copia el aspecto
  de los cerrar que ya hay (`{ icon: 'close' }`) (tests/closeButton.test.ts). Reforzada 20 dic:
  tocar a alguien abría su ficha y además el globo de la casilla con su retrato y nombre → lo que
  abre un panel completo no deja además el aviso corto de antes (tests/personTap.test.ts).
- 2026-12-20 · render · El barco daba vueltas de 1,6 casillas alrededor del puerto sin mirar el
  suelo y los peces solo miraban que su casilla fuera mar: los dos pasaban sobre la orilla dibujada
  → Lo que va por el agua se queda a un margen de toda tierra (rules/shore.ts `openWater`, con su
  número en rules.json), no solo en una casilla de mar (tests/shore.test.ts, tests/fauna.test.ts).
- 2026-12-20 · textos · «Desciende de X (2.ª generación)» salía con «?»: la fuente 3×5 no tiene
  «ª» (ni «;» ni «×») → Todo texto nuevo que se ve en pantalla se escribe con lo que tiene la fuente
  y su prueba lo pasa por `glyphKey` (tests/lineage.test.ts «se pueden escribir con la fuente»).
- 2026-11-09 · compartir · Enseñé y pedí los códigos con `window.prompt`, que recorta los textos
  largos (el código llegó con «...» en medio) → Los textos largos van en un diálogo HTML propio con
  `<textarea>`, nunca en prompt/alert; un código con caracteres que no son base64url se rechaza
  diciendo que llegó cortado (prueba en tests/share.test.ts).
- 2026-11-10 · tienda · Iba a poner su botón en la barra del mapa y vendí dos artículos con el
  mismo nombre → La tienda se abre desde Logros y el mapa no gana botones sin preguntar dónde van;
  un nombre es un solo artículo (prueba en tests/shop.test.ts: nombres sin repetir).
- 2026-11-11 · editor · El editor editaba la partida de verdad (lo puesto se quedaba en ella y se
  guardaba solo; «Continuar» volvía al editor) → Lo que se diseña va en su taller, aparte de la
  partida: Probar arranca el diseño sin cambiarlo y Salir vuelve a la partida intacta (prueba en
  tests/workshop.test.ts: entrar, editar, probar y salir no tocan la partida guardada).
- 2026-11-13 · textos · Escribí una lección que no se entendía → Una lección cuenta un hecho
  concreto con un ejemplo real, en una línea (comprobar: se lee en voz alta y se entiende).
- 2026-11-14 · render · El gas fino se veía más oscuro que el espacio (la opacidad se aplicaba dos
  veces: color × brillo y además alfa), así que al pintar alejado parecía que no había gas → Una
  imagen RGBA se guarda sin premultiplicar y quien la dibuja aplica el alfa una sola vez; todo lo
  que brilla compuesto sobre el fondo da algo igual o más claro que el fondo (prueba en
  tests/regionRender.test.ts: «el gas fino nunca se ve más oscuro que el espacio»).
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
- 2026-11-28 · escritorio · Saqué dos paquetes de Mac (la carpeta «mac» era la de Intel e iba por
  Rosetta) y lo di por bueno midiendo con el Electron de node_modules, con la firma del .app rota
  por los fusibles → Un paquete por sistema (`universal` en Mac) y lo que se entrega se comprueba
  abriendo el paquete mismo; no imprimir nada no prueba nada (comprobar: `file` dice «universal
  binary», un solo .zip de Mac, `codesign --verify --deep --strict` y la app sigue viva al abrirla).
- 2026-11-27 · plan · Metí una tarea nueva en la fase 8, ya terminada, porque el índice de
  docs/PLAN.md la seguía llamando «Siguiente» → Una tarea nueva va en la fase en curso, que es la
  del último commit y la de la rama (comprobar: `git log -1` dice «Fase N:» y la tarea va en
  docs/fases/fase-N.md).
- 2026-11-14/29 · render · La grilla seguía recortada a `rules.map` y el camino de las naves se
  pintaba entero fuera de pantalla (1 fps) → Lo que se dibuja en el mapa se recorre por lo que ve la
  cámara (de lejos, un dibujo barato) y lo que va a lo largo de un segmento pasa por `visibleSpan`
  (tests/gridRanges.test.ts «la grilla sigue a la cámara», tests/ships.test.ts «con zoom»).
- 2026-11-29 · interfaz · La gráfica de clima solo salía en planetas con vida (las muestras de
  `planet.stats` solo se tomaban con vida), y el clima se mueve también sin ella → Lo que dibuja
  un número que tiene todo planeta se muestrea y se enseña donde ese número se mueve, no donde
  estaba la gráfica vecina (comprobar: un planeta sin vida con clima ≠ 0 enseña su gráfica;
  prueba en tests/climateGraph.test.ts).
- 2026-11-29 · nombres · Las civilizaciones nacidas por secesión (`civ_seceded`) no salían en
  Nombres, que solo escuchaba `civ_born` → Al añadir otra forma de crear algo con nombre, búscalo en
  NAMING de journal/named.ts (comprobar: toda llamada a `newCiv` acaba en la lista).
- 2026-11-29 · lunas · Lunas de 1 a 3 px con planetas creciendo más despacio que el zoom; cometas
  lanzados a una luna que volaban a su planeta (`planetPosition`); ficha de luna con el año y la
  distancia de su planeta → Al añadir un cuerpo tocable: crece al menos como el zoom (`bodyScale`
  lineal), todo lo que llega a él saca su sitio de `bodyOnScreen`, y su ficha se repasa fila a fila
  para que diga lo de su propia órbita (pruebas en tests/moonView.test.ts, tests/systemZoom.test.ts
  y tests/moonOrbit.test.ts).
- 2026-12-12 · logros · Añadí Luna verde, Jardineros y Manos a la obra con la lección vacía porque
  el GDD no la traía (y había 15 más así) → Ningún logro sin lección, nunca: si el GDD no la da, se
  escribe una (un hecho real con ejemplo, en una línea) y se avisa al diseñador para que la revise
  (prueba en tests/achievements.test.ts: «todo logro tiene su lección»).
- 2026-12-12 · arte · Pasé los dibujos de los edificios al 1-bit de Kenney porque es lo que ya
  usa la superficie → El arte nuevo de la superficie viva va hacia el estilo WorldBox: color tipo
  16 bits, contorno oscuro, luz arriba a la izquierda; Kenney es provisional y no es la referencia
  (comprobar: un sprite nuevo tiene color propio y no depende del tinte). Reforzada el 13 dic:
  propuse bajar el suelo de los pueblos a 16 px para que pegara con el mapa; cuando chocan dos
  estilos se sube lo viejo al nuevo, nunca se baja lo nuevo (todo el suelo pasa a 48 px por casilla).
- 2026-12-12 · arte · Hice las variantes por especie cambiando solo colores y un remate → Lo que
  distingue a una especie (o etapa) es la forma: silueta, proporciones, detalles; el color acompaña.
  Sin dibujo, se proponen formas antes de generar (comprobar: en blanco y negro se reconoce).
- 2026-12-12 · arte · Leí la ciudad galáctica reptiliana como un caparazón con una grieta y era una
  cúpula sobre un cráter (reforzada 20 dic: «estela» del barco, la hice puntos en V y eran ondas en
  el agua; un efecto pedido con una palabra también se describe antes) → Si un dibujo tiene más de una lectura (tapa o hueco, sombra o lava), se
  dice la lectura y se espera la confirmación antes de dibujarlo (comprobar: la tabla de «qué es
  cada dibujo» vuelve confirmada antes del sprite). Reforzada 14 dic: llamé «tres cuartos» a un
  reptiliano de perfil → tres cuartos = de frente girado: se ven los dos ojos y los dos hombros.
- 2026-12-12 · arte · Las versiones en detalle (×3) tenían contorno de 1 px y motas al azar por
  píxel: parecían dibujadas a mano, no WorldBox → El contorno crece con la escala (3 px a ×3), el
  color va en zonas planas de 2-3 tonos y solo hay texturas con forma (ladrillo, teja, celda), nunca
  ruido por píxel, tampoco en lo que se hornea en el juego (comprobar: ningún `hsh(x, y, …)` por
  píxel suelto en scripts/sprites/ ni `noise(x, y)` de tono por texel en render/surface/townGround.ts).
- 2026-12-13 · interfaz · Puse la fecha y «Reloj cercano» como texto suelto sobre el mapa (blanco y
  naranja), que no se leía según lo de detrás → Todo texto de la interfaz sobre la escena va sobre
  una placa oscura (`drawPlatedText`), nunca suelto (prueba en tests/closeClock.test.ts: «placa»).
  Reforzada: la segunda línea pisaba los datos del planeta, colocados con `y = 50` fijo → lo que va
  bajo algo que crece se coloca desde donde acaba eso (`belowTimeBar()`), nunca con un número.
  Reforzada 15 dic: la columna lateral (game.ts, se dibuja después) tapaba la ficha de la persona →
  un panel nuevo se coloca desde lo fijo que tiene al lado (`sideButtonsX()`) y una prueba lo
  comprueba (tests/personProfile.test.ts).
