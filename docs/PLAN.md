# Forja de Estrellas — Plan de desarrollo

Oct 31, 2026 · @Fernando Doglio

Trece fases de un fin de semana cada una (las nueve del GDD, la 4.5 de estrellas múltiples y las tres del Anexo 1), y cada fase termina con algo jugable en el móvil y con un bloque nuevo de logros. Este plan desarrolla la sección 14 del GDD (Doc) y la sección 8 del Anexo 1 con tareas marcables, criterios de hecho y peticiones listas para Claude Code.

**Dónde está cada cosa.** Este archivo es el índice: normas comunes (sección 1), mapa de fases con el enlace a cada una (sección 2), contratos de datos y eventos (sección 3) y riesgos (sección 4). Cada fase vive en su propio archivo en `docs/fases/` y las cerradas en `docs/fases/cerradas/`, que ya no hace falta leer. Cada archivo de fase termina con «Estado y siguiente paso»: lo primero que se lee al retomarla.

## 1. Cómo usar este plan

Cada fase es un fin de semana, y la regla de oro es que el domingo por la tarde haya algo nuevo que jugar en el móvil, aunque sea pequeño. Las tareas están marcadas como **M** (mínimo: sin esto la fase no cierra) o **E** (extra: si sobra tiempo, y si no, pasa a la siguiente). Marcad las casillas en el archivo de cada fase según avancéis.

**El ritual de cada fin de semana**

1. Sábado, 15 minutos: el diseñador juega la versión del finde anterior y dicta su lista de deseos. Se eligen tres cosas de esa lista para meterlas en la fase, el resto va a `docs/DESEOS.md`.
2. Sesiones de 45 minutos con Claude Code, una mecánica por sesión, con el móvil al lado conectado por Wi-Fi para probar en el momento. Entre sesiones, descanso de verdad.
3. El diseñador trabaja en paralelo en sus archivos (`data/`, `art/`) con Piskel o un editor de texto, sin esperar al programador.
4. Domingo por la tarde: `git push`, se abre la URL pública en el móvil y se hace una demo a quien haya en casa. Se marcan las tareas hechas y se apunta lo que quedó a medias.

**Definición de hecho.** Una tarea está hecha cuando funciona en el móvil (no solo en el navegador del ordenador), trae sus pruebas unitarias y toda la suite pasa (`npm test` en verde: ninguna iteración se cierra con pruebas en rojo), su contenido vive en un archivo de `data/` si es contenido, ningún archivo del proyecto supera las 1.000 líneas, y está en un commit con un mensaje que lo describa. Una fase está hecha cuando se cumple su hito (la línea «Jugable cuando») y todas sus tareas M están marcadas.

**Cómo pedir cosas a Claude Code.** Cada fase incluye peticiones de ejemplo ya redactadas. Funcionan mejor con cuatro hábitos: empezar la petición señalando la sección del GDD que toca («Lee la sección 3 de docs/GDD.md y...»); pedir primero un plan corto y luego el código cuando la tarea toca más de dos archivos; pedir siempre las pruebas de las reglas en la misma petición; y prohibirle tocar `data/` sin avisar, porque esos archivos son del diseñador. El archivo `CLAUDE.md` de la fase 0 recoge estas normas para no tener que repetirlas.

**Peticiones que ahorran.** Cada sesión cuesta menos si la petición dice exactamente qué leer:

- Empezar o retomar una fase: «Fase 10, siguiente tarea. Lee el estado de docs/fases/fase-10.md y docs/gdd/anexo1-02-lunas.md. No leas otros docs.»
- Una tarea concreta: «Fase 10, tarea “Lunas como cuerpos”. Lee docs/fases/fase-10.md y docs/gdd/anexo1-02-lunas.md.»
- Un bug o un ajuste: «En [archivo o pantalla], [qué pasa y qué debería pasar]. No leas docs.»
- Cerrar la sesión: «Cierra la sesión: actualiza el estado de la fase, pasa la suite con `npm run test:quiet` y haz el commit.»

Si corriges algo a Claude Code, queda anotado en `docs/PATRONES.md` y se tiene en cuenta en todas las sesiones siguientes.

**Lo que hace cada uno.** El programador (padre con Claude Code) construye la simulación, el render y las herramientas. El diseñador (hijo) decide números, nombres, textos, sprites, escenarios y retos, y es el juez de si algo «se siente bien». Cuando el diseñador quiere cambiar una regla, no pide código: cambia el número en `rules.json`, recarga y mira.

## 2. Mapa de fases

&#91;embedded content: mapa de fases · 7 fases, un hito jugable cada una\]

Cada fase depende de la anterior y ninguna se salta: la fase 2 necesita las estrellas de la 1, la 3 el gas enriquecido de la 2, la 4 los planetas de la 3, la 5 la vida de la 4. Las fases 6 y 7 se pueden intercambiar si el diseñador tiene más ganas de compartir que de pulir. (El mapa de fases de arriba es anterior a las fases de Superficie y de Universo grande: Leyes y retos es ahora la 6, Pulido la 7 y Universo grande la 8.)

**Fases del Anexo 1** (docs/ANEXO-1.md: lunas, clima, terraformación y visitantes). Tres fases más, numeradas 9, 10 y 11 para no chocar con las que ya hay: **9 · Clima y catástrofes de superficie**, **10 · Lunas y terraformación** y **11 · Visitantes y avisos**. Van en ese orden porque cada una usa lo que deja la anterior (la terraformación mueve el clima de la 9 y elige lunas de la 10; los visitantes enfrían con el clima y golpean lunas). No dependen de Pulido ni de Universo grande, así que se pueden jugar antes: la 9 y la 10 solo necesitan la fase 5, y la 11 necesita además la ley de la fase 6 (ya hecha la parte de leyes). Recomendación: **cerrar la fase 6, hacer 9 → 10 → 11 y después Pulido (7) y Universo grande (8)**, porque Pulido mide el rendimiento con todo el contenido dentro y los rangos de la fase 6 se ajustan una sola vez con el total de 272 puntos. La única tarea E de la 11 que espera a la 8 es la de visitantes en los trozos dormidos.

**Fases y archivos**

| Fase | Archivo | Estado |
| --- | --- | --- |
| 0 · Preparación | [cerradas/fase-00.md](fases/cerradas/fase-00.md) | Cerrada |
| 1 · Chispa | [cerradas/fase-01.md](fases/cerradas/fase-01.md) | Cerrada |
| 2 · Forja | [cerradas/fase-02.md](fases/cerradas/fase-02.md) | Cerrada |
| 3 · Mundos | [cerradas/fase-03.md](fases/cerradas/fase-03.md) | Cerrada |
| 4 · Vida | [cerradas/fase-04.md](fases/cerradas/fase-04.md) | Cerrada |
| 4.5 · Estrellas múltiples | [cerradas/fase-04b.md](fases/cerradas/fase-04b.md) | Cerrada |
| 5 · Superficie | [cerradas/fase-05.md](fases/cerradas/fase-05.md) | Cerrada |
| 6 · Leyes y retos | [cerradas/fase-06.md](fases/cerradas/fase-06.md) | Cerrada |
| 8 · Universo grande | [fase-08.md](fases/fase-08.md) | Hecha (quedan tareas del diseñador y las E) |
| 9 · Clima y catástrofes de superficie | [cerradas/fase-09.md](fases/cerradas/fase-09.md) | Cerrada |
| 10 · Lunas y terraformación | [fase-10.md](fases/fase-10.md) | Siguiente |
| 11 · Superficie viva | [fase-11.md](fases/fase-11.md) | Pendiente |
| 12 · Visitantes y avisos | [fase-12.md](fases/fase-12.md) | Pendiente |
| 7 · Pulido | [fase-07.md](fases/fase-07.md) | Pendiente |

**Orden (13 nov 2026, decisión del diseñador):** Pulido es la última fase, después de la 11; se
mantiene el número 7 para no renombrar archivos. Lo que la fase 8 tomaba de la 7 (las medidas de
rendimiento) ya existe en src/render/perf (panel `f`, `?bench=`).

**Superficie viva (11 dic 2026, decisión del diseñador):** entra como fase 11 (docs/gdd/anexo2-superficie-viva.md) y los visitantes pasan a ser la 12; donde arriba dice «la 11» de los visitantes, léase la 12.

Al cerrar una fase, su archivo pasa a `docs/fases/cerradas/` y se actualiza esta tabla.


## 3. Contratos de datos y eventos

Estos cuatro archivos y la lista de eventos son la frontera entre lo que programa Claude Code y lo que edita el diseñador. Se crean vacíos o con plantilla en la fase 0 y se rellenan fase a fase; los esquemas no deberían cambiar sin actualizar esta sección.

**`rules.json`**: todos los números del GDD, editables en caliente (el juego los recarga al guardar el archivo en desarrollo).

```json
{
  "version": 1,
  "sim": { "stepYears": 1000, "stepsPerSecond": 60, "speeds": [1, 10, 100, 1000], "maxStepsPerFrame": 50 },
  "map": { "cols": 96, "rows": 64, "cellAU": 20000 },
  "stars": {
    "ignitionMass": 0.08,
    "bands": [
      { "max": 0.08, "type": "brown_dwarf" },
      { "max": 0.5,  "type": "red_dwarf" },
      { "max": 2,    "type": "sunlike" },
      { "max": 8,    "type": "white" },
      { "max": 25,   "type": "blue_giant" },
      { "max": 999,  "type": "hypergiant" }
    ],
    "lifetimeBase": 10000, "lifetimeExponent": -2.5,
    "phases": { "mainSequence": 0.90, "redGiant": 0.09, "nebula": 0.01, "ironFlashSeconds": 2 },
    "chandrasekhar": 1.4, "directCollapse": 40,
    "flare": { "everyMyMin": 50, "everyMyMax": 200, "radiusAU": 0.3 }
  },
  "planets": { "minMetallicity": 0.01, "maxCount": 8, "habitable": [0.95, 1.4], "iceLine": 2.7 },
  "life": { "stableMy": 500, "supernovaDangerCells": 3, "collapseChance": 0.05, "collapseEveryMy": 100, "atomSelfDestruct": 0.10 },
  "laws": { "gravity": 1, "fusion": 1, "starPace": 1, "lifeEase": 1, "initialMetallicity": 0, "dangerousSupernovae": true, "civilizations": true, "decay": true, "chaos": false }
}
```

**`elements.json`**: 118 entradas, una por elemento, con el mismo esquema. El campo `source` es la fábrica de la sección 4 del GDD y es lo que la simulación usa para iluminar la casilla.

```json
{
  "z": 79, "symbol": "Au", "name": "Oro", "family": "transition",
  "source": "kilonova",
  "fact": "Todo el oro extraído en la historia cabría en un cubo de 22 metros de lado.",
  "where": "Choque de dos estrellas de neutrones",
  "uses": "Electrónica y joyas; desbloquea la etapa Electrónica con silicio y cobre",
  "sprite": "art/elements/079.png"
}
```

Valores de `source`: `bigbang`, `cosmic_rays`, `red_giant`, `s_process`, `massive_core`, `supernova`, `supernova_ia`, `kilonova`, `decay`, `lab_atom`, `lab_space`, `lab_interstellar`, `ephemeral`.

**`achievements.json`**: 87 entradas. La condición es declarativa, nunca código: se evalúa sobre el diario de eventos y el estado del mundo, y añadir un logro es añadir una entrada.

```json
{
  "id": "choque_de_titanes", "category": "B", "name": "Choque de titanes",
  "hint": "Dos cadáveres muy densos, muy cerca",
  "lesson": "Así se fabricó casi todo el oro del universo",
  "points": 3, "hidden": false,
  "unlocks": ["scenario:cementerio"],
  "when": { "event": "kilonova" }
}
```

Formas de `when` que basta implementar: `{ "event": "<tipo>", "where": { "mass": { "gte": 8 } } }` (ha ocurrido un evento, con filtros opcionales sobre sus datos), `{ "count": "elements", "gte": 59 }` (recuento sobre el estado: `elements`, `stars_alive`, `planets`, `civs`, `systems_of_biggest_civ`), `{ "state": "year", "gte": 1000 }` (un valor del estado), `{ "all": […] }` y `{ "any": […] }` para combinar, y `{ "within_my": 1, "event": "planet_destroyed", "times": 3 }` para varios eventos en poco tiempo.

**El diario de eventos** es la única salida de la simulación hacia el resto del juego. Cada evento lleva `type`, `year`, posición y datos propios. Tipos por fase: fase 1 `star_born`, `gas_painted`; fase 2 `star_phase`, `star_died`, `nebula`, `supernova`, `supernova_ia`, `kilonova`, `black_hole_merge`, `merge`, `tidal_disruption`, `element_discovered`; fase 3 `disk_formed`, `planet_born`, `planet_type_changed`, `planet_ejected`, `moon_formed`, `planet_destroyed`, `decay_elements`, `cosmic_rays`, `ephemeral_seen`; fase 4 `life_started`, `life_ended`, `civ_stage`, `civ_born`, `civ_died`, `civ_claimed`, `war`, `collapse`, `extinction`, `grb_fired`, `lab_element`; fase 5 `surface_edited`, `city_founded`, `city_lost`, `meteor_impact`, `drought`; fase 6 `law_changed`, `scenario_shared`, `scenario_loaded`, `challenge_done`; fase 9 `climate_changed` (con el grado y la causa), `sea_level_changed`, `city_flooded`, `runaway_greenhouse`, `snowball_started`, `snowball_ended`, `bombardment_started`, `bombardment_ended`, `supervolcano`, `belt_impact`, `flash_melt`, `civ_defended`; fase 10 `moon_born`, `moon_ocean_found`, `moon_life_started`, `eclipse_seen`, `terraform_started`, `terraform_step`, `terraform_done`, `terraform_failed`, `terraform_paused`; fase 11 `visitor_spawned`, `visitor_warning`, `visitor_hit`, `visitor_left`, `visitor_captured_body`, `magnetar_flare`, `civ_evacuated`, `system_moved`, `system_returned`.

**`surface.json`** (fase 5, del diseñador): los biomas de la superficie de un planeta, cada uno con su color, el tile que lo dibuja y sus umbrales de altura y temperatura (`{ "id": "forest", "label": "Bosque", "color": "#2f7a3a", "tile": "art/surface/forest.png", "minHeight": 0.02, "tempK": [250, 310] }`). Los números de la simulación de la superficie (tamaño de la rejilla, ritmos, radios de pincel y de meteorito) van en `rules.json`, sección `surface`.

**`moons.json`, `climate.json` y `threats.json`** (fases 9 a 11, del diseñador; Claude Code crea el esquema con los valores de partida de la sección 7 del Anexo 1 y después no los toca sin avisar): cuántas lunas por tipo de planeta, índices de marea y vida bajo el hielo; ritmos del clima, umbrales con la lista de efectos de cada grado y probabilidades de las catástrofes de superficie; un objeto por visitante (aviso, velocidad, radio, daño por etapa, lo que deja, sílabas del nombre) y la frecuencia por nivel de la ley Visitantes. En `rules.json` se añaden `laws.visitors` (0 a 3, por defecto 1) y el ajuste `pauseOnWarning` (por defecto `true`).

**`scenarios.json`** y el código `FE1-` comparten el mismo contenido: `{ version, name, description, laws, gas (celdas 4 × 4 comprimidas), bodies [{ type, mass, x, y, vx, vy, age, name }], discovered [z…], challenge? { goal: <when>, limits: { maxStars?, noComets?, chaos? }, medalsMy: [oro, plata, bronce] } }`.

## 4. Riesgos y plan B

El riesgo principal de un proyecto así no es técnico, es que una fase se alargue dos fines de semana sin nada nuevo que jugar y el diseñador pierda el interés. Por eso cada fase tiene tareas M y E, y la regla es cortar extras antes que alargar.

| Riesgo | Señal de alarma | Plan B |
| --- | --- | --- |
| La fase no cabe en el fin de semana | El sábado por la noche quedan más de dos tareas M | Pasar todas las E a la fase siguiente; si no basta, dividir la fase en dos y publicar lo que haya |
| El gas o la gravedad van lentos en el móvil | Menos de 40 fotogramas por segundo a ×100 con 30 cuerpos | Reducir `maxStepsPerFrame`, simular el gas cada 2 pasos, bajar a mapa de 64 × 48; la rejilla espacial para colisiones solo si el perfil la pide |
| Los números no «se sienten bien» | El diseñador dice que comprimir aburre o que todo muere demasiado rápido | Es trabajo del diseñador, no del programador: ajustar `rules.json` en caliente, nunca tocar código |
| Se pierden partidas al cambiar el formato de guardado | Una partida guardada no carga tras una actualización | Versión de formato desde la fase 2 y una función de migración por versión, con prueba que carga un guardado antiguo |
| iPhone se comporta distinto | Sin vibración, audio mudo hasta el primer toque, instalación solo desde Safari | Probar en Safari desde la fase 1; el audio arranca con el primer toque en todas las plataformas; la vibración es siempre opcional |
| Un archivo crece sin control | Cualquier archivo pasa de 700 líneas | Dividirlo en esa misma sesión por responsabilidad (un destino de estrella por archivo, un poder por archivo), antes del límite de 1.000 |
| Claude Code toca `data/` o salta pruebas | Un commit cambia `elements.json` sin que el diseñador lo pidiera, o una prueba aparece desactivada | Las normas están en `CLAUDE.md`; revisar el diff antes de cada commit y revertir lo que no se pidió |
| La ciencia simplificada genera dudas | Alguien pregunta «¿y esto es verdad?» | La sección 16 del GDD tiene la lista de simplificaciones; añadir ahí cada nueva que se tome |
| El clima o los visitantes frustran en vez de divertir | Las civilizaciones mueren por el clima antes de que el diseñador pueda reaccionar, o un visitante borra la partida sin que se entienda por qué | Son números de `climate.json` y `threats.json`: subir los años por grado y el aviso, y bajar la ley Visitantes a 0 mientras se prueba otra cosa |
| Las lunas cargan la vista de sistema | Menos fotogramas en la vista de sistema con un gigante de seis lunas | Dibujar las lunas solo al acercar el zoom y limitar las visibles por planeta; decidir con el diseñador cuántas caben |
| El alcance crece con la lista de deseos | La lista de `docs/DESEOS.md` tiene más de 20 entradas | Elegir tres por fase y no más; el resto es material para una versión 2 que se decide al acabar la fase 8 |

**Qué no hacer en la versión 1.** Servidores, cuentas, ranking online y multijugador: los códigos `FE1-` cubren el compartir sin nada de eso. 3D o motor externo: el canvas pixelado es parte del encanto y del rendimiento. Tiendas de aplicaciones: la PWA llega al móvil del diseñador y de sus amigos sin pasar por ellas; Google Play solo si al terminar la fase 7 sigue apeteciendo.

**Después de las fases 8 y 11.** Si el juego sigue vivo, la lista de deseos decide la versión 2. Candidatos naturales que el GDD ya deja preparados: personalidades de civilización, panspermia, galería de escenarios, modo foto y un modo historia con una secuencia de retos encadenados que recorra la tabla periódica en orden.
