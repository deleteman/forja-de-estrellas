# Notas de src/rules (reglas puras: física, composición, planetas, superficie, leyes)

Se carga al trabajar en esta carpeta. Las normas generales están en el CLAUDE.md de la raíz.

- Gravedad entre cuerpos: reglas puras en src/rules/physics.ts (`gravityReach`, `gravityFactor`);
  llega entera hasta `physics.gravityRange` casillas y se apaga en `gravityFade`. Fuera de alcance
  no hay atracción ni órbita posible. Los dos alcances crecen con la masa del más pesado de la
  pareja (`reachScale`, `physics.reachByMass`, con tope); también el de Órbita (`bindReach` en
  rules/multiples.ts) y las zonas de gravedad del modo grilla (`RangeDef.cells(rules, body)`).
- Nucleosíntesis: fábricas en rules.json (`nucleosynthesis`), funciones puras en
  src/rules/nucleosynthesis.ts; src/sim/ejecta.ts reparte el gas y descubre elementos.
- Las composiciones tienen 9 posiciones: 8 grupos + el linaje (rules/groups.ts), que sirve para
  saber la generación de una estrella. El linaje no cuenta como masa.
- Composición: tras los 8 grupos van tres marcas que no son masa: linaje, carbono (parte del CNO)
  e hierro (parte del Ne–Fe). Cada fábrica de rules.json lleva `carbonShare`/`ironShare`.
- Nombres y banderas: sílabas y paleta en data/names.json; generador puro con su propio azar en
  src/rules/names.ts (no mueve el del mundo); banderas en src/render/flags.ts. `civ_named`.
- Formación de sistemas con azar (`planets.formation`, funciones puras en rules/planets.ts): escala
  del sistema, ± planetas, júpiter caliente, rocoso helado, barras, lunas y anillos al nacer.
- Superficie (fase 5): generación pura en src/rules/surface.ts (alturas con `world.mapSeed` + id del
  planeta, mar = `maxSea × (1 − e^(−agua × seaPerWater))`, biomas de data/surface.json en orden de
  prioridad); puente en src/sim/surface.ts; ediciones en `planet.surface` (casilla → `land`, `sea`
  o id de bioma); vista en src/render/screens/surfaceView.ts (botón en la ficha o doble toque).
- Vida en la superficie: reglas puras en src/rules/surfaceLife.ts (orden de llegada por Dijkstra
  con costes al azar con semilla; fracciones de mar y tierra cubiertas, ciudades por etapa en
  `surface.life.citiesPerStage`, fronteras de la ciudad más cercana). Nada se guarda: sale del
  tiempo transcurrido (src/sim/surface.ts, `surfaceLifeInput`). Escena común en
  src/render/surfaceScene.ts (`sceneOf`, caché); el mini mapa de la ficha es su miniatura.
- Razas (data/races.json): reglas puras en src/rules/races.ts (`pickRace` con pesos por tipo de
  planeta y `climateBias` en su `climateK`, `makeTraits` con semilla `civ.look`). `civ.race`; los
  ritmos salen de `civBias` (personalidad × raza) en rules/civs.ts. En su clima el clima no mata a
  la vida (sim/life.ts) y `preferClimate` (expansion.ts) ordena dónde colonizar. SAVE_VERSION 13.
- Población: puras en src/rules/population.ts (`life.population` de rules.json, `shortCount`,
  `addSample`); puente en src/sim/population.ts (con la capa de la superficie cuenta lo que se ve,
  sin ella estima). `planet.stats` (muestras cada vez más espaciadas) en cada comprobación de la
  vida. Contador animado en render/ui/popCounter.ts. Pestaña Vida de la ficha y botón Vida en la
  superficie: render/ui/lifeTab.ts (estadísticas puras en src/rules/lifeStats.ts, `HISTORY_COUNTS`).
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
- Ríos: rules/rivers.ts (`rivers(map, seed, planetId, s)`, puro, `surface.rivers`): nacen en
  montañas con semilla y bajan por la vecina más baja hasta el mar u otro río; los que no llegan se
  descartan. lifeLayer los calcula (`layer.rivers`): una ciudad se va a la orilla libre si la hay
  entre las `bankPull` casillas siguientes; los campos siguen el río `fieldReach`; los caminos lo
  cruzan. Se ven en azul (`LIFE_LOOK.river`) y el toque dice «Río». `neighbors`/`tileDistance`
  viven en rules/surface.ts (surfaceLife los re-exporta).
- Leyes del universo (fase 6): puras en src/rules/laws.ts (SLIDERS, SWITCHES, `clampLaw` con
  `rules.lawLimits`, `withLaws`, `paintMix`, `mapSizeFor`). Cada partida guarda `world.laws` y el
  juego usa `withLaws(base, world.laws, world.gas)`: sus reglas comparten ese objeto, así que
  cambiar una ley (src/sim/laws.ts, `setSliderLaw`/`toggleSwitchLaw`, evento `law_changed`) llega
  en caliente. La gravedad escala la masa (`effectiveMass`, `starTypeFor` en rules/stars.ts: tipo,
  ignición y destino) y divide la vida; fusión 0 = nada se enciende. La metalicidad inicial mezcla
  `gas.primordial` con `gas.neighborhood` en el Pincel y da por existentes los elementos de
  `gas.neighborhoodSources`. Tamaño del mapa (`map.sizes`; el valor `sizes.length` es el infinito, `mapSizeFor` da
  `infinite`; `legacySizes` solo para cargar) solo al crear el universo. Los títulos pueden regalar
  (`titles[].unlocks`, `titleRewards` → `tracker.titleRewards`): Dios regala `map:infinite`. Asterisco:
  `lawsAltered` en el StateProvider del tracker, salvo `HONEST_EXEMPT` (categoría G). Pantalla en
  src/render/screens/lawsScreen.ts: tocar una ley la explica en un panel
  (`infoLines`) con su efecto ahora y lo normal; textos y plantillas con {huecos} en data/laws.json,
  rellenados por render/ui/lawText.ts (`lawEffect`, `lawValues`). SAVE_VERSION 14 (15: gas por trozos).
- Polvo de estrellas (fase 6, GDD 11): src/rules/stardust.ts. `lawDustCut` (cada ley de
  `rules.stardust.laws` quita su `weight` en proporción a lo que se aleja hacia su lado `easy`),
  `dustFactor` (1 − la suma, con `stardust.min`), `dustFor` (ceil, mínimo 1, G entero). El tracker
  lo pide con `dustFactor` del StateProvider al conseguir el logro y guarda `dust` por logro.
- Duración de la órbita: src/rules/orbit.ts (Kepler: años = UA^auExponent / masa^massExponent,
  `planets.orbit` en rules.json; `orbitSpeedFactor` = √masa para la animación). La masa que rodea
  un planeta la da sim/orbits.ts (`orbitMass`: con `circumbinary`, las dos de la pareja).
- Influencia geopolítica: src/rules/geo.ts (`systemStrength`, `influenceRadius`, `influenceAt`,
  `geoAt`; números en `rules.geo`). Manda quien más influencia suma; la zona que comparten dos está
  disputada si la fuerza de la segunda allí llega a `disputedShare` de la primera.
- Tamaños de planeta (fase 9): puras en src/rules/planetSizes.ts (`planets.sizes` de rules.json:
  masa del disco por clase, radio masa-radio, px en la vista y la tabla `categories`, en orden, con
  sus efectos declarados: `loseVolatilesPerMy`, `waterKeep`, `popFactor`, `stageTime`). `planet.mass`
  se guarda en los nuevos; en partidas de antes falta y `massOf` (sim/planetSize.ts) la deriva con
  `sizeRoll(id, bornYear)` (azar propio, no mueve el del mundo). Escenarios: `m` opcional. En los
  choques gana el más masivo (`bySize`/`absorb` en sim/impacts.ts). La trampa de la supertierra va
  por `checkAdvance(..., stageTime)` con el planeta natal (`homeStageTime` en civ.ts); la ficha
  dice el tamaño (fila «Tam.») y lo que le hace (render/ui/sizeText.ts).
  Logros: `life_started` lleva `planetSize` y `civ_stage` `homeSize` (categoría del planeta natal):
  Vida en una supertierra y Trampa de gravedad.
- Clima (fase 9): puras en src/rules/climate.ts con data/climate.json (`drivers` por etapa «desde»,
  `pulses` = sucesos del diario que lo mueven, `effects` con su `kind` y `thresholds`). Los tipos de
  efecto son módulos en src/rules/climate/kinds/ registrados en climate/registry.ts
  (`CLIMATE_EFFECT_KINDS`); `climateEffects(c)` suma los de cada umbral alcanzado. El clima entra en
  `planetTemp` como `climateC` (un grado = un kelvin). Simulación en src/sim/climate.ts.
  Margen de los umbrales: `heldClimateLevel(prev, c)` (climate.json `hysteresisC`): un umbral
  alcanzado solo se pierde al bajar ese margen por debajo. Sin él, la trampa industrial oscilaba
  en 3,8-4 para siempre y nunca sostenía +4 (tests/climateMilestone.test.ts).
- Clima en la superficie: src/rules/surfaceClimate.ts. `surfaceClimateOf(climateLevel)` da el
  `SurfaceClimate` del SurfaceInput (`seaShift` = niveles × `climate.surface.seaStep`, que
  generateSurface resta a lo generado, nunca a lo puesto a mano; `caps`; `shifts` con su franja de
  `surface.bands`). `surfaceWithClimate` (lo usan planetSurface y sceneOf, nunca generateSurface
  a secas) mueve el borde del casquete (`capLatitude`, fila con `fullRow` de hielo; la altura
  suma `altitudeLat`) y cambia biomas: de un bioma natural se cambia el bioma; de uno que crece
  (pasto, bosque) se cambia lo que crecería, con `map.grow` (lo lee `growthBiome`).
- Tamaño de los agujeros negros (fase 9): src/rules/blackHoles.ts (`holeRadiusCells`, con el
  logaritmo de la masa entre `remnants.blackHoleSize.minCells` en `neutronToBlackHole` soles y
  `maxCells` en `supermassive.mass`; `lensRadiusCells` = `lensScale` × el disco). Disco, anillo,
  lente, Órbita y Atraer salen de aquí (`bodyRadius`); el supermasivo es el último punto de la
  curva, sin número aparte. Pruebas en tests/blackHoles.test.ts.
- Lunas (fase 10): puras en src/rules/moons.ts con data/moons.json (`MOONS`: `count` por tipo y si
  no por clase, `countPower`, `gasKeep`, `icyWater`, `tide.oceanChance`, `mass`, `orbit`, nombres y
  colores en `types`). Tipos como estrategias con `moon: true` en `MOON_TYPES` (registry.ts; big_moon,
  volcanic_moon, under_ice_ocean, icy_moon, rocky_moon): `classifyPlanet` usa esa tabla si
  `PlanetFacts.moon` está (planetFacts lo pone desde `planet.moon`). `rules.planets.formation.moons`
  ya no se usa (ahora es data/moons.json `count`).
- Lunas templadas (fase 10): tipo `temperate_moon` (planetTypes/temperateMoon.ts: luna de gigante,
  templada y no helada), en `rules.life.types`. data/moons.json: `habitableGiantOdds` y
  `habitableGiantStars` (`habitableGiantRoll`), `bigMoonLifeBoost` (`lifePace`) y `sky` (eclipse en
  la superficie: `eclipseShade`, `eclipseIndex`, `eclipsePeriod`; `giantShare` del cielo).
- Plano de los pueblos (fase 11, hito 2): src/rules/settlementLayout.ts, puro (`settlementLayout`;
  `rules.surface.settlement`). Cada casilla de la ciudad (`cityTilesOf`: las de su civilización cuya
  ciudad más cercana es ella) se parte en `sub` × `sub`; nada en el mar. Edificios de
  data/buildings.json (`buildingsFor`: los de la raza en esa etapa; si no tiene, los sin raza, Kenney;
  `skins` = razas con las variantes de color de otra) y estilo por etapa en `layouts` (ring con
  fogata, organic desde la plaza, grid con calles cada `block` que hacen de hueco). Primero los
  `center`, luego por pesos con `max`. Rejilla en arrays y, por pie, desde dónde seguir buscando
  (una ciudad de 9 × 9 casillas en ~6 ms; prueba en tests/settlementLayout.test.ts). Después,
  rules/settlementGround.ts: `KIND` de cada subcelda (hierba, suelo, camino, calle, plaza,
  edificio), caminos de cada puerta (de la más cercana al centro hacia fuera; solo los que llegan),
  suelo pisado hasta `groundReach` por etapa con el borde movido `groundRough` y objetos (`props`
  de buildings.json, `on` ground o nature) hasta `propsPerTile` por casilla.
- Superficie de luna: `generateSurface` mira `moonSurfaceStyle(type)` (rules/moonSurfaces/, un módulo
  por estilo registrado en MOON_SURFACES; `moons.surface.styles` dice cuál usa cada tipo) y hace un
  mapa seco (`styledMap`: sin mar de la barra, alturas de `raiseHeight` a +`relief`, marcas del estilo
  donde nadie pintó). El tamaño va en `SurfaceInput.cols/rows` (`surfaceSize`); sin ellos, el de
  `rules.surface`. Lo hundido cae en `open_water` (helada con océano), `sea_ice` o `pit` (`still`: sin
  agua animada). rules/moonGlow.ts: `liveCracks`, `nearOpenWater`, `hasAir` (`airGases`).
- Salto y caminos de los habitantes (fase 11, hito 4): rules/hop.ts (`rules.surface.hop`:
  parábola con gravedad `hopGravity` = 8·height/air², `hopPose` agachado → aire estirado → caída
  aplastada, siempre sx·sy = 1) y rules/flowField.ts (`walkGrid` del GroundGrid con los objetos
  cerrados y `people.costs` por KIND; `flowField` = Dijkstra multi-origen en Float64Array: en
  Float32 el redondeo saltaba nodos; 8 vecinas sin colarse por esquinas; `downhill`).
- Animales (fase 11, hito 7): rules/fauna.ts con data/fauna.json (especies con `group`, `on`
  land/water/air, `biomes`, `from`/`until` de life.stages, `prey`, `tame`, `migrates`, `size`,
  `speed` × hop.stride, `leap` × hop.height, `labels`, `pixels` con el contorno puesto solo).
  `livingBiomes` (sin `types` y naturales, más pasto y bosque: los que deben tener fauna),
  `speciesFor`/`predatorFor` por pesos, `domesticates`, `migrationShift` (filas hacia el ecuador
  en el invierno de su hemisferio, de seasonShiftK). surfaceDecor da `wild`: manadas en la tierra
  que no es pasto (`life.wildHerds`, con su propio azar: `herds` no se mueve).
- Mar abierto (20 dic): rules/shore.ts (`openWater`: el punto y los ocho de alrededor a `margin`
  casillas son mar; `openWaterNear`). El barco de un puerto (render/surface/ports.ts `boatAt`,
  `surface.life.boat`) da vueltas alrededor del mar abierto más cercano por `boatLoop`: el radio
  libre por ángulo, suavizado sin pasar de él (mínimo y media de los vecinos: sin saltos), con
  estela de ondas que nacen donde pasa, crecen en elipse y se apagan (`wakeRipples`, `boat.wake`;
  ports.ts las pinta con píxeles del tamaño del dibujo y no sobre la orilla); los animales del agua (sim/fauna/wildlife.ts `offShore`) se quedan a
  `surface.fauna.shore` de la tierra: la orilla dibujada entra en el borde de las casillas de mar.
- Esperanza de vida de la raza (20 dic): `civBias` multiplica el ritmo del laboratorio por
  vida^−`life.longevity.lab` y el de la expansión por vida^`expansion` (races.json `lifespan`;
  menos ritmo = más rápido). `longevityNote` da la fila «Vida» de la pestaña Vida.
