# Notas de src/render (pantallas, vistas, superficie y render común Canvas/Pixi)

Se carga al trabajar en esta carpeta. Las normas generales están en el CLAUDE.md de la raíz.

- Resolución lógica: altura 256 y ancho que sigue a la pantalla, de 384 a 640 (src/render/screen.ts;
  más alta si la pantalla es más cuadrada que 3:2). `VIEW_W`/`VIEW_H` cambian en caliente: la
  interfaz se coloca respecto a ellos en cada fotograma, nunca en constantes calculadas al cargar.
  La cámara nunca deja ver fuera de un mapa con bordes (`minZoom`); en el infinito se aleja hasta
  `FAR_ZOOM` sin límites y `home()` vuelve al centro. Gas por teselas de trozo (`GasTiles` en
  gasLayer.ts; de lejos, `gasIsFar`, un cuadrado del color medio). Minimapa y botón casa:
  render/ui/minimap.ts (solo infinito, zoom ≤ `MINIMAP_ZOOM`, a la izquierda de la columna derecha;
  al tocar o soltar, `minimapTarget` centra en lo creado a `MINIMAP_SNAP_PX` del dedo, porque un
  píxel puede ser cientos de celdas). En el infinito la cámara recibe `limits` (el tope del gas) y
  lo que se ve no sale de ahí. El texto usa la fuente pixel 3×5 de
  src/render/font.ts.
- Vista de sistema: datos de la estrella siempre a la izquierda (`starInfoLines`, la fase brilla al
  cambiar) y tocar la estrella abre su ficha. En la ficha de planeta, cada elemento es una casilla
  tocable con globo de nombre (`elementGrid`, `elementTip`).
- Mini mapa del planeta (src/render/planetMap.ts) en la ficha, y marcas de vida en la vista de
  sistema (src/render/lifeMarks.ts).
- Historia del planeta: además de lo físico apunta lo de su civilización (`civ`, `civ_stage` con
  `from` up/down y `cause`, `civ_end` con `cause`, `conquered`); `extinct` lleva `cause`. Textos y
  `isCatastrophe` en src/render/ui/planetHistory.ts.
- Cambios bruscos visibles: src/render/surfaceFx.ts (ruinas que arden, el mapa de antes fundiéndose,
  aviso con la entrada nueva de la historia, destello y sacudida si es catástrofe; si el planeta
  desaparece, la vista lo enseña ENDING_SECONDS antes de cerrarse) y src/render/planetAlarms.ts
  (anillo rojo en la vista de sistema). La vista de superficie tiene botón Historia.
- Modo grilla del mapa (botón tras las velocidades o tecla `g`): src/render/gridLayer.ts dibuja las
  celdas y los rangos de la tabla RANGES (src/render/ranges.ts: un rango = una entrada con sus
  números de rules.json); la leyenda enciende/apaga cada uno y marca con `*` los que quedan dentro
  de la gravedad (`insideGravity`, `stableDistance`). Con una estrella elegida, solo los suyos. La
  gravedad de cada cuerpo sale de `gravityCells` (el supermasivo, con su `reachCells`).
- Zoom de la vista de sistema: src/render/systemZoom.ts escala el marco (rMin/rMax) desde la
  estrella y agranda planetas y estrella con `bodyScale` (zoom^BODY_GROWTH; desde el 29 nov
  BODY_GROWTH = 1, igual que las órbitas, porque de cerca se veían muy pequeños; radio de planeta con `planetPx(p, f)` de systemGeometry.ts); el pellizco y la rueda van a `zoomTarget()` (cámara del mapa o la vista de sistema) y
  un panel con `onPan` se arrastra con un dedo.
- Vida más visible: src/rules/surfaceDecor.ts (puro: ciudades con radio por etapa `cityRadius`,
  campos, caminos, puertos, peces y manadas con semilla; `fishDots`/`herdDots`/`shimmerOn`).
  La escena lleva `decor` y sus colores. Cada cosa que se ve (volcán, bosque, campos, ciudad,
  caminos, puertos, peces, manadas, brillo, iconos de ciudad) es un módulo en src/render/surface/
  (`SurfaceEntity`: `paintTile` para la textura, `draw` por capa `under`/`over`, `describe` para
  el toque) registrado en registry.ts. surfaceTexture.ts y surfaceCreatures.ts solo recorren la
  tabla; render/surfaceTip.ts dice qué hay donde se toca (también lo que se mueve). Qué tiene cada etapa (`fields`, `roads`, `ports`, `roadLights`) en
  data/surface.json `stages`; colores en `life`.
- Superficie a 192 × 96 casillas (SAVE_VERSION 12: la migración 11 → 12 pasa cada casilla vieja a
  cuatro con `upscaleTile`). Ciudades y campos con forma irregular (`blobTiles`).
- Zoom continuo de la superficie (fase 11, hito 1): sin lupa. `SurfaceView` es `Zoomable`
  (`cell` en px por casilla, `zoomAt` con ancla bajo el dedo vía `zoomCamAt`, `panBy`); game.ts
  `zoomTarget` le pasa el pellizco y la rueda con `surface.zoomable()` (null en globo o con ficha).
  Cuentas puras en render/surfaceLod.ts con `rules.surface.lod`: `minCell`/`maxCell` (una luna
  sube el mínimo, `cellRange`), `startCell`, capas `edges`/`tiles`/`towns`/`people` que se ven
  enteras desde su px y se funden desde px / `fade` (`lodAlpha`). `surfaceLayout` ya no redondea
  `top` (movía el ancla); quien dibuja redondea. `overlay.tiled` = tiles con alfa ≥ 0,5.
- Plano de los pueblos (fase 11, hito 2): render/surface/buildings.ts (entidad `buildings`, capa
  `under`), desde la capa `towns` de `lod` con su fundido (`townsEnv` en surfaceOverlay.ts, que
  llega a las entidades como `DrawEnv.towns`). Plano de rules/settlementLayout.ts, calculado solo
  para las ciudades que se ven y guardado por escena (`planOf`); suelo de la ciudad encima del
  icono y la textura, calles, fogata o plaza y edificios de atrás adelante (`depthOrder`). Imagen
  a color con `Painter.sprite` (ruta de art/, render/spriteUrls.ts; false mientras carga): desde
  `settlement.detailFromCell` la de detalle (al triple); si no hay sprite, tile de Kenney teñido;
  sin ninguno, bloques. Con el plano a la vista (alfa ≥ 0,5) no se pintan el icono de la ciudad
  ni su bandera, baliza o humo (cities.ts), ni las luces de town.ts; las farolas encogen. Ciudad
  perdida: SurfaceFx guarda la escena de antes (`rubbleNow`, RUBBLE_SECONDS) y `drawRubble` pone
  escombros donde estaba cada edificio. `SceneCiv.race` elige los edificios. Suelo (paso 4 del plan del suelo a 48 px): de cerca
  lo hornea Pixi en el suelo de 48 px (pixi/surface/DetailChunks.ts) con las hojas de
  art/terreno/pueblo/ compuestas por render/surface/townFloor.ts (puro, `paintTown`: suelos teñidos
  con los tonos de buildings.json `grounds` y su fila en FLOORS/PATTERN_FLOOR, bordes blandos, calles,
  plaza, fogata y sombras; la hierba queda transparente: es el bioma de debajo). La vista dibuja el
  suelo liso (color de cada casilla del pueblo y tramos del tono medio de cada suelo, `floorRuns`)
  con alfa × (1 − `TownsEnv.baked`), que Pixi pone con lo que se ve del horneado (OverlayDraw
  `townBaked`); en Canvas, el de canvas/CanvasDetail.ts. La llama de la fogata va siempre encima. `townsIn` da los
  pueblos que caen en un trozo (con la vuelta del mapa). Objetos del pueblo con su PNG de art/terreno/pueblo/objetos/
  (`townPropPath`, glob de spriteUrls.ts; el mismo dibujo que su `pixels` de buildings.json, que
  queda de reserva mientras carga y en Node). Las imágenes cargadas no se olvidan (si se olvidaban
  se pintaban píxel a píxel y bajaba a 9 fps). Peces y manadas son puntos de `creatureDot`
  (tope CREATURE_DOT_MAX, surface/types.ts): sin tope eran cuadrados de casilla/4 sobre el mar. Las naves que despegan
  (launches.ts) encogen a cell/16. Para probarlo: `?bench=towns` (render/perf/townsScene.ts: una
  estrella y un planeta por etapa con civilización; `&race=` fija la raza, si no van por turnos;
  `&stage=` cuál se abre, Metales por defecto; `&zoom=` entra centrada en la capital).
  `?bench=lineage` (perf/lineageScene.ts) es la misma y, al verse gente en la capital
  (`shownCrowds`), hace notables con rasgos que empujan a su civilización y adelanta el reloj a
  `LINEAGE_LEAD_YEARS` antes de la primera muerte (con ▶ a velocidad Año muere y deja linaje).
- Rendimiento de la superficie: la vida se ve crecer a saltos (`surface.life.visualSteps`,
  `visualStep` en sim/surface.ts), así que la escena no se rehace en cada comprobación; la imagen
  se escribe en un ImageData (surfaceTexture.ts) y la huella de las ediciones se recuerda por
  objeto. Prueba de regresión en tests/surfacePerf.test.ts.
- Rendimiento del texto: drawText guarda cada glifo en tramos y cada texto repetido en un lienzo
  (caché en font.ts); las pantallas modales no dibujan el mapa de debajo (game.ts `drawScene`).
- Retrato 32 × 32: src/render/portrait/ (cabezas, ojos, pelo y detalles en tablas; `portraitPixels`
  puro, `drawPortrait` con caché, `small` = 16 px). Se ve en la pestaña Vida, al tocar una ciudad
  (`decor.urban`), en Nombres y en el aviso `civ_born` (`birthNotice`, Notices.say con imagen).
- Ficha del sistema: src/render/ui/systemSheet.ts (`pairState` con `gasFlow` de
  multipleInteractions.ts, `whiteDwarfLines`); se abre tocando los datos del sistema en la vista
  de sistema (`openSystemSheet`). Órbita dibuja `orbitRanges`; rango `close_pair` en ranges.ts
  (`byHand`). Las filas de ficha `textRow`/`headerRow`/`drawLifeTab` están en lifeTab.ts.
- Más sprites (render/surface/): aves en V sobre el bosque (`birds`, `birdDots`), ballenas que
  salen a respirar en mar profundo sin tierra a 2 casillas (`whales`, `whaleAt`) y naves que
  despegan con llama (`launches`, antes dentro de cities.ts). Cuántas en `surface.life`
  (`birdFlocks`, `whalePods`); colores en surface.json `life`.
- Tiempo en la superficie (solo se ve): rules/weather.ts (`surface.weather`: nubes según el agua,
  `cloudMask` con semilla, `cloudOffset`; estaciones `seasonShiftK` opuestas por hemisferio,
  `seasonalIce`/`iceNow`) y render/surfaceWeather.ts (`drawSeasons`; `drawClouds` en un lienzo
  por planeta que solo se desplaza; con un pincel elegido se ven tenues, `cloudToolAlpha`). Las
  nubes tienen su propio ruido (`cloudField`, `weather.cloudShape`: estiradas de este a oeste,
  con remolino y franjas por latitud), no el del relieve; máscara 0/1/2 (fina/espesa). De cerca
  (casilla ≥ `weather.cloudFine.fromCell`) la imagen es `cloudMaskFine` a `sub` texeles por
  casilla: el campo interpolado y cortado con los mismos umbrales (bordes redondeados).
- Vista de globo (sin botón desde el 20 dic): se llega alejando más allá del mínimo (`SurfaceView.zoomAt`:
  lo que se tira de más se acumula en `pulled` y al llegar a `lod.globeBelow` × el mínimo pasa al globo;
  en el globo el pellizco y la rueda siguen llegando y acercar vuelve al plano). render/surfaceGlobe.ts (proyección ortográfica; `globePoint`/`globeTile`
  pantalla → casilla y `globeScreen` al revés; `drawGlobe` con una tabla por radio y un lienzo
  aparte). En el globo (`view.globe`), tocar, pintar y el globo de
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
  (EFFECTS, tabla evento → efecto; el estado en fx/Effects.ts). El gas se calcula en `GasTiles`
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
  `?bench=galactic` (perf/galacticScene.ts, sin pausa): mapa 512 × 512 con ~200 estrellas separadas
  más que su gravedad (`gravityLimit`), una galáctica de 40 sistemas en el centro y tres rivales
  interestelares; para probar el freno, la secesión y el rendimiento sin jugar desde cero.
- Superficie en Pixi (sesión 4c): lo de encima del suelo es común a los dos renders,
  `paintSurfaceOverlay(painter, OverlayDraw)` en src/render/surfaceOverlay.ts (estaciones, vida,
  nubes, noche, luces y ciudades, cráteres con radiación, ruinas, explosiones); en Pixi va en el
  fotograma `surface` (`overlay`) y la vista ya no pinta nada del mapa. Capas del Painter: `shade`
  (en Pixi multiplica por `night.shade`, `multiplyAlpha`) y `light` (se suma; entidades con
  `glow`); `Painter.mask` (imagen de una tinta: las nubes, `cloudImage`) y `Painter.tile` (false
  en Canvas: quien llama dibuja sus puntos). Con `tiled` (Pixi, tiles de `lod` con alfa ≥ 0,5) la
  ciudad no se repinta encima de su tile y barco y humo usan tiles. Gigantes (pixi/surface/Bands.ts,
  `bandScroll`) y globo (pixi/surface/GlobeMesh.ts: shader con la proyección de surfaceGlobe.ts)
  también en Pixi, desde la textura de colores (colorTexture.ts). Suelo de cerca a 48 px en el
  Canvas (paso 5 del plan del suelo): canvas/CanvasDetail.ts, con las mismas cuentas de Pixi
  (detailPlan.ts, firmas y pueblos de `ChunkSigs` en pixi/surface/detailTowns.ts), compone cada
  trozo en píxeles (canvas/detailCompose.ts, puro: `stamp` tiñe como un sprite; mismo orden que
  DetailChunks) en un lienzo que se copia escalado encima del mapa de colores. Hojas en memoria
  de render/surface/detailPixels.ts (`loadDetailPixels`, las mismas que usa el Atlas de Pixi), que
  se cargan al primer acercamiento. En el Canvas el agua no se mueve (olas del fotograma 0) y lo
  que no tiene dibujo (caminos, iconos de ciudad) lo pinta la capa de encima, como siempre. Cuentas puras de la vista en
  src/render/surfaceLayout.ts; el fotograma de escena se elige en render/sceneFrame.ts y las fichas
  son la tabla SHEETS de render/ui/sheets.ts. `?bench=surface&giant=1` abre un gigante y `&globe=1`
  el globo.
- Menú principal básico (adelantado de la fase 7): src/render/screens/mainMenu.ts. Sale al abrir el
  juego (no tras `replaceWorld`, que deja una marca en sessionStorage) y con el botón `menu` de
  arriba a la derecha del mapa. Universo nuevo = `Game.newGame(tamaño)` con las leyes de ahora;
  abrir un código o empezar otro universo pasa por `Game.replaceWorld` (confirma, guarda y recarga).
  La página de Universo nuevo tiene una fila de escenarios (Vacío + los incluidos, `newPageLayout`,
  `choiceLines`); el tamaño del mapa solo sale con Vacío. Tienda: pestañas Mapa, Superficie y
  Extras; de dónde sale cada artículo es la tabla `ENTRY_SOURCES` (poder, pincel o escenario).
  Cambios de cada versión: botón con la versión arriba a la derecha del menú (página `changelog`,
  screens/changelogPage.ts; se arrastra o se pasa con ↑ ↓). Entradas en src/changelog.json, la
  primera = la de package.json (tests/changelog.test.ts); la fuente no tiene «;» ni «×».
  Pantalla de título (maqueta B, 11 dic): screens/titleScreen.ts (`TitleBackdrop`, en el lienzo
  de la interfaz, igual en los dos renders) con las cuentas puras en screens/titleArt.ts
  (`titleLayout`, `titleStarPixels` a STAR_FPS, `nebulaPixels` una vez por tamaño, capas de
  estrellas con `depth` y `titleSway`/`layerPoint` para el parallax). Fogonazos con el FlareFx de
  siempre (`scale` = r/20). Botones de la columna derecha con `TITLE_BUTTONS` (`ButtonLook.palette`).
  Universo nuevo y Cambios llevan el mismo fondo bajo el panel y el título centrado.
- Opciones de un poder (`options`/`chosen`/`choose`/`detail` en Power): fila de botones encima de
  la barra con la elegida marcada y el texto encima (render/ui/powerOptions.ts); la usa la Estrella
  del editor. Barra del editor en render/ui/editorBar.ts; elementos en screens/editorElements.ts.
- Desgarro de marea visible (render/fx/tidalStream.ts, `Effects.stream`): durante STREAM_SECONDS
  reales la estrella se estira en lágrima hacia el agujero y se encoge (`starLeft`), un chorro de su
  color cae en espiral calentándose (`streamPoints`, puro) y el gas del agujero brilla. Lee
  `fromX`/`fromY`/`starType` del evento `tidal_disruption`. Va por el Painter: igual en Canvas y Pixi.
- Choque de estrellas visible (fase 9): render/fx/starMerge.ts (`MERGE_KINDS`, uno por `kind` del
  evento `merge`; números en rules.json `collisions.mergeFx`). `stars`: `Effects.merge` oculta la
  estrella nueva (`Effects.hidden`, lo mira drawRegion) mientras `mergeFrame` (puro) gira las dos
  de antes (`parts` del evento) en espiral; al juntarse `mergePop` (destello, cáscara en anillo y,
  con `fateChanged`, otro anillo) y la nueva sale hinchada y brillante hasta su radio. Aviso
  `mergeNotice` (ui/mergeText.ts, con `remnant`). `accretion`/`swallow`: el chorro de tidalStream
  desde `fromX`/`fromY`. Pixi: `shaderFxOf` (shaderFx.ts) da la onda con `delay` = la espiral.
- Misiones en el mapa (render/ui/missionsPanel.ts): botón a la izquierda del Menú y panel debajo.
  Al reordenarse se mueven con render/ui/missionsMotion.ts (puro, segundos reales del reloj del
  juego): la que sigue se desliza (MOVE_SECONDS), la que entra y la que se va hacen un fundido
  (FADE_SECONDS); al desplegar el panel no se anima (`snap`). La que se va no se puede tocar.
- QR de los códigos: render/ui/qr.ts (`qrcode` cargado al primer QR; modo alfanumérico, corrección
  M, imagen con título) y render/ui/qrScan.ts (BarcodeDetector si existe, si no `jsqr`; fotogramas
  de la cámara cada SCAN_EVERY_MS y fotos reducidas a SCAN_MAX_SIDE). Diálogo en
  render/ui/codeDialog.ts; estilos `.code-dialog` en style.css (cabe en horizontal: max-height vh).
- Año del planeta en la ficha: fila «Dist.» con `distanceText` (planetSheet.ts, varios textos de
  largo a corto: `row` de hud.ts enseña el primero que cabe en `rowValueWidth`) y `formatOrbit`
  (días hasta dos años). La animación de las órbitas lleva la masa de la estrella
  (`SystemFrame.mass`, `planetAngle`; en el mapa, planetLayer.ts). Ninguna pasa de
  `planets.orbit.maxTurnsPerSecond` (`orbitTurnsPerSecond`: las muy cercanas no se podían tocar) y
  el giro de cada planeta va en `SystemFrame.phases` (render/orbitPhases.ts, de SystemView): si
  cambia su velocidad (migra, Órbita, la estrella pierde masa) sigue desde donde estaba en vez de
  saltar. Los puntos sin id (`orbitPoint` de impactLayer) usan el ángulo puro. En Logros, `note` (la línea
  `SCENARIO_NO_AWARDS` en un universo de escenario) va en NOTE_Y, bajo el nombre de la categoría.
- Compartir y guardar la imagen del QR: render/ui/shareImage.ts (`shareWay`: en la APK la hoja de
  Android con @capacitor/share, la imagen escrita en la caché con @capacitor/filesystem; en el
  navegador `navigator.share`, solo en páginas seguras). Guardar en la APK va a Documentos. El
  botón Compartir no se esconde: si no se puede, `shareBlockedText` dice por qué (http, navegador
  sin compartir archivos). Los plugins se cargan con import dinámico, solo en la APK.
- Barra de poderes (fase 8, decisión del diseñador): botones y pestañas de `BAR_BUTTON` (26) solo
  con icono; al tocar uno sale su nombre encima `TIP_SECONDS` (hud.ts `drawBarTip`,
  `PowerBarMode.tip`). Lo que va encima de la barra se coloca con `barTop()`, nunca con MIN_BUTTON.
  La barra de la superficie (screens/surfaceToolbar.ts) usa la misma disposición: también solo
  icono (`toolButtonLook`) y el mismo globo (`SurfaceView.toolTip`).
- Ciudades galácticas (fase 8): surface.json `stages.galactic` con `dome` (sin tiles, la ciudad
  bajo la cúpula `DOME_SHAPE` de render/surface/cities.ts) y `beacon` (baliza que late encima de
  cada ciudad en los dos renders, `beaconAlphas`); con tiles, `kenney:star_system` y
  `kenney:starburst` (data/tileset.json), que no usa ninguna otra etapa.
- Vista geopolítica (fase 8): render/geoLayer.ts (`GeoOverlay`, en RegionLayers.geo; drawRegion la
  pinta tras el gas). Sale sola con el zoom ≤ `geo.showBelowZoom` o con la fila «fronteras de las
  civilizaciones» de la leyenda de la grilla (`GridOverlay.geoOn`). Muestra cada `SAMPLE_PX` de
  pantalla (`geoSamples`), tramos del mismo color en un rect, frontera de 1 px donde cambia la
  dueña, rayas en diagonal (`rivalStripe`) en lo disputado y parpadeo si pelearon hace menos de
  `geo.warMy`. Las fuentes (sim/geo.ts `geoSources`) solo se rehacen con eventos de
  civilización (`changesGeo`, suscrito al bus en game.ts), como mucho cada `EVENT_SECONDS`; entre
  tanto siguen a sus estrellas. Cada muestra solo mira las fuentes de su cubo (`SourceBuckets`).
  Rutas, anillos y caminos de las naves (civLayer.ts): solo el tramo que se ve (`visibleSpan`);
  la nave fuera de pantalla no pinta estela ni cruz (tests/ships.test.ts, «con zoom»).
- Luz y sombra de los planetas en la vista de sistema: render/planetShading.ts (puro). `drawPlanet`
  recibe `shade` (la estrella como `Light`, los planetas más cercanos a ella como `Occluder` con
  `occludersFor`, y el color del espacio): cara de atrás oscura con terminador (`dayTone`, tres
  tonos `TONE_ALPHA`) y eclipses con umbra y penumbra según los radios de la estrella y del que
  tapa (`eclipseTone`). Se pinta por tramos de fila; las luces de las ciudades (lifeMarks) van
  encima. Sin `shade` (el planeta en vuelo de un choque) no cambia nada.
- Amenazas en la ficha del planeta (fase 9): render/ui/hazardText.ts (`HAZARD_NOTES`, una función
  por línea: «Bombardeo: quedan X M años», «Invernadero: lava en X M años», «Bola de nieve»,
  «Cinturón cerca: impactos cada ~X M años»; `roundMy`). Van con las líneas naranjas de la ficha.
  El cinturón se aclara al vaciarse (`beltDots(belt.left)` en impactLayer.ts, puntos repartidos).
- Catástrofes que pasan solas, visibles (fase 9): render/naturalFx.ts (puro y dibujo por
  `PixelCtx`, igual en los dos renders; `FxFrame` y `disc` viven aquí). SurfaceFx las arranca al ver
  la entrada nueva de la historia (`natural`): `supervolcano` → erupción y velo de ceniza
  ASH_SECONDS; `meteor` (pincel o cinturón) → caída y, si la casilla era mar en la escena de antes,
  ola de espuma hasta `beltImpact.waveRadius`; `flash_melt` → marea por la costa nueva en
  TIDE_SECONDS (`floodOrder`: pasos desde el mar de antes). La casilla sale de `PlanetHistory.tile`.
  Bombardeo: meteoritos del reloj y la semilla (`bombardmentHits`) mientras `p.bombardment` es
  `on`. En la vista de sistema, planetAlarms.ts: chispa del cinturón más cercano al planeta
  (`beltSpark`) y destellos del bombardeo.
- Clima en la interfaz (fase 9): render/ui/climateText.ts. Fila «Clima» de la ficha
  (`climateLine`: `thresholdClimateC` con flecha `climateTrend`; con invernadero siempre ↑) al final
  de las filas de datos; aviso `climateNotice` al subir a `warnAtC` con civilización
  (gameReactions.ts). La pestaña Vida pinta la población con DROP_COLOR mientras
  `populationLossNote` (hazardText.ts) diga algo. La fuente tiene ↑ ↓ y «−» (U+2212).
  Gráfica de clima bajo la de población (ui/climateGraph.ts): el 4.º número de cada muestra de
  `planet.stats` (`thresholdClimateC`, lo pone sim/population.ts; las muestras viejas no lo
  tienen y se saltan); barras desde el 0, escala de al menos ±`warnAtC` con su raya punteada.
  Sale también sin vida: sim/population.ts muestrea todo planeta cuyo clima se mueve de 0
  (`stats.lived: false` si nunca tuvo vida; `hasLived`) y la pestaña dice «no tiene vida» + gráfica.
- Cinturón que se va (fase 9): render/beltFx.ts (`BeltFx`, desde SystemView.onEvent con
  `belt_swallowed`/`belt_gathered`): sus puntos salen hacia el agujero o caen en espiral en el
  planeta (`goneDot`, puro) en BELT_FX_SECONDS reales. El anillo del supervolcán que se carga lo
  dibuja surfaceView (`drawCharge`).
- Volcanes (fase 9): render/surface/volcanoShape.ts (puro, `volcanoShapeOf(scene)` con caché por
  escena): cada mancha de casillas de volcán es una montaña; altura = distancia al borde (1 de
  lado, √2 en diagonal), cima la más alta, cráter (`PART.lava`/`rim`), coladas que bajan
  (`flow` fresca, `crust` enfriada, `flowDir`) y luz del noroeste (`lit`, coseno con la
  pendiente). volcano.ts pinta la textura con ella (volcanes de 1-2 casillas: el cono de antes) y
  dibuja brillo, humo (`smokePuffs`) y bombas solo desde la cima. En Pixi, el gancho
  `SurfaceEntity.tileLook` da el color de la casilla y pone el icono del bioma solo en la cima.
- Lunas en la vista de sistema (fase 10): render/moonView.ts (puro + `paintMoons` por el Painter,
  igual en Canvas y Pixi). `placeMoons` las reparte en anillos alrededor del planeta
  (`moonRingPx`: hueco `moonGapPx` y lado `moonPx`, los dos proporcionales al zoom:
  `MOON_PX_PER_ZOOM`, la grande × `BIG_MOON`; cada planeta deja sitio a su luna más gorda; desde
  4 px son discos), girando con el reloj de las
  órbitas (las de dentro más deprisa). Desde `MOON_TAP_ZOOM` se ve su órbita tenue y se tocan
  (`moon:<id>` en drawUi, tras los planetas; `tapBody`: toque = ficha o poder, doble = superficie).
  Vida = anillo verde fino, `moon.oceanFound` = punto azul, elegida = anillo dorado. En la región
  no se ven. Ficha: fila «Lunas» con un icono por luna del color de su tipo (`sheet:moon:<id>`,
  `onMoon` → `SystemView.focusMoon`: `SystemZoom.focus` acerca a `MOON_FOCUS_ZOOM` y `follow`
  centra el planeta cada fotograma en `prepare(…, orbitClock)`; cualquier gesto lo suelta). La
  ficha de una luna dice «Gira» y su planeta. Zoom hasta ×10 (`SYSTEM_MAX_ZOOM`). Desde
  `MOON_DETAIL_PX` la luna se pinta de cerca (render/moonLook.ts, `MOON_DETAILS`, un detalle por
  tipo con semilla de la luna: cráteres, grietas, grietas que laten con vida, manchas de Ío) con
  cara de noche y la sombra de su planeta (`MoonShade`, shadePlanet). Lo que llega a un cuerpo
  (bólidos) saca su sitio de `bodyOnScreen` (planeta o luna), nunca de `planetPosition` a secas. Nombres y colores de los tipos de luna en
  data/moons.json (planetLook y journal/text los juntan con los de planets.json).
- Planetas de cerca (fase 10): desde `GLOBE_FROM_R` px de radio, drawPlanet recibe `globe` y pinta la
  superficie de verdad (colores de su escena, surfaceScene.ts; también las bandas de los gigantes)
  como globo que gira (render/planetGlobe.ts: proyección ortográfica como surfaceGlobe.ts, tabla de
  muestras por radio, bloques de 2 px desde `GLOBE_BLOCK_FROM_R`, tramos de igual color; nunca se
  sale del disco de shadePlanet). SystemView.globeOf: `lastScene` (la última escena, aunque vieja) y
  como mucho SCENES_PER_FRAME escenas nuevas por fotograma (las que faltan primero; las demás por
  turnos cada REFRESH_FRAMES); la caché de escenas pasó de 4 a 12. Lo que queda fuera de la pantalla
  no se pinta. Anillos de cerca (desde `RING_BANDS_FROM_R`): bandas elípticas `RING_BANDS` con el
  hueco de Cassini, fila a fila (`ringSpans`), la mitad de atrás cortada por el disco. Las lunas
  tapan la estrella a su planeta (sus discos van en los occluders): su sombra cae en la cara de día.
- Ficha de una luna: la fila «Dist.» (`distanceText`) dice su distancia a su planeta y su vuelta
  («420.000 km · vuelta: 1,8 días»: `moonOrbitOf` de sim/moons.ts con Kepler, `moonOrbitDays` de
  rules/moons.ts y `orbit.periodDaysAtOneRadius` de data/moons.json; `formatKm`, `formatMoonOrbit`).
- Cielo de una luna de gigante (fase 10): render/moonSky.ts, en el lienzo de la interfaz (igual en
  los dos renders). En el globo, el gigante con bandas arriba a la izquierda, recortado fuera del
  globo; una vez por vuelta el eclipse oscurece el mapa o el globo (`eclipseShade`) y
  `EclipseWatch` avisa una vez por eclipse: `SurfaceActions.eclipseSeen` → aviso y
  `extraEvent('eclipse_seen')` (gameSurfaceActions.ts). Fila «Mareas» de la pestaña Vida
  (`tideRow`) con luna grande.
- Superficie de luna: `scene.dryMoon` (sin nubes) y `scene.glowTiles` (grietas con vida, desde
  `underIce.glowStage`), dibujadas por render/moonGlow.ts (`drawIceGlow`, tras la noche: brillan de
  noche). Las nubes siguen el tamaño del mapa (`drawClouds(..., size)`). Se entra en una luna con
  `startCell` (surfaceLod.ts). En Pixi, un bioma `still` bajo el mar no lleva agua animada.
- Habitantes (fase 11, hito 4): render/surface/people.ts. surfaceOverlay pone `TownsEnv.actors`
  (`peopleActors`) desde la capa `people` de `lod`; buildings.ts `drawPlan` los dibuja entre
  edificios y objetos por la fila del pie (`TownActor.foot`). Sprite de art/personajes/ por raza y
  etapa (people.json `sprites`, detalle desde `people.detailFromCell` escalado a la altura de la
  pequeña, todo × `Person.height`, la altura de su raza en races.json) con `Painter.sprite(..., opts)`: `sx`/`sy` (salto), `flip` y `swap` (personLook.ts
  `personSwap`: piel, pelo y ojos; sombra y luz con la misma relación que en el dibujo; la copia
  recoloreada la hace spriteUrls.ts `spriteSource(path, swap)`). Con sprite: las cinco razas (humanos,
  grises, insectoides, reptilianos y altos blancos, 14-15 dic); la plantilla de los grises no tiene pelo y cambia también los tonos de `skin.more`
  (luz y nariz). Una raza nueva = sus PNG y sus entradas en people.json. En Pixi, `next()` vuelve la
  escala a positiva (setSize conserva el signo). Sin dibujo, dos bloques. Sombra en el suelo. La
  entidad `people` (primera del registro) solo describe el toque: nombre, oficio y estado.
- Ficha de una persona (fase 11, hito 5): render/ui/personCard.ts (`PersonCard`: lo elegido y la
  pila para deshacer; `drawPersonCard`, a la derecha desde `belowTimeBar()`). Se abre tocando a
  alguien con Mover (`personNear` de surface/people.ts, la misma búsqueda que el toque). Retrato
  propio con `drawPersonPortrait` (portrait.ts: rasgos de la raza con la semilla de la persona y sus
  colores). Nombres de las necesidades en people.json `needLabels`. Cabe en 384 × 256 a la
  izquierda de la columna lateral (`sideButtonsX()` de hud.ts, que game.ts dibuja después);
  con la ficha abierta no hay barra de pinceles y el mapa no recibe lo que cae en ella. Los botones
  que abren opciones llevan «...»; el que aplicó algo brilla (`glowing`). Si la persona muere con la
  ficha abierta, lo dice y no deja hacer nada. Marca sobre la cabeza (people.ts `personMark`, dibujo
  en people.json `marks`): líder o notable (`Person.notable`: guardada en world.notables).
- Animales (fase 11, hito 7): render/surface/fauna.ts. surfaceOverlay llama a `faunaFrame` desde
  la capa `people` de `lod` (fuera de ella, `faunaOff`: el toque no los encuentra) y pasa la vista
  en `DrawEnv.fauna`. Reparte `fauna.maxAgents` desde el centro (`peopleQuotas`), avanza la
  Wildlife de la escena y dice qué grupos se ven uno a uno (`shown`): herds, fish, birds y whales
  ya no pintan su punto (`faunaDot`). Cada animal según su medio (`animalAt`): los de tierra a
  saltos; los del agua y el aire se deslizan ondulando (rules/fauna.ts `glidePose`), las aves a
  `flyHeight` batiendo las alas; con su silueta (faunaLook.ts `faunaShape`: tramos por fila con el contorno) escalada a
  cw / spritePxPerTile × `size` y su sombra; la marca `caught` donde hubo caza. Entidad `fauna`
  (segunda del registro): «Especie · lo que hace» al tocar. Los dibujos son provisionales.
  Dormidos o agazapados (`sleep`, `cower` salvo las aves), quietos y aplastados por `restSquash`;
  marca encima (`animalMark`: fauna.json `marks` asleep/scared). `faunaFrame` recibe `isNight` y
  `reactions` (sustos) desde surfaceOverlay.
- Reacciones (fase 11, hito 6): encima de la marca, el dibujo de lo que hace (`personBubble`,
  reactions.json `bubbles`); donde cayó alguien, `bubbles.dead` mientras dure `Crowd.fallen`. Aurora
  de un fogonazo: render/auroraFx.ts (`drawAurora`, desde `ReactionFeed.skyAt` en SurfaceView.draw,
  antes del destello; vale para los dos renders). `OverlayDraw.reactions` lleva el suscriptor.
- Luces de noche del plano (16 dic): render/surface/townLights.ts (entidad `glow`, capa over): con
  gente a la vista, las casas con alguien dentro (`TownsEnv.lit`, que pone peopleActors); sin ella,
  `people.lights.share` de las casas (`litBuildings`). Ventana y halo del `look.light` de la civ.
- Hielo de las estaciones en el suelo dibujado (13 dic): surfaceWeather.ts `frozenTiles(scene,
  dayClock, rules)` da la máscara (rules/weather.ts `frozenMask`, FROZEN: nieve o mar helado) a
  saltos de `weather.seasonSteps` y una clave que solo cambia si cambia alguna casilla; tileLooks la
  recibe en `frozen` y esas casillas son un bioma más (dibujo, orillas, lo que entra). PixiSurface y
  CanvasDetail rehacen los looks al cambiar la clave. `drawSeasons` solo pinta cuadrados donde el
  suelo no lo lleva (`OverlayDraw.seasonsInGround`: 1 en Pixi, el suelo de cerca en el Canvas).
  El brillo del mar (shimmer.ts) es un `creatureDot`, como peces y manadas.
- Lo que solo sabe la vista va a los logros por `SurfaceActions.extra` (gameSurfaceActions.ts):
  `person_opened` al abrir la ficha de alguien (Dios cotilla) y `tame_seen` al tocar un animal de una
  manada domesticada (`animalNear`, `group.tame`; Pastor).
