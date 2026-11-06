# Forja de Estrellas
Juego web (TypeScript + Vite + Canvas 2D) para móvil. El diseño completo está en docs/GDD.md
y el plan por fases en docs/PLAN.md. Lee la sección del GDD que toque antes de implementar.

## Arquitectura y extensibilidad
- La simulación (src/sim, src/rules) no dibuja nada ni toca el DOM: produce estado y eventos.
- Usa patrones que permitan añadir contenido sin tocar lo existente: estrategia para los destinos
  de estrella y los tipos de planeta (un módulo por caso, registrados en una tabla), máquina de
  estados explícita para estrellas y civilizaciones, observador para el diario de eventos (quien
  necesita reaccionar se suscribe; la simulación no conoce a logros, render ni sonido),
  comando para los poderes (cada poder es un objeto con apply/undo) y fábrica para crear cuerpos.
- Añadir un elemento, un logro, un poder o un tipo de planeta nunca debe exigir modificar un
  switch central: se añade un archivo o una entrada en data/ y se registra.
- Ningún archivo supera las 1.000 líneas. Si uno se acerca, divídelo antes de seguir.
- Toda regla numérica lee sus números de data/rules.json, nunca constantes en el código.

## Pruebas (obligatorias)
- Cada iteración incluye pruebas unitarias (Vitest) de lo que añade o cambia. Sin pruebas no hay
  iteración terminada.
- Una iteración solo se da por cerrada con toda la suite en verde: ejecuta `npm test` al final y,
  si algo falla, arréglalo antes de dar la tarea por hecha. Nunca desactives ni borres una prueba
  para que pase.
- Toda regla numérica tiene prueba en tests/. Las pruebas se escriben con la regla, no después.

## Datos y permisos
- Los archivos de data/ y art/ son del diseñador: no los modifiques sin que te lo pidan.
- Los logros se definen en data/achievements.json con condiciones declarativas, nunca con código especial.
- Pide confirmación antes de añadir dependencias.

## Comandos
npm run dev -- --host   (servidor para el móvil)   npm test   npm run check   npm run build

## Notas del proyecto
- Resolución lógica: altura 256 y ancho que sigue a la pantalla, de 384 a 640 (src/render/screen.ts;
  más alta si la pantalla es más cuadrada que 3:2). `VIEW_W`/`VIEW_H` cambian en caliente: la
  interfaz se coloca respecto a ellos en cada fotograma, nunca en constantes calculadas al cargar.
  La cámara nunca deja ver fuera del mapa (`minZoom`). El texto usa la fuente pixel 3×5 de
  src/render/font.ts.
- Tiempo (src/sim/time.ts): a ×1, stepsPerSecond pasos de stepYears años. Más velocidad = más
  pasos por fotograma hasta maxStepsPerFrame; por encima, cada paso cubre más años.
  `step(world, rules, years, seconds)` mueve cuerpos y gas un paso y envejece `years`;
  `seconds` (tiempo real) lo usan el parpadeo de hierro y la nebulosa, que duran segundos de verdad.
- Estado del mundo en src/sim/state.ts; el paso en world.ts (que re-exporta state).
- Máquina de estados de la estrella: src/sim/star.ts + un módulo de destino por tipo en
  src/sim/fates/ (registry.ts). Choques: `resolveCollision` pura en src/sim/collisions.ts con una
  tabla de combos; interactions.ts los aplica (más desgarros, caníbales y Atraer).
- Gravedad entre cuerpos: reglas puras en src/rules/physics.ts (`gravityReach`, `gravityFactor`);
  llega entera hasta `physics.gravityRange` casillas y se apaga en `gravityFade`. Fuera de alcance
  no hay atracción ni órbita posible. Los dos alcances crecen con la masa del más pesado de la
  pareja (`reachScale`, `physics.reachByMass`, con tope); también el de Órbita (`bindReach` en
  rules/multiples.ts) y las zonas de gravedad del modo grilla (`RangeDef.cells(rules, body)`).
- Nucleosíntesis: fábricas en rules.json (`nucleosynthesis`), funciones puras en
  src/rules/nucleosynthesis.ts; src/sim/ejecta.ts reparte el gas y descubre elementos.
- Las composiciones tienen 9 posiciones: 8 grupos + el linaje (rules/groups.ts), que sirve para
  saber la generación de una estrella. El linaje no cuenta como masa.
- Los poderes (src/input/powers/) se aplican en tiempo real, también en pausa. Cada poder es un
  módulo registrado en registry.ts con su categoría (pestaña); los bloqueados llevan
  `requires: "power:..."`, que da un logro. Sus reglas están en src/sim/godPowers.ts.
- Comprimir sobre el vacío crea una protoestrella que se enciende al soltar; sobre una estrella
  existente la alimenta (evento `star_grew`).
- Eventos: `star_born` (con `starType`, porque `type` es el tipo de evento), `star_grew`,
  `star_named`, `gas_painted`, `star_phase`, `star_died`, `nebula`, `supernova`, `supernova_ia`,
  `kilonova`, `black_hole_merge`, `merge`, `tidal_disruption`, `cannibal`, `iron_touched`,
  `element_discovered`, `black_hole_placed`, `attract`. Se publican en el EventBus desde game.ts.
- Planetas (fase 3): reglas puras en src/rules/planets.ts; tipos como estrategias en
  src/rules/planetTypes/ (registry.ts, orden = prioridad). Simulación en src/sim/planets.ts:
  `world.planets` (con `hostId`), discos (`world.disks`) que se condensan en
  `planets.diskSeconds` segundos reales, reclasificación en cada paso según la fase de la estrella.
  Los poderes de planeta implementan `tapPlanet`/`dropPlanet`; la vista de sistema está en
  src/render/screens/systemView.ts (escala logarítmica en src/render/systemGeometry.ts).
- Composición: tras los 8 grupos van tres marcas que no son masa: linaje, carbono (parte del CNO)
  e hierro (parte del Ne–Fe). Cada fábrica de rules.json lleva `carbonShare`/`ironShare`.
- Elementos tardíos: rayos cósmicos (`world.late`, en ejecta.ts/lateElements.ts), desintegración
  (en planets.ts) y efímeros Tc/Pm (tocar una gigante roja en su ventana, lateElements.ts).
- Eventos de la fase 3: `disk_formed`, `planet_born`, `planet_type_changed` (con `cause`),
  `planet_ejected`, `moon_formed`, `planet_destroyed`, `planet_named`, `comet_hit`,
  `asteroid_gift`, `planet_heated`, `orbit_set`, `decay_elements`, `cosmic_rays`, `ephemeral_seen`.
- Vida (fase 4): reglas puras en src/rules/life.ts (cinco condiciones, requisitos de etapa como
  árbol `all`/`any` de números atómicos, laboratorio); simulación en src/sim/life.ts (contador de
  estabilidad cada `life.checkYears`, `planet.life`) y máquina de etapas en src/sim/civ.ts
  (`world.civs`). Las etapas están en rules.json `life.stages`; desde `civFrom` la etapa la lleva la
  civilización. Catástrofes como estrategias en src/sim/catastrophes.ts: la vida lee el diario por
  `seq` (cada evento lleva su número de orden). Recuentos de logros en src/sim/counts.ts.
- Estado de la vida (startLife/endLife/lifeStatus) en src/sim/lifeState.ts; expansión, guerras y
  vecinas en src/sim/expansion.ts (`civ.systems`, aliadas); poderes de vida en
  src/sim/lifePowers.ts; reglas puras de guerra/rayo/Plaga en src/rules/civs.ts. Las etapas desde
  las que se detecta, coloniza, reclama o sobrevive están en `life.abilities`. Un planeta destruido
  o expulsado lleva `lifeStageIndex` y la vida lo convierte en `life_ended` al leer el diario.
  Antes de borrar una interestelar se pregunta una vez por partida (input/powers/confirm.ts).
- Supernova de la propia estrella (`die` con `supernova`): `blastSystem` evapora los planetas a
  menos de `planets.supernovaVaporizeAU` × √L y expulsa al resto, todos con causa `supernova`.
  La vida de un planeta perdido acaba con la causa del evento del planeta.
- Borrar cuerpo (src/sim/erase.ts, poder `erase_body`): la estrella se deshace en gas con su
  composición en `powers.eraseRadius` celdas (`star_erased`), el agujero se evapora sin dejar gas
  (`black_hole_evaporated`), sus planetas salen despedidos (causa `host_erased`) y un planeta
  borrado es `planet_destroyed` con causa `erased`.
- Eventos de la fase 4 (hasta ahora): `life_started` (con `hostType`, `origin`), `life_ended`
  (`cause`, `stage`, `hostType`), `life_survived`, `civ_stage` (`stage`, `unstuck`; también
  microbios → vida compleja, con `civId` null), `civ_born` (`neighbors`), `civ_died`, `collapse`,
  `lab_element`, `civ_claimed` (`kind`: planet/system), `war` (`kind`: interstellar/neighbors),
  `alliance`, `plague`, `flare`, `grb_fired`, `system_swallowed`.
- Choques de planetas: Empujar sobre la órbita de otro crea un `Impact` (world.impacts) que avanza
  en segundos reales con `advanceImpacts` (llamado desde game.ts, también en pausa). Tabla pura
  en src/rules/planetImpacts.ts (fuerza = |ln(distancia nueva / vieja)|), efectos en
  src/sim/impacts.ts, dibujo en src/render/impactLayer.ts. Eventos `planet_launched`,
  `planet_impact` (`outcome`, `molten`), `belt_formed`, `rings_formed`. Cinturones en world.belts.
- Cometas y asteroides lanzados (src/sim/bolides.ts, `world.bolides`, tipos en `BOLIDE_KINDS`):
  viajan `planets.bolides.travelSeconds` segundos reales (también en pausa, `advanceBolides`
  desde game.ts) y su efecto (`cometHit`, `giftAsteroid`) llega al chocar. Dibujo en
  src/render/bolideLayer.ts (`BOLIDE_LOOKS`): el cometa con dos colas lejos de la estrella; el
  asteroide del color de la familia de su elemento.
- Índice de nombrados: src/journal/named.ts (`NamedIndex`, escucha `star_named`, `planet_named`,
  `civ_born`, `civ_named`; marca el año en que algo desaparece con `refresh(world)` tras cada
  tanda de eventos). Se guarda en la partida (`named`). Es la pestaña «Nombres» del diario
  (src/render/screens/namedList.ts).
- Choques de planetas, nivel `hard` (entre medio y brutal) y golpe rasante (`grazeChance`, tirado
  al resolver): resultados `strip`, `eject`, `giant_merge`, `brown_dwarf` (crea una enana marrón
  y la liga a la estrella). Tras cualquier resultado, escombros con vida (`life_started` con
  origen `debris`).
- Diario del dios: src/journal/ (Chronicle escucha el bus; plantillas del diseñador en
  data/journal.json con `where` como los logros; textos en journal/text.ts). Se guarda en la
  partida (`chronicle`). Pantalla en src/render/screens/diaryScreen.ts.
- Nombres y banderas: sílabas y paleta en data/names.json; generador puro con su propio azar en
  src/rules/names.ts (no mueve el del mundo); banderas en src/render/flags.ts. `civ_named`.
- Estrellas múltiples: estado y raíles en src/sim/starSystems.ts (`world.systems`, `body.systemId`,
  `orbitLimits`, `moveSystems` tras moveBodies); nacer/ligar/capturar/deshacer en
  src/sim/multiples.ts; interacciones de pareja como tabla en src/sim/multipleInteractions.ts (lee
  el diario por `world.systemSeq`); reglas puras en src/rules/multiples.ts (`rules.multiples`).
  Las de un mismo sistema no se atraen ni chocan. Planetas con `circumbinary` reciben la luz de la
  compañera (`body.companionL`). Vista: src/render/screens/systemCompanions.ts (sigue los ángulos
  del mapa, sin reloj propio: `pairOffsets`, `farAngle` desde el centro de la pareja, `farPoint`
  en una elipse que cabe en pantalla). Ninguna órbita sale del mapa: el centro rebota antes
  (`systemRadiusCells`, `fitCenter`) y Órbita no liga si no cabe (`outerOrbitFits`, `off_map`); mapa:
  src/render/systemLayer.ts. Eventos `system_formed`, `system_grew`, `mass_transfer`, `nova`,
  `inspiral`, `binary_merged`, `runaway_star`.
- Formación de sistemas con azar (`planets.formation`, funciones puras en rules/planets.ts): escala
  del sistema, ± planetas, júpiter caliente, rocoso helado, barras, lunas y anillos al nacer.
- Vista de sistema: datos de la estrella siempre a la izquierda (`starInfoLines`, la fase brilla al
  cambiar) y tocar la estrella abre su ficha. En la ficha de planeta, cada elemento es una casilla
  tocable con globo de nombre (`elementGrid`, `elementTip`).
- Mini mapa del planeta (src/render/planetMap.ts) en la ficha, y marcas de vida en la vista de
  sistema (src/render/lifeMarks.ts).
- Extras de la fase 4: personalidad de civilización (`life.personalities`, sesgos en
  rules/civs.ts), panspermia (src/sim/panspermia.ts, `life.panspermia`) y planetas errantes
  (src/sim/rogues.ts, world.rogues; `ejectPlanet` con posición los crea; `planet_captured`,
  `rogue_lost`).
- Superficie (fase 5): generación pura en src/rules/surface.ts (alturas con `world.mapSeed` + id del
  planeta, mar = `maxSea × (1 − e^(−agua × seaPerWater))`, biomas de data/surface.json en orden de
  prioridad); puente en src/sim/surface.ts; ediciones en `planet.surface` (casilla → `land`, `sea`
  o id de bioma); vista en src/render/screens/surfaceView.ts (botón en la ficha o doble toque).
- Vida en la superficie: reglas puras en src/rules/surfaceLife.ts (orden de llegada por Dijkstra
  con costes al azar con semilla; fracciones de mar y tierra cubiertas, ciudades por etapa en
  `surface.life.citiesPerStage`, fronteras de la ciudad más cercana). Nada se guarda: sale del
  tiempo transcurrido (src/sim/surface.ts, `surfaceLifeInput`). Escena común en
  src/render/surfaceScene.ts (`sceneOf`, caché); el mini mapa de la ficha es su miniatura.
- Pinceles de terreno: efectos en src/sim/surfaceEdit.ts (`SURFACE_TOOLS`, `paintSurface`); botones
  en src/input/surfaceTools.ts y barra en src/render/screens/surfaceToolbar.ts. Tras pintar, el
  agua se fija con `waterForSeaFraction` para que el nivel del mar no se mueva (solo cambia lo
  pintado); un planeta sin tierra ahoga su civilización (`life_ended` causa `flood`). Evento
  `surface_edited` (`tool`, `tiles`); el cambio de tipo lleva causa `surface`.
- Historia del planeta: además de lo físico apunta lo de su civilización (`civ`, `civ_stage` con
  `from` up/down y `cause`, `civ_end` con `cause`, `conquered`); `extinct` lleva `cause`. Textos y
  `isCatastrophe` en src/render/ui/planetHistory.ts.
- Cambios bruscos visibles: src/render/surfaceFx.ts (ruinas que arden, el mapa de antes fundiéndose,
  aviso con la entrada nueva de la historia, destello y sacudida si es catástrofe; si el planeta
  desaparece, la vista lo enseña ENDING_SECONDS antes de cerrarse) y src/render/planetAlarms.ts
  (anillo rojo en la vista de sistema). La vista de superficie tiene botón Historia.
- Fogonazos visibles: en la vista de sistema src/render/flareLayer.ts (protuberancia, onda hasta
  `radiusAU` y aviso «¡Fogonazo!»; SystemView.onEvent recibe los eventos desde game.ts); en el mapa,
  un chispazo en effects.ts. Toda enana roja viva tira sus fogonazos en cada comprobación de la
  vida (`rollFlares` en sim/life.ts, azar propio con hashSeed: no mueve el del mundo), haya vida o
  no; se calman con la edad (`flareActivity`). A la vida sin civilización un fogonazo la mata, la
  hace mutar (`life_mutated`, historia `mutation`) o resiste (historia `survived`), según
  `stars.flare` en rules.json. Las catástrofes reciben `roll()` para su azar.
- Guerra nuclear (autodestrucción en el Átomo): src/sim/nuclear.ts (`nuclearWar`). Cráteres
  (bioma `crater`, ediciones) donde estaban las ciudades, `planet.fallout` = año en que se disipa
  (`life.falloutMy`), solo quedan microbios. Con `inFallout` la vida no avanza ni aparece, no se
  siembra, coloniza ni llega la panspermia. Eventos `nuclear_war`, `fallout_ended`; historia
  `nuclear` y `fallout_end`. Se ve en surfaceFx (explosiones con hongo, cráteres que brillan, tono
  radiactivo de la escena) y en planetAlarms (explosiones y halo verde en la vista de sistema).
- Varias civilizaciones en un planeta: `planet.life.peoples` (civId + capital); `planetCivIds`,
  `civPlanets` y `leavePlanet` en civ.ts. Al perder una guerra, sus pueblos pasan a la ganadora.
- Guardado: src/save/ (formato versionado, SAVE_VERSION; si cambia, añadir una migración).
- Datos del diseñador: stars.json (tipos y fases), families.json, sources.json (pistas y textos
  de «forjado por primera vez»).
- En el navegador, `window.game` da acceso al juego para depurar.
- La versión que se ve en pantalla sale de package.json.
- GitHub Pages: el workflow pasa BASE_PATH=/<repo>/ a Vite; en local la base es /.
- Modo grilla del mapa (botón tras las velocidades o tecla `g`): src/render/gridLayer.ts dibuja las
  celdas y los rangos de la tabla RANGES (src/render/ranges.ts: un rango = una entrada con sus
  números de rules.json); la leyenda enciende/apaga cada uno y marca con `*` los que quedan dentro
  de la gravedad (`insideGravity`, `stableDistance`). Con una estrella elegida, solo los suyos.
- Zoom de la vista de sistema: src/render/systemZoom.ts escala el marco (rMin/rMax) desde la
  estrella y agranda planetas y estrella con `bodyScale` (zoom^BODY_GROWTH, más despacio que las
  órbitas; radio de planeta con `planetPx(p, f)` de systemGeometry.ts); el pellizco y la rueda van a `zoomTarget()` (cámara del mapa o la vista de sistema) y
  un panel con `onPan` se arrastra con un dedo.
- Colonias: la entrada `life` de la historia lleva el origen (`lifeOriginText`; la colonia con
  `who`, el nombre de la civilización). Desde `life.abilities.surviveClimate` el clima no mata la
  vida de una civilización (cúpulas). `tidySystems` quita los sistemas sin planetas suyos ni vida
  propia que proteger (`civ_abandoned`). Colonizar da un aviso general (render/ui/lifeNotices.ts).
- Ciudades en planetas hostiles: un pueblo con `domed` (civilización con surviveClimate) funda en
  tierra fértil si hay y, si no, en cualquier tierra (o sobre el agua si no hay tierra).
- Reclamar sistemas (`claimTarget` en expansion.ts): un planeta vacío de `colonyTypes` (antes el
  habitable, luego el más cercano a la estrella) y, si no hay, uno con vida propia. Igual que las
  colonias dentro de sus sistemas.
- Poner vida en una casilla: src/sim/placeLife.ts (`LIFE_PLACERS`: microbes, animals, tribe;
  `placeLife` devuelve el resultado y render/ui/lifeNotices.ts `placeLifeText` el aviso). Botones
  con `life: true` en input/surfaceTools.ts. `planet.life.tile` es la casilla desde la que se
  extiende la vida (`origin` del LifeLayerInput); la tribu deja su capital en `peoples[0].tile`.
  Animales emite `civ_stage` con causa `placed`.
- Logro Colonos de las estrellas: recuento `colonized_systems_of_biggest_civ` (sistemas que no son
  el natal donde la civilización tiene algún planeta, `colonizedSystems` en expansion.ts).
- Vida más visible: src/rules/surfaceDecor.ts (puro: ciudades con radio por etapa `cityRadius`,
  campos, caminos, puertos, peces y manadas con semilla; `fishDots`/`herdDots`/`shimmerOn`).
  La escena lleva `decor` y sus colores. Cada cosa que se ve (volcán, bosque, campos, ciudad,
  caminos, puertos, peces, manadas, brillo, iconos de ciudad) es un módulo en src/render/surface/
  (`SurfaceEntity`: `paintTile` para la textura, `draw` por capa `under`/`over`, `describe` para
  el toque) registrado en registry.ts. surfaceTexture.ts y surfaceCreatures.ts solo recorren la
  tabla; render/surfaceTip.ts dice qué hay donde se toca (también lo que se mueve). Qué tiene cada etapa (`fields`, `roads`, `ports`, `roadLights`) en
  data/surface.json `stages`; colores en `life`.
- Superficie a 192 × 96 casillas (SAVE_VERSION 12: la migración 11 → 12 pasa cada casilla vieja a
  cuatro con `upscaleTile`). Tres zooms (`zoomCells` 2, 4, 8). Ciudades y campos con forma
  irregular (`blobTiles`).
- Rendimiento de la superficie: la vida se ve crecer a saltos (`surface.life.visualSteps`,
  `visualStep` en sim/surface.ts), así que la escena no se rehace en cada comprobación; la imagen
  se escribe en un ImageData (surfaceTexture.ts) y la huella de las ediciones se recuerda por
  objeto. Prueba de regresión en tests/surfacePerf.test.ts.
- APK de prueba (Capacitor, android/): `npm run apk` construye la web, sincroniza y deja
  apk/forja-de-estrellas-debug.apk (firmada con la clave de depuración). Necesita Java 21
  (Homebrew openjdk@21) y el SDK de Android (/opt/homebrew/share/android-commandlinetools,
  apuntado en android/local.properties). La app va en horizontal (`sensorLandscape`).
- Varias civilizaciones en un planeta: src/sim/sharedPlanets.ts (`rules.life.sharedPlanet`). Nacen
  a la vez al llegar a civFrom (`bornTogether`, azar propio), el pincel Tribu pone todas las que se
  quiera (`createCiv` con `join`, `addPeople`) y una interestelar puede asentarse en un planeta
  ocupado de un sistema ajeno (`settle`, `civ_claimed` con `how: settled`) en vez de pelear. Tras
  `meetAfterMy` de convivir, `meetPlanetmates` se alía (allianceChance con sus personalidades) o
  pelea por ese planeta (`war` con `planetId`, evento con `onPlanet`). Las capitales sin casilla se
  separan `surface.life.capitalSpacing`.
- Diario: las plantillas usan `{star}`, `{planet}`, `{winner}`, `{loser}` (si el evento no los
  trae, journal/text.ts los saca de sus ids con el mundo) y `{cause}` («: una plaga»). Tocar una
  entrada va a lo más concreto que siga existiendo (render/screens/diaryTarget.ts, tabla `ID_IS`):
  ficha del planeta en su sistema, vista del sistema, estrella con su ficha o punto del mapa.
- Rendimiento del texto: drawText guarda cada glifo en tramos y cada texto repetido en un lienzo
  (caché en font.ts); las pantallas modales no dibujan el mapa de debajo (game.ts `drawScene`).
- Razas (data/races.json): reglas puras en src/rules/races.ts (`pickRace` con pesos por tipo de
  planeta y `climateBias` en su `climateK`, `makeTraits` con semilla `civ.look`). `civ.race`; los
  ritmos salen de `civBias` (personalidad × raza) en rules/civs.ts. En su clima el clima no mata a
  la vida (sim/life.ts) y `preferClimate` (expansion.ts) ordena dónde colonizar. SAVE_VERSION 13.
- Retrato 32 × 32: src/render/portrait/ (cabezas, ojos, pelo y detalles en tablas; `portraitPixels`
  puro, `drawPortrait` con caché, `small` = 16 px). Se ve en la pestaña Vida, al tocar una ciudad
  (`decor.urban`), en Nombres y en el aviso `civ_born` (`birthNotice`, Notices.say con imagen).
- Pincel Tribu: fila de personalidades (render/screens/tribeOptions.ts); `placeLife(..., opts)` y
  `createCiv(..., join, { personality })` (la tirada al azar se hace igual).
- Población: puras en src/rules/population.ts (`life.population` de rules.json, `shortCount`,
  `addSample`); puente en src/sim/population.ts (con la capa de la superficie cuenta lo que se ve,
  sin ella estima). `planet.stats` (muestras cada vez más espaciadas) en cada comprobación de la
  vida. Contador animado en render/ui/popCounter.ts. Pestaña Vida de la ficha y botón Vida en la
  superficie: render/ui/lifeTab.ts (estadísticas puras en src/rules/lifeStats.ts, `HISTORY_COUNTS`).
- Acreción: src/sim/accretion.ts (`updateAccretion` en cada paso, tras driftGas): cada fase de
  `gas.accretion.perStep` traga el gas de su zona por encima de `gas.hazeDensity`
  (el velo: ni se traga ni lo arrastra driftGas, así no vacían el mapa; sin tope) (el agujero negro, en fates/remnants.ts).
  `feedWhiteDwarf` calienta a la enana blanca (le resta `phaseYears`) y junta `novaFuel`; con
  `remnants.nova.fuel` estalla (`novaBurst` en fates/remnants.ts, evento `nova` con `alone`) y lanza
  el gas a `ejectFromCells` o más (`Ejection.fromCells`). Comprimir encima no junta combustible.
- Enana blanca que se enfría: `whiteDwarfLuminosity(phaseYears)` (`luminosityForPhase` recibe
  `phaseYears`). Da luz para la vida (`SHINING_PHASES`, `shinesOnPlanets`; `lightLeftYears` en
  lifeState.ts). Catástrofe `nova` en catastrophes.ts. `life_started` lleva `hostPhase`.
- Huida: src/sim/exodus.ts (`updateExodus` antes de mirar los planetas en cada comprobación);
  reglas puras en src/rules/exodus.ts (`life.exodus`, `domeMaxK`: por encima ni las cúpulas
  aguantan, causa `scorched`; tampoco se colonizan: `colonizable` en expansion.ts). Habilidades `steerPlanet` (interestelar, `planet_steered`) y
  `evacuate` (espacial, `civ_exodus`, `planet.life.survivors` reduce las ciudades hasta
  `recoverMy`). Historia `steered` y `exodus`; avisos `exodusNotice` en lifeNotices.ts.
- Ficha del sistema: src/render/ui/systemSheet.ts (`pairState` con `gasFlow` de
  multipleInteractions.ts, `whiteDwarfLines`); se abre tocando los datos del sistema en la vista
  de sistema (`openSystemSheet`). Órbita dibuja `orbitRanges`; rango `close_pair` en ranges.ts
  (`byHand`). Las filas de ficha `textRow`/`headerRow`/`drawLifeTab` están en lifeTab.ts.
- Sembrar elemento (`seedElement` en godPowers.ts): el carbono y el hierro llevan su marca. La nube
  recuerda el elemento concreto: src/sim/seeds.ts (`world.seeds`, casilla → números atómicos; se
  olvida al vaciarse la casilla). Lo recogen la protoestrella, Comprimir y la acreción
  (`body.seeded`); los planetas lo tienen seguro (`seededElements` en formPlanets); vuelve al gas
  al morir (`Ejection.seeded`), pasa al choque (applyResolution) y se ve en las fichas («Semb.»).
- Desastres de superficie: src/sim/surfaceDisasters.ts (`SURFACE_DISASTERS`: meteor, plague,
  drought; `strikeSurface`, `rules.surface.disasters`). Botones con `disaster: true` en
  input/surfaceTools.ts (un toque, radio propio; `requires` con candado como los poderes: Cinturón,
  Chimeneas y Jardín dan `power:meteor`, `power:surface_plague`, `power:drought`). Meteorito = cráteres (ediciones) y, sin
  civilización, `extinctionChance` de devolver la vida compleja a microbios; Plaga =
  `planet.blights` (zonas sin ciudades hasta `until`, `blocked` del LifeLayerInput); Sequía = lo
  verde pasa a desierto. Perder `cityLossForStageDown` de las ciudades baja una etapa
  (`regressCiv` con causa). Eventos `meteor_impact` (`extinction`), `surface_plague`, `drought`;
  historia `meteor`, `blight`, `drought`. Las catástrofes de `scorchKinds` ponen
  `planet.scorchedUntil` (mapa marrón y sin plantas: `scorched` en sim/surface.ts).
- Relieve (fase 5): cuatro niveles `LEVELS` (deep, coast, plain, mountain) en rules/surface.ts
  (`tileLevel`, `levelHeight`, `nextLevel`; umbrales y alturas en `surface.levels`, iguales a los
  de los biomas deep_sea y mountain). Subir y Hundir son pinceles de relieve (`step` en
  SURFACE_TOOLS): escriben `planet.relief` (casilla → nivel, aparte de los biomas pintados, que no
  lo aplanan) y quitan lo pintado que lo contradiga (`editedHeight`). En una pasada cada casilla
  cambia un nivel (`stroke` en surfaceView). La montaña cuesta `surface.life.mountainCost` en la
  vida, ciudades y fronteras y no admite ciudades ni campos; el mar profundo no tiene peces ni
  puertos y los caminos la rodean (`roadPath`); el meteorito la deja en llano.
- Logros de superficie: `surface_edited` lleva `islands`, `landTiles`, `landShare` (rules/
  landmasses.ts, islas desde `surface.minIslandTiles`): Pangea y Archipiélago. `civ_born` lleva
  `placed` (pincel Tribu: Primera ciudad) y `builtLand` (`planet.builtLand`, tierra subida en un
  planeta sin ella: Arquitecto de continentes). Como los dinosaurios: `meteor_impact` con
  `extinction`.
- Más sprites (render/surface/): aves en V sobre el bosque (`birds`, `birdDots`), ballenas que
  salen a respirar en mar profundo sin tierra a 2 casillas (`whales`, `whaleAt`) y naves que
  despegan con llama (`launches`, antes dentro de cities.ts). Cuántas en `surface.life`
  (`birdFlocks`, `whalePods`); colores en surface.json `life`.
- Tiempo en la superficie (solo se ve): rules/weather.ts (`surface.weather`: nubes según el agua,
  `cloudMask` con semilla, `cloudOffset`; estaciones `seasonShiftK` opuestas por hemisferio,
  `seasonalIce`/`iceNow`) y render/surfaceWeather.ts (`drawSeasons`; `drawClouds` en un lienzo
  por planeta que solo se desplaza; con un pincel elegido se ven tenues, `cloudToolAlpha`). Las
  nubes tienen su propio ruido (`cloudField`, `weather.cloudShape`: estiradas de este a oeste,
  con remolino y franjas por latitud), no el del relieve; máscara 0/1/2 (fina/espesa).
- Ríos: rules/rivers.ts (`rivers(map, seed, planetId, s)`, puro, `surface.rivers`): nacen en
  montañas con semilla y bajan por la vecina más baja hasta el mar u otro río; los que no llegan se
  descartan. lifeLayer los calcula (`layer.rivers`): una ciudad se va a la orilla libre si la hay
  entre las `bankPull` casillas siguientes; los campos siguen el río `fieldReach`; los caminos lo
  cruzan. Se ven en azul (`LIFE_LOOK.river`) y el toque dice «Río». `neighbors`/`tileDistance`
  viven en rules/surface.ts (surfaceLife los re-exporta).
- Vista de globo: render/surfaceGlobe.ts (proyección ortográfica; `globePoint`/`globeTile`
  pantalla → casilla y `globeScreen` al revés; `drawGlobe` con una tabla por radio y un lienzo
  aparte). Botón Globo/Plano en la vista de superficie (`view.globe`): tocar, pintar y el globo de
  información usan la casilla bajo el dedo en el globo; arrastrar de borde a borde da media vuelta.
  En el globo no se dibujan los sprites, las nubes ni los efectos (solo colores, sombra y noche).
- Migración del render a Pixi (docs/MIGRACION.md, contrato en docs/render-paridad.md, rama
  `render-pixi`): Pixi es el render por defecto desde la sesión 6 (`?renderer=canvas` vuelve al de
  antes y se recuerda; sin WebGL la escena la pinta el Canvas); se carga aparte y va en un lienzo
  debajo; la interfaz sigue en Canvas 2D, transparente, encima. Interfaz
  `SceneRenderer` en src/render/Renderer.ts; las vistas que Pixi aún no dibuja se piden como
  `view: 'canvas'`. En src/render/pixi ningún color a mano: roles de data/palette.json vía
  `PALETTE.color(rol)` (prueba guardiana); los hex de los otros data/ se ajustan con `PALETTE.snap`.
  Fuente 3 × 5 en Pixi con `pixelText` (assets/Fonts.ts). Panel de rendimiento: tecla `f`, tocar el
  FPS o `?perf=1` (src/render/perf/).
- Región en Pixi (sesión 2): cada capa dibuja contra la interfaz `Painter` (src/render/painter.ts:
  rect, star, text, gas, layer) y `drawRegion` (src/render/region/drawRegion.ts) es la misma para
  los dos renders: `CanvasPainter` (llamadas de ctx de siempre) y `PixiPainter` (sprites
  reutilizados, colores ajustados a la paleta). Aspecto de cada fase como estrategia en
  src/render/region/bodies/ (BODY_LOOKS); efectos del mapa como módulos en src/render/fx/
  (EFFECTS, tabla evento → efecto; el estado en fx/Effects.ts). El gas se calcula en `GasPixels`
  (gasLayer.ts) con caché por celda. `?bench=region` abre una escena fija (perf/benchScene.ts) sin
  leer ni guardar la partida.
- Vista de sistema en Pixi (sesión 3): SystemView va en tres pasos: `prepare` (SystemScene del
  fotograma; null si la estrella ya no existe), `paint(painter, ...)` (la escena, igual para los dos
  renders; frame `view: 'system'`) y `drawUi(ctx, ui, ...)` (toques, columna de datos de
  screens/systemInfo.ts y botones, en el lienzo de la interfaz). `draw` hace los tres. Las capas de
  puntos (planetLook, impactLayer, bolideLayer, planetAlarms, lifeMarks, flareLayer, drawRing,
  drawIcon) reciben un `PixelCtx` (fillStyle, globalAlpha, fillRect): en Canvas es el ctx real y en
  Pixi `painter.pixels()`. `Painter.annulus` para anillos rellenos (`annulusSpans` en Pixi).
  `?bench=system` abre el sistema de la pareja central; la escena de referencia arranca en pausa.
- Superficie en Pixi (sesión 4a): hoja de Kenney 1-Bit (CC0) en art/kenney-1bit/ (16 px, 1 de
  separación, 49 × 22); data/tileset.json dice qué tile dibuja cada bioma, ciudad, vida y efecto
  (`names` con [col, fila]; `"todo": true` = suposición a revisar) y el sombreado; se lee y valida en
  pixi/assets/Tileset.ts. Plantillas de bordes en art/terrain/ (edges.png: fila = pareja de
  edges.pairs o espuma, columna = máscara N1 E2 S4 O8; las hace `node scripts/terrainTemplates.mjs`
  sin pisar las que existan). Puras: pixi/surface/Autotile.ts (mask4, mask8) y Shading.ts. La
  superficie tiene un cuarto zoom de 16 px (tile de Kenney 1:1).
- Superficie en Pixi (sesión 4b): con `?renderer=pixi` el suelo lo dibuja pixi/surface/PixiSurface.ts
  (frame `view: 'surface'` desde `SurfaceView.baseFrame`) y la vista pone `baseElsewhere`: no pinta
  fondo ni mapa de colores, sí todo lo de encima (lo que se mueve, nubes, noche, luces, efectos,
  interfaz). Aspecto por casilla en
  pixi/surface/tileLooks.ts (puro: color de la paleta × sombreado + tintes, objeto con semilla,
  caminos con `roadTile` según vecinos, bordes, espuma, frontera de 1 px, firma); horneado por
  trozos de 32 × 32 (chunks.ts, `dirtyChunks`); por debajo de 8 px solo color (minimapa). Hojas
  cargadas con <img> (Atlas.ts), no con Assets.load. `?bench=surface` abre un planeta oceánico con
  civilización industrial; `&zoom=N&col=X&row=Y` centra la vista.
- Superficie en Pixi (sesión 4c): lo de encima del suelo es común a los dos renders,
  `paintSurfaceOverlay(painter, OverlayDraw)` en src/render/surfaceOverlay.ts (estaciones, vida,
  nubes, noche, luces y ciudades, cráteres con radiación, ruinas, explosiones); en Pixi va en el
  fotograma `surface` (`overlay`) y la vista ya no pinta nada del mapa. Capas del Painter: `shade`
  (en Pixi multiplica por `night.shade`, `multiplyAlpha`) y `light` (se suma; entidades con
  `glow`); `Painter.mask` (imagen de una tinta: las nubes, `cloudImage`) y `Painter.tile` (false
  en Canvas: quien llama dibuja sus puntos). Con `tiled` (Pixi, casilla ≥ `TILES_FROM_PX`) la
  ciudad no se repinta encima de su tile y barco y humo usan tiles. Gigantes (pixi/surface/Bands.ts,
  `bandScroll`) y globo (pixi/surface/GlobeMesh.ts: shader con la proyección de surfaceGlobe.ts)
  también en Pixi, desde la textura de colores (colorTexture.ts). Cuentas puras de la vista en
  src/render/surfaceLayout.ts; el fotograma de escena se elige en render/sceneFrame.ts y las fichas
  son la tabla SHEETS de render/ui/sheets.ts. `?bench=surface&giant=1` abre un gigante y `&globe=1`
  el globo.
- Región en Pixi, sesión 5 (el Canvas no cambia): brillo (bloom) en PixiPainter, una copia
  desenfocada y sumada de lo que va en la capa `glow` y de cada estrella (`bloomStrength`: las
  azules más); RegionShaders (pixi/region/) pone la lente de los agujeros negros (filtro propio,
  lensShader.ts; radio `lensRadiusCells` = parte del alcance de la gravedad, crece con √masa),
  las ondas de choque y pulsos del brillo de la tabla SHADER_FX (shaderFx.ts: supernovas,
  kilonova, fusión de agujeros con dos ondas, nova, fogonazo) y las nubecillas de la nebulosa
  (`nebulaPuffs`). Modo ligero: sin brillo, lente ni ondas. En la escena
  de referencia, `&at=bh` centra un agujero negro y `&fx=<evento>&fxDelay=s` lo dispara.
- Calidad (sesión 6, src/render/quality.ts): `?quality=auto|normal|light` (se recuerda; `?light=1`
  también vale). En automático, main.ts mide los primeros segundos (`QualityProbe`, mediana bajo
  `LIGHT_BELOW_FPS` → ligero; la escena de referencia no se mide). `PixiRenderer.setQuality(mode,
  palette)`: ligero = sin brillo, lente, ondas ni filtro de paleta, y nubes quietas
  (`OverlayDraw.staticClouds`). Filtro de paleta (pipeline/PaletteFilter.ts, shader en
  paletteShader.ts, misma distancia redmean que Palette.ts) en el sprite de PixelStage, con
  `?palette=on|off` (apagado por defecto). Medición en docs/render-rendimiento.md.
