# Notas de src/sim (simulación: estado, estrellas, planetas, vida, civilizaciones)

Se carga al trabajar en esta carpeta. Las normas generales están en el CLAUDE.md de la raíz.

- Tiempo (src/sim/time.ts): a ×1, stepsPerSecond pasos de stepYears años. Más velocidad = más
  pasos por fotograma hasta maxStepsPerFrame; por encima, cada paso cubre más años.
  `step(world, rules, years, seconds)` mueve cuerpos y gas un paso y envejece `years`;
  `seconds` (tiempo real) lo usan el parpadeo de hierro y la nebulosa, que duran segundos de verdad.
- Reloj cercano (fase 11, hito 3): `TimeControl` con `rules.surface.closeClock` (días por segundo,
  `closeSpeedIndex` propio, no se guarda). game.ts llama a `setClose(surface.closeClock)` en cada
  fotograma (desde `lod.layers.people`, `closeClockOn` de render/surfaceLod.ts; no en el globo) y
  avisa al cambiar. Los años se acumulan (`pendingYears`) y dan un paso de stepYears al llegar;
  pausar no los pierde. Textos en render/ui/clockText.ts; botones en hud.ts `timeButtons`.
- Estado del mundo en src/sim/state.ts; el paso en world.ts (que re-exporta state).
- Máquina de estados de la estrella: src/sim/star.ts + un módulo de destino por tipo en
  src/sim/fates/ (registry.ts). Choques: `resolveCollision` pura en src/sim/collisions.ts con una
  tabla de combos; interactions.ts los aplica (más desgarros, caníbales y Atraer).
- Eventos: `star_born` (con `starType`, porque `type` es el tipo de evento), `star_grew`,
  `star_named`, `gas_painted`, `star_phase`, `star_died`, `nebula`, `supernova`, `supernova_ia`,
  `kilonova`, `black_hole_merge`, `merge` (`stars` lleva `parts` y `remnant`; `accretion` y
  `swallow`, `fromX`/`fromY`/`eatenMass`/`eatenType` del comido), `tidal_disruption`, `cannibal`, `iron_touched`,
  `element_discovered`, `black_hole_placed`, `attract`. `tidal_disruption` lleva `fromX`/`fromY`
  (dónde estaba la estrella) y `starType` para su efecto. Se publican en el EventBus desde game.ts.
- Planetas (fase 3): reglas puras en src/rules/planets.ts; tipos como estrategias en
  src/rules/planetTypes/ (registry.ts, orden = prioridad). Simulación en src/sim/planets.ts:
  `world.planets` (con `hostId`), discos (`world.disks`) que se condensan en
  `planets.diskSeconds` segundos reales, reclasificación en cada paso según la fase de la estrella.
  Los poderes de planeta implementan `tapPlanet`/`dropPlanet`; la vista de sistema está en
  src/render/screens/systemView.ts (escala logarítmica en src/render/systemGeometry.ts).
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
- Choques de planetas, nivel `hard` (entre medio y brutal) y golpe rasante (`grazeChance`, tirado
  al resolver): resultados `strip`, `eject`, `giant_merge`, `brown_dwarf` (crea una enana marrón
  y la liga a la estrella). Tras cualquier resultado, escombros con vida (`life_started` con
  origen `debris`).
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
- Extras de la fase 4: personalidad de civilización (`life.personalities`, sesgos en
  rules/civs.ts), panspermia (src/sim/panspermia.ts, `life.panspermia`) y planetas errantes
  (src/sim/rogues.ts, world.rogues; `ejectPlanet` con posición los crea; `planet_captured`,
  `rogue_lost`). Los captura la estrella viva más cercana que los tiene dentro de su gravedad
  entera (`captureReach` = `fullGravityCells` de rules/physics.ts; ni la suya ni las de su
  sistema); `rogues.captureCells` solo es el trago del agujero. La órbita es una libre al azar
  (`freeOrbit`, semilla propia, ± `spacingJitter`).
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
  Las otras civilizaciones del planeta sobreviven y queda al mando la primera, pero cada una baja
  una etapa (`regressCiv` causa `nuclear`): evento `nuclear_survived` (`regressed`), historia
  `nuclear_survivor`; la entrada `nuclear` lleva `who`. Aviso `nuclearNotice` (lifeNotices.ts).
- Varias civilizaciones en un planeta: `planet.life.peoples` (civId + capital); `planetCivIds`,
  `civPlanets` y `leavePlanet` en civ.ts. Al perder una guerra, sus pueblos pasan a la ganadora.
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
- Varias civilizaciones en un planeta: src/sim/sharedPlanets.ts (`rules.life.sharedPlanet`). Nacen
  a la vez al llegar a civFrom (`bornTogether`, azar propio), el pincel Tribu pone todas las que se
  quiera (`createCiv` con `join`, `addPeople`) y una interestelar puede asentarse en un planeta
  ocupado de un sistema ajeno (`settle`, `civ_claimed` con `how: settled`) en vez de pelear. Tras
  `meetAfterMy` de convivir, `meetPlanetmates` se alía (allianceChance con sus personalidades) o
  pelea por ese planeta (`war` con `planetId`, evento con `onPlanet`). Las capitales sin casilla se
  separan `surface.life.capitalSpacing`.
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
- Sembrar elemento (`seedElement` en godPowers.ts): el carbono y el hierro llevan su marca. La nube
  recuerda el elemento concreto: src/sim/seeds.ts (`world.seeds`, casilla → números atómicos; se
  olvida al vaciarse la casilla). Lo recogen la protoestrella, Comprimir y la acreción
  (`body.seeded`); los planetas lo tienen seguro (`seededElements` en formPlanets); vuelve al gas
  al morir (`Ejection.seeded`), pasa al choque (applyResolution) y se ve en las fichas («Semb.»).
- Desastres de superficie: src/sim/surfaceDisasters.ts (`SURFACE_DISASTERS`: meteor, plague,
  drought; `strikeSurface`, `rules.surface.disasters`). Botones con `disaster: true` en
  input/surfaceTools.ts (un toque, radio propio; `requires` con candado como los poderes: Cinturón,
  Chimeneas y Jardín dan `power:meteor`, `power:surface_plague`, `power:drought`; Bajo el fogonazo,
  `power:flare`). Fogonazo (16 dic): `wholePlanet` (sin radio) y `eventFields` (el evento es el
  `flare` de su estrella con `radiusAU` hasta el planeta y `god: true`); el daño lo hace la catástrofe
  `flare`, que respeta ese `radiusAU`. `strike` de life.ts emite `civ_struck` (`cause`) si hay civilización. Meteorito = cráteres (ediciones) y, sin
  civilización, `extinctionChance` de devolver la vida compleja a microbios; Plaga =
  `planet.blights` (zonas sin ciudades hasta `until`, `blocked` del LifeLayerInput); Sequía = lo
  verde pasa a desierto. Perder `cityLossForStageDown` de las ciudades baja una etapa
  (`regressCiv` con causa). Eventos `meteor_impact` (`extinction`), `surface_plague`, `drought`;
  historia `meteor`, `blight`, `drought`. Las catástrofes de `scorchKinds` ponen
  `planet.scorchedUntil` (mapa marrón y sin plantas: `scorched` en sim/surface.ts).
- Modo caos: src/sim/chaos.ts (`CHAOS_EVENTS`, `rules.chaos`, `world.chaosYears`): estrella
  errante, agujero negro vagabundo y cometa gigante; evento `chaos_event` (`kind`), aviso en
  render/ui/chaosNotices.ts.
- Modo editor: src/sim/editor.ts (`EDITOR_BODIES`: restos con su masa de rules.json;
  `editorStarMasses`, una por banda; `placeEditorStar`/`placeEditorBody` emiten `body_placed`;
  `toggleDiscovered` marca un elemento como `bigbang`, H y He fijos).
- El bucle de las estrellas (`updateStars`) está en src/sim/starUpdate.ts, no en star.ts: los
  destinos de fates/ importan star.ts y la tabla no puede formar ciclo con él
  (tests/fatesCycle.test.ts).
- Universo de un escenario: `world.fromScenario` (worldFromScenario lo pone, se guarda). Lo que
  pasa en él no da logros (`worldEarnsAwards` en src/gameAchievements.ts); solo los de fuera de la
  simulación. Duración de la órbita de un planeta: sim/orbits.ts (`planetYear`, `orbitMass`).
- Gas por trozos (fase 8): src/sim/chunks.ts (trozos de `chunks.size` celdas, `gas.chunks`; solo
  existen los que han tenido gas) y src/sim/gasDiffuse.ts (difusión). Una celda es `i = cellKey(x, y)`
  (clave global, admite negativas; `cellX`/`cellY` la deshacen), nunca `y × cols + x`. Para leer:
  `densityAt`, `groupAt`, `metallicity`; para recorrer el mapa, `forEachChunkSlot` o `flatLayer`.
  Con todos los trozos despiertos da lo mismo bit a bit que la rejilla de antes (tests/chunks.test.ts
  contra tests/helpers/legacyGas.ts): no cambies el orden de las sumas en gasDiffuse ni en driftGas.
  Un trozo que falta es pared salvo que el borde pase de `chunks.spawnDensity`; uno dormido
  (`awake` falso) solo cambia por su borde con uno despierto. Las celdas válidas son
  [minX, maxX) × [minY, maxY) (con bordes, 0..cols × 0..rows; en el infinito, `gas.infinite`, hasta
  `map.infinite.limit` en cada sentido, también negativas). El guardado va por trozos
  (save/gasSave.ts); los escenarios siguen en rejilla plana (`flatLayer`/`setFlatLayer`).
- Trozos dormidos: src/sim/chunkSleep.ts (`updateChunkSleep` en cada paso, antes de driftGas).
  Despiertos: los que se ven (`world.watch`, que pone game.ts desde la cámara en cada fotograma; no
  se guarda) con `chunks.viewMargin`, los que tienen un cuerpo a driftRadius/accretion.radius y los
  tocados hace poco (addGasAt, takeFraction y addComposition llaman a `holdChunk`:
  `chunks.holdSteps` pasos). Tope `chunks.maxAwake` (lo visible primero, luego por cercanía). Sin
  `watch` todo despierto (pruebas, mediciones). Un trozo que se duerme vacío se borra.
- Pasos por fotograma limitados por tiempo (time.ts, `sim.stepBudgetMs`): game.ts mide los pasos
  (`recordSteps`) y `stepCap` da los que caben (al menos 1). Los años no se pierden: cada paso
  cubre más; lo que se frena a ×100/×1000 es el movimiento.
- Rejilla espacial: src/sim/spatialGrid.ts (`nearPairs(puntos, alcances)`: para cada i, los j > i
  en orden con distancia ≤ max(alcance i, alcance j); con menos de 24, todas las parejas). La usan
  applyGravity (alcance `gravityLimit`), handleCollisions (2 × (radio + desgarro del agujero)) y
  handleCannibals (con margen CANNIBAL_SLACK). Da lo mismo que el doble bucle de antes
  (tests/spatialGrid.test.ts contra tests/helpers/legacyPairs.ts); un alcance nuevo de una
  pareja debe caber en el de su cuerpo más grande.
- Cuerpos activos: src/sim/activeBodies.ts. Por encima de `chunks.maxActiveBodies` (y con
  `world.watch`), solo los más cercanos a lo que se ve se mueven, atraen, arrastran y tragan gas
  (step en world.ts pasa esa lista); los demás siguen envejeciendo y pueden chocar.
- Bordes (fase 8): src/sim/border.ts. moveBodies recibe el gas: `softBorder` (a menos de
  `map.border.cells` frena lo que sale y empuja hacia dentro) y `hardBorder` (rebote de siempre).
  Sistemas y órbitas usan `mapBox`. En el infinito no hay bordes; el caos entra por el borde de
  lo que se ve. Vacío del infinito: src/sim/void.ts (`updateVoid` al final del paso, cada
  `map.void.checkSteps`): un cuerpo suelto sin nada a `lostCells` (cuerpos, gas, la vista) se
  pierde (`body_lost`, `body.adrift`: activeBodies lo salta, sigue envejeciendo) y vuelve en cuanto
  algo se acerca o se mira; los errantes se pierden del todo (`rogue_lost`).
- Pincel alejado (input, gamePowers.ts `zoomedBrushRadius`): por debajo de zoom 1, Pincel, Borrar y
  Sembrar crecen como 1/zoom hasta `powers.maxZoomedBrush`, así una pasada deja la misma densidad
  que de cerca (tests/brushZoom.test.ts). Comprimir no cambia (las estrellas salen igual).
- Naves interestelares: src/sim/ships.ts. updateClaims (expansion.ts) lanza una nave al sistema
  reclamable más cercano, sin límite de alcance (`launchShip`, `ship_launched`); tarda distancia /
  `life.expansion.shipCellsPerMy` M años. `updateShips` (al principio de updateExpansion) resuelve
  las que llegan con `claimSystem` (colonia, vida propia, asentarse o guerra) o las desvía al
  siguiente más cercano desde donde están (`retarget`). Una por civilización (`shipOf`).
  `shipPosition` va en línea recta hacia donde está ahora la estrella destino.
- Galaxias: src/sim/galaxy.ts. `body.supermassive` (poder Supermasivo, `placeSupermassive`): su
  masa es la de verdad; en la gravedad, el radio, el desgarro y la deriva cuenta `gravityMass`
  (rules/physics.ts, `supermassive.gravityMass`). `applyGalaxies` (en step, tras applyGravity)
  atrae hasta `reachCells` sin raíles; los ligados (energía < 0, `body.boundTo`) van sin rozamiento
  (moveBodies `frictionless`). No hace pareja en applyGravity ni forma sistemas: bindStars con un
  supermasivo de centro es `orbitGalaxy` (setCircularOrbit con `centralPull`).
- Etapa Galáctica (tras Interestelar, que ahora dura 100 M años): pide oro y torio y `minSystems`
  (requisito nuevo de la etapa: `checkAdvance(..., systems)` da `missingSystems`, la ficha dice
  «atascada: faltan N sistemas»). Flota (`fleet`, `expansion.fleet`, `fleetOf` en ships.ts):
  varias naves a la vez, más rápidas, cada una a un destino distinto. Habilidades en
  src/sim/galactic/ (tabla GALACTIC_ABILITIES, `updateGalactic` tras updateExpansion en life.ts,
  cada `life.galactic.everyMy`): shieldStar (Empujar, `pushImpulse` ahora en godPowers.ts),
  igniteStar (Comprimir: createProtostar/gatherGas/releaseProtostar), formPlanet (formPlanets con
  el polvo de alrededor) y recyclePlanet (destroyPlanet causa `recycled` + formPlanets; nunca con
  vida). Eventos `galactic_*` con anillo dorado (render/fx/galactic.ts). Una etapa sin aspecto en
  surface.json usa el de la anterior (`stageLookAt`).
- Balance de los imperios (fase 8): freno por tamaño en `claimIntervalYears` (rules/civs.ts; por
  encima de `expansion.sprawlFrom` sistemas, ×(1 + extra / sprawlSystems)) y secesión en
  src/sim/secession.ts (`updateSecession` tras updateExpansion; `expansion.secession`, azar propio
  con hashSeed): el sistema más lejano a la capital se independiza con los suyos más cercanos
  (`newCiv` de civ.ts, misma raza, `stageDrop` etapas menos; `leavePlanet(..., 'seceded')`, historia
  `seceded`). Evento `civ_seceded` (diario, aviso `secessionNotice`, anillo en fx/secession.ts).
- Rendimiento con muchas colonias: `findBody` usa un índice id → posición por lista (WeakMap en
  state.ts, se comprueba en cada consulta y se rehace si la lista cambió). `spreadLife` mira los
  candidatos una vez por comprobación, no por cada planeta con vida (da lo mismo que antes:
  tests/galacticBalance.test.ts). Al recorrer planetas × planetas, nunca `find` dentro del bucle.
- Clima (fase 9): src/sim/climate.ts (`updateClimate` al final de cada comprobación de la vida). Lee
  el diario por `world.climateSeq` (los `pulses`: `civ_stage` con `up` a Industrial, volcán,
  meteorito) y cada `evaluateMy` (`world.climateClock`) mueve `planet.climate` (tendencia) según la
  etapa, quita los `climateOffsets` acabados y apunta cada umbral cruzado desde `climateLevel`
  (que sale de `heldClimateLevel`, con el margen `hysteresisC` al volver hacia 0):
  historia `climate` (value = umbral, from up/down) y evento `climate_changed` (`at`, `up`,
  `effects`, `hasCiv`, `stage`, `cause` god/civ/nature: god si lo llama un poder, civ si la etapa
  tiene driver, y `peak`: `planet.climatePeak`, el umbral más caliente desde que salió de 0). `planetClimateC(p)` = tendencia + desvíos. Al cruzar umbrales,
  src/sim/climateSea.ts (`shiftCoasts`): si cambia el mar, historia `sea_level` y
  `sea_level_changed` (`levels`, `delta`); si sube (o el umbral trae `coastLost`), compara las
  ciudades del mapa de antes con el de después (`planetSurface(..., level)`): las que quedan bajo el
  agua van a `planet.sunken` (ruinas) y, con `coastLost`, también se pierden las de la orilla
  (`city_flooded`, historia `flooded`); `regressLosers` (surfaceDisasters.ts) baja una etapa con
  causa `climate`. Población: src/sim/populationLoss.ts (`POPULATION_LOSSES`, una causa por
  entrada, derivadas, nada guardado): el clima (`popFactor` de `climateEffects(climateLevel)`,
  −25 % a +3 y −2) y el supervolcán (`supervolcano.popLoss` durante `harvestMy` M años desde su
  entrada de historia). `populationInputOf` multiplica `density` por `populationLossFactor`; la
  ficha dice «Población −X %: causa» (hazardText.ts). Las cosechas de la franja cálida
  (`harvestLost`) aún no se ven en los campos.
- Finales del clima: src/sim/climateEndings/ (`CLIMATE_ENDINGS`, un módulo por final, números en
  climate.json `endings`). Se evalúan al final de `evaluateClimate`; `planet.climateSince` es el
  año desde el que está en su umbral (los niveles no pasan de +4 ni −3). Una civilización con
  surviveClimate en el planeta lo protege (`isSheltered`). `extinction`: +4 sostenido → todas sus
  civilizaciones mueren o lo dejan y quedan microbios (`cullToMicrobes`; `climate_extinction`).
  `runaway`: además en la parte interior de la zona templada (`innerTemperate`) → `planet.greenhouse`,
  el clima sube en línea recta hasta pasar `lavaK` (sin deriva de etapa) y al acabar es lava con
  causa `climate` y `endLife` con `runaway_greenhouse` (`runaway_greenhouse` al empezar). `snowball`:
  −3 sostenido → `planet.frozenSince`, la civilización pierde `cityLoss` de las ciudades del mapa
  sin clima (regressLosers) o, sin ella, la vida compleja vuelve a microbios (`snowballRoll`, semilla
  propia); `snowball_ended` al salir de −3. Historia `climate_extinction`, `greenhouse`, `snowball`.
- Catástrofes que pasan solas: src/sim/natural/ (`NATURAL_DISASTERS`, números en climate.json
  `disasters`, puras en rules/naturalDisasters.ts). updateClimate las llama por planeta cada
  `evaluateMy` con los años pasados; cada una tira con su semilla (`naturalRandom`, nunca el
  world.rng). `bombardment`: derivado de `p.bornYear` (+`beltExtraMy` con cinturón,
  `bombardmentEndOf`); desvío de clima `bombardment` hasta su final; `p.bombardment` on/done solo
  para avisar una vez; `inBombardment` pone a 0 el contador de sim/life.ts si aún no hay vida.
  `supervolcano` (`eruptAt`, también para el pincel): cráter, ciudades a `cityRadius`
  (regressLosers causa `supervolcano`), blight a `lifeRadius`; el −2 °C es un pulse del evento.
  `belt_impact` (`beltStrike`): `strikeSurface('meteor', ..., { event: 'belt_impact', from: 'belt',
  random })` (no da logros de Meteorito), elementos del cinturón al planeta, `belt.left` −
  `depletePerImpact` y `belt_emptied` al vaciarse; `wave`/`ports` si cae en el mar. Deshielo
  brusco: natural/flashMelt.ts (`checkFlashMelt`, desde evaluateClimate al cruzar +2 con
  casquetes > `capsShare` del mapa de antes; `flash_melt`). En pruebas de vida que no van del
  bombardeo, el planeta nace viejo (`p.bornYear` atrás).
- Defensas (fase 9): src/sim/natural/defenses.ts (`DEFENSES`, habilidad de `life.abilities` por
  entrada; `defenderOf` elige la civilización de etapa más alta del planeta). `predictEruption`
  (Electrónica): la tirada del supervolcán queda en `p.eruption` (casilla, año + `warnMy`, civId)
  y estalla a su hora con `eruptAt(..., { evacuated })`: historia `from: 'evacuated'`, sin
  regressLosers ni −15 %. `deflectHome` (Espacial, solo `civ.homeId`) y `deflectAll`
  (Interestelar): el asteroide no cae ni vacía el cinturón. Evento `civ_defended` (`kind`,
  `defense`, `civId`, `civ`), historia `defended` (value = la catástrofe, `who`).
- Quitar un cinturón (fase 9): src/sim/beltPowers.ts. `throwBeltIntoBlackHole` (`belt_swallowed`,
  con `holeX`/`holeY`) y `gatherBelt` (planeta de su sistema: sus elementos y hierro/roca por
  `planets.asteroidAmount`; `belt_gathered`, historia `belt_gathered`). Los eventos llevan
  `distance` y `metal` para dibujarlo (render/beltFx.ts). Sin cinturón no hay impactos.
- Calentar y Enfriar cuentan para el clima: `thresholdClimateC(p)` = `planetClimateC` + `p.heat`
  (lo que miran los umbrales en evaluateClimate); la temperatura sigue con `heat × heatStepK` en
  planetTemp, así una partida de antes carga igual y sus escalones ya son grados.
- Lunas como cuerpos (fase 10): src/sim/moons.ts. Una luna es un `Planet` con `hostPlanetId` y
  `moon` (órbita en radios del planeta, marea, `ocean`, `big`); `hostId` sigue siendo la estrella y
  `distance` la de su planeta (updateMoons la copia cada paso, tras updatePlanets). Viven en
  `world.moons`, no en world.planets: órbitas, choques y recuentos no las ven; la vida sí, por
  `lifeBodies` (ver «Lunas templadas»). Ids desde `MOON_ID_BASE` (moonIds.ts,
  `world.nextMoonId`) y azar propio (`moonRandom`, mapSeed + id del planeta): con la misma semilla los
  planetas salen igual que antes (addPlanet conserva el orden de tiradas: ángulo, lunas, anillos).
  `findPlanet` encuentra también lunas. Destruir el planeta = `moon_lost` (dropMoonsOf); expulsarlo
  = viajan en `rogue.moons` y vuelven al capturarlo; fusión = `adoptMoons`; choque medio = `addBigMoon`
  (y `moon_formed`). Evento `moon_born` (`planetId`, `moonType`, `tide`, `big`).
- Vida bajo el hielo (fase 10): src/sim/moonLife.ts (`checkMoons` desde updateLife tras los
  planetas; puras en rules/life.ts: `underIceConditions` solo pide el tipo `under_ice_ocean` y CHNOPS,
  `underIceDue` con `underIce.stableMy` de data/moons.json, tope `underIceCap` = Vida compleja). No
  usa el azar del mundo. Inmune a `underIce.immuneTo` sin código aparte: applyCatastrophes recorre
  `lifeBodies`, que deja fuera estas lunas; `shieldMoons` apunta que resistió (historia `survived` con from
  `under_ice`, `life_survived` con `underIce`). Océano conocido = `moon.oceanFound` por
  `markOceanFound` (`moon_ocean_found`, `by` glow al llegar a `glowStage` o probe si una
  civilización desde `probeFrom` tiene un planeta en el sistema; historia `ocean_found`).
  `moon_lost` con vida acaba en `life_ended` (LOST_PLANET). La ficha dice «atascada: bajo el hielo
  no hay Tribus» (`LifeStatus.capped`). `emitEarlyStage` vive ahora en lifeState.ts.
- Lunas templadas (fase 10): `lifeBodies(world)` (planets.ts) = planetas + lunas que no son de océano
  bajo el hielo. Lo recorren la comprobación de la vida y las catástrofes (life.ts), `civPlanets`
  (civ.ts), `hostsByCiv`/`tidySystems` (expansion.ts) y `samplePopulations`: una luna
  `temperate_moon` es un planeta a todos los efectos (vida, Tribus, civilización). `moon.giant` lo copia
  updateMoons de su planeta. Gigante en la zona templada al formarse: `temperateGiant` en
  formPlanets (azar propio, `TEMPERATE_GIANT_SALT`; la tirada del mundo se hace igual). Luna grande:
  `bigMoonHosts` en updateLife multiplica los años de estabilidad y de las primeras etapas por
  `lifePace` (no los de la civilización).
- Superficie de luna: `surfaceInputOf` pone el tamaño de `moons.surface` a toda luna y quita el clima
  a las secas; `surfaceLifeInput` no pone microbios en el suelo de una luna seca (la vida bajo el hielo
  brilla por las grietas). En `paintSurface`, una luna seca no cambia la barra de agua ni manda
  `islands`/`landShare` (Pangea); abrir hielo llama a `openIce` (historia e `ice_opened` con `ocean` y
  `killed`; con océano, `markOceanFound(..., 'opened')`).
- Poderes sobre lunas: src/sim/moonPowers.ts (números en data/moons.json `powers`). Empujar con zoom
  arrastra una luna (`Power.dropMoon`, `moonDrop` de render/moonView.ts: sobre su planeta, entre sus
  lunas = nada, fuera = órbita). `freeMoon`: pasa a world.planets con su id (findPlanet busca en
  las dos listas; `planetName` sigue «Luna N»), historia `freed`, `moon_freed` (`thaw`) y luego
  movePlanet (órbita, choque, errante). Helada (`thawTypes`) a la zona templada: `p.thaw`
  (`chillK` resta en planetFacts, sigue bola de nieve) hasta `until`; `updateThaws` (world.ts,
  tras updateMoons) la reclasifica (causa `thaw`), historia `thawed`, `moon_thawed`. `crashMoon`:
  Impact con `forced` (sin tirar en la tabla) → `moon_crash` en IMPACT_OUTCOMES (masa y elementos,
  cráter `moon_crater` con strikeSurface y semilla propia, funde si no es gigante; sin luna nueva).
- Lunas colonizadas: src/sim/moonColonies.ts (data/moons.json `colony`). updateColonies prueba
  antes `moonTargets` (lunas del planeta natal, la grande primero; luego las de `icyTypes` de los
  gigantes de sus sistemas): en las de `types` una colonia normal (colonize, p.life); en las de
  `baseTypes` (océano bajo el hielo) `placeBase` = `moon.base` (civId, since, probed), la vida de
  debajo sigue aparte. `civ_claimed` con `how: base`, historia `base`. `updateBases` (al final de
  updateExpansion): sin su civilización o su sistema se pierde (`moon_base_lost`, historia
  `base_lost`); a los `probeMy` sondea (`markOceanFound` probe, `moon_probed` con `stage`, historia
  `probed` con la etiqueta de la etapa). claimTarget: planeta vacío → luna vacía → vida propia.
  `icyMoonsOf` (colonias + bases heladas de una civilización en un sistema) es para el −25 % de la
  terraformación.
- Terraformación (fase 10): src/sim/terraform.ts (`world.terraforms`, `updateTerraform` tras
  updateExpansion en life.ts; números en data/terraform.json, puras en rules/terraform.ts). Pasos
  como estrategias en src/sim/terraformSteps/ (TERRAFORM_STEPS, en orden: temperatura = escalones
  de heatPlanet, agua = cometHit, aire = barra de gases hasta `hasAir` × overshoot, suelo =
  giftAsteroid con los CHNOPS que haya en el sistema; `stuck` dice el que falta). El paso en curso
  es siempre el primero que falta (se deriva del planeta); el proyecto guarda solo plan, unidades al
  empezar el paso, años por unidad (con personalidad e `icyMoonsOf`) y años de la unidad actual.
  Candidato: `pickCandidate` (menos pasos, luego el más cercano; `canTerraform`: ni gigante ni
  > maxK ni vida propia desde `nativeLimit` salvo bajo el hielo, y `endsHabitable` con
  `terraformedType`). Una luna de marea alta calentada sale volcánica: no se elige. Pausa si baja
  de `from`, falla (`terraform_failed` con `cause` star_phase/climate/lost/abandoned) si cambia la
  fase de la estrella, hay invernadero o bola de nieve, o pierde el sistema (si otra se queda el
  planeta, sigue la obra, historia `taken`). Supernova (`loseStepOn`, lee el diario por
  `world.terraformSeq`): `terraform_setback`. Al acabar: `planet.terraformedBy`, la colonia pasa a
  origen `terraformed` (ciudades, y su vida queda si la civilización se va). Sin otro candidato, la
  que se lo quitó es guerra (`war` con `opts.reason: 'terraform'`, azar propio). Textos en
  render/ui/terraformText.ts (ficha en HAZARD_NOTES, historia `terraform`, avisos).
- Influencia del dios en la terraformación: src/sim/terraformGod/. `GOD_HELPS` (registry.ts, una
  entrada por poder: bless, curse, heat, cool, comet, asteroid, seed_life) con `projects` (targets.ts:
  las obras de la civilización del planeta o solo la del planeta) y `apply`. Los poderes pasan por
  `helpTerraform(world, rules, p, power, { z, effect })`: mira qué obras ayuda, hace el efecto propio
  del poder (`effect(helped)`: Calentar no da su escalón suelto si ayudó; el cometa y el asteroide
  ponen su agua o su elemento al chocar, en bolides.ts) y apunta historia `terraform` from `helped`
  (value = efecto) y `terraform_helped` (`power`, `effect`, `step`); luego `syncProject` (un paso
  acabado desde fuera cuenta como hecho, con `terraform_step`; advance hace lo mismo). Bendecir
  multiplica años y años por unidad por `god.blessShare` una vez por paso (`t.blessed`). Maldecir
  cancela (causa `curse`). Finales por el diario (endings.ts, `GOD_ENDINGS`, leídos en readJournal
  de terraform.ts): `planet_destroyed` black_hole → `swallowed`, `planet_ejected` push → `pushed`,
  `planet_impact` con el planeta → `impact`; `loseColony` quita su vida, su pueblo o su base.
- Habitantes (fase 11, hito 4): src/sim/people/. Una muestra viva, con semilla y sin guardar:
  `Crowd` por plano (`crowdOf`, WeakMap: plano nuevo = gente nueva) con `setActive` (las que sobran
  del tope esperan en casa sin ocupar sitio) y `advance(now, night)` a `people.tickHz` (reloj de la
  vista, se para en pausa). Máquina de estados explícita: `choose` puntúa los `states` de
  data/people.json (necesidad + `nightRest`/`dayWork` + ruido propio con hashSeed), fase `go` a
  saltos de hasta `hop.stride` cuesta abajo por el campo y `stay` dentro (edificio) o paseando fuera
  (`wander`); lo de `night` no acaba mientras es de noche. Separación: `occupied` (cada subcelda,
  quién está o la ha pedido al saltar); atascado > 6 pasos se aparta. Destinos como tabla `PLACES`
  (townPaths.ts: home, food, work, cult, shelter, plaza, nature; `job` = el `at` del oficio;
  `fallback` de people.json). `peopleQuotas` reparte `maxAgents` desde el centro de la pantalla.
- Perfil (fase 11, hito 5): rasgos puros en rules/traits.ts con data/traits.json (`rollTraits` con
  el azar propio de la persona, `withTrait` quita el contrario y no pasa de `perPerson[1]`,
  `needRate`/`stateBias` los usa crowd.ts, `reactWeight` es para el hito 6, `relations` da amigos o
  rivales de más). `Person` lleva `age`, `traits`, `mood`, `inspired`, `leader` e `history`.
  profile.ts: `moodOf`, `relationsOf` (familia = su casa). actions.ts: PERSON_ACTIONS (una entrada
  por acción, `arg` trait/job) y `personCommand` (apply guarda la gente del pueblo y
  world.notables; undo lo restaura). Notables (notables.ts, `world.notables`): planeta + casilla del
  pueblo + número en la multitud; `CrowdInput.notables` los devuelve al poblar (`restore`).
  Números en `rules.surface.people` (`actions`, `relations`, `historyMax`).
  Vida y muerte (15 dic, generaciones derivadas): rules/lifespan.ts. Cada número de la multitud es
  un sitio con su reloj (`lifeSlot`: esperanza = `lifespan[etapa]` × races.json `lifespan` ±
  `lifeSpread`, vida adulta desde `adultAge`); `lifeAt(slot, año)` da generación y edad. La
  semilla de cada persona lleva su `gen`. El año es `world.year + TimeControl.pendingYears`
  (game.ts → `SurfaceView.pendingYears`): world.year va a saltos de stepYears y con él sola la edad
  no se movía. `Crowd.setYear` (cada fotograma, desde people.ts) sube
  edades y sustituye a quien murió por la siguiente generación en su mismo sitio; `alive(p)`.
  Un notable es de una generación (`Notable.gen`); muerto, deja linaje (ver «Linajes»).
  Cambio de líder: la anterior viva (a la vista o solo en world.notables, `genOf`) pierde
  `actions.leader.mood`, pasa a `exLeader` y su historia lo cuenta (`addHistory`); las que
  murieron siendo líderes no se tocan.
- Reacciones (fase 11, hito 6): data/reactions.json (una entrada por reacción: `events`, `when`,
  `scope` planet/star/civ/night, `reachTiles`, `do` en orden con `chance` × traits.json `react` y
  `ability` de life.abilities: `shelterFlare`, `quarantine`). Puro en sim/people/reactions.ts
  (`reactionFor`, `reachOf`, `reachesCrowd`, `applyReaction`; el golpe `hit` a su hora con
  `Crowd.schedule`: a quien sigue fuera, `flareEffect` → `outcomes` die/sick/trait:<id>/none).
  Suscriptor: sim/people/reactionFeed.ts (`ReactionFeed`, en SurfaceView; game.ts suscribe
  `surface.onEvent`; reloj = dayClock de la vista). Reparte a cada pueblo en people.ts antes de
  `advance` (`Crowd.reactionSeq`: un pueblo nuevo no revive lo de antes; la noche, al caer:
  `wasNight`). `Person.reaction` fuerza el estado (`Crowd.force`, estado `react:<respuesta>`);
  destinos nuevos en PLACES: `away` (huir: hierba más lejos del centro) y `cover` (el refugio o,
  sin él, la puerta de edificio más cercana). Muerte antes de tiempo: el notable guarda `died` y
  la que entra es la heredera (`heir`, `heirOf`: otra semilla; `findNotable` la lleva). Quien
  sobrevive al golpe al aire libre se guarda (`Person.notable`, la marca ya no sale de la
  historia). `meteor_impact`, `surface_plague` y `drought` llevan ahora `tile`.
  Huida (16 dic): `away` con `Seeker.dir` (`fleeDir`): al lado contrario de la casilla del evento
  (`applyReaction(..., where)`, el suscriptor pasa `reach.tile`) o, con `toward: pole`, al polo más
  cercano (`deliver(..., rows)`). Scope `dawn`: al amanecer, si el planeta cumple `planetWhen`
  (`heat_long`: `climateLevel` ≥ 1 → `migrate`). Noche: `lamp` (a casa a encender la luz). La misma
  línea en la historia no se repite: pasa al final con el año nuevo. `Crowd.litBuildings()` = los
  edificios con alguien dentro (`TownPaths.doorOwner`), para las luces.
- Animales (fase 11, hito 7): src/sim/fauna/. Muestra viva con semilla y sin guardar, como la gente.
  groups.ts `faunaGroups` (puro): un grupo por punto de lejos de surfaceDecor (`herds`, `wild`,
  `fish`, `birds`, `whales` → herd/school/flock/pod) con la especie de su bioma (lo crecido o el
  del suelo) y la etapa del planeta; con `fauna.predatorChance`, depredadores en su `lair` a
  `predatorOffset`; y junto a cada pueblo que ya domestica (life.abilities.domesticate) un rebaño
  `tame` justo fuera de él. wildlife.ts `Wildlife` (una por escena): subceldas del mundo (las de
  `settlement.sub`, x da la vuelta), `occupied` por medio (el aire aparte), `setActive` por grupo
  (primero la manada, luego los depredadores) y `advance` a `fauna.tickHz`. Estados como tabla en
  states.ts (`FAUNA_STATES`: flee, hunt, migrate, tame, graze; gana el que más puntúa). La caza:
  si el salto acaba a `catch` de la presa se le echa encima (`pounce`/`pinnedBy`: ya no salta) y
  la atrapa al caer; la presa deja una marca `markSeconds` y su número vuelve a nacer (otra `gen`)
  a los `respawnSeconds`. Migrar: `home` baja las filas de `migrationShift` (rules/fauna.ts).
  Dormir y sustos (16 dic): `sleep` a su hora (`sleeps` night/day de fauna.json, `sleepsNow`, la
  noche de su columna con `setNight`; las aves solo sobre tierra), `panic` (huye del sitio del
  evento) y `cower` (quieto), con `sleepScore`/`scareScore`. sim/fauna/scares.ts `deliverScares`
  lee el ReactionFeed (`after`, `last`) y, con fauna.json `reactions`, llama a `scareTile`; el susto
  que le llegó a un animal (`Animal.fright`) le dura aunque huya más allá de su alcance.
- Linajes (fase 11, hito 8): sim/people/lineage.ts (puro, nada guardado). `lineageOf`: quien vive en
  un sitio desciende del último notable anterior de ese sitio (`parentOf`, por gen y heir; la
  heredera de quien murió antes de tiempo también); cada rasgo pasa con `people.lineage.inheritChance`
  por generación (`inheritedTraits`, tirada propia por sitio, generación y rasgo; lo perdido no vuelve;
  más allá de `maxGenerations`, nada) y, sin rasgos, no hay linaje. Si la de antes descendía a su
  vez, el fundador viene de más atrás. Crowd.spawn pone `Person.lineage`, junta rasgos
  (`mergeTraits`: los heredados primero) y apunta «Desciende de X» en su historia; marca `lineage`
  (people.json). `Notable.life` (el reloj de su sitio, `Crowd.slot`) y `civId` los pone keepNotable
  (y restore a los de antes). sim/people/lineageUpdate.ts `updateLineages(world, rules, año)`, desde
  game.ts en cada fotograma con world.year + pendingYears: `notable_died` una vez (`ended`; `heirs`,
  `early`, `story` = su última línea) y `civ.lean` = `civLeans(livingLines(...))` (traits.json
  `personality` × `pushPerTrait`, tope `maxPush` repartido en proporción); si cambia `topLean`
  (desde `showFrom`), `civ.leanTop` y `civ_leaned`. `civBias(..., civ.lean)` (rules/civs.ts
  `leanedBias`: alianza sumada, ritmos en proporción) en todos sus usos; la ficha del planeta dice
  «pacífica, tira a expansiva» (`LifeStatus.civLean`).

- Logros de la gente (20 dic): `flare_marked` (sim/people/reactions.ts, quien sobrevive a un
  fogonazo con rasgo; sin plantilla, no va al diario) y `lineage_lasted` (lineageUpdate.ts: el
  linaje del último notable muerto de un sitio llega a `lineage.lastedAt` generaciones; una vez,
  `Notable.lasted`; con su línea en el diario).
