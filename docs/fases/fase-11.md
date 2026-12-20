# Fase 11 · Superficie viva

**Objetivo:** que la superficie se juegue como un sim de pueblos: zoom continuo hasta ver cada
persona y cada animal, planos de los pueblos, perfiles que se tocan y se cambian, gente que se mueve
a saltos por los caminos y reacciona a lo que pasa en su planeta o su luna (docs/gdd/anexo2-superficie-viva.md).
Unos tres fines de semana; los hitos 1 a 4 son lo mínimo para que se juegue.

**Jugable cuando:** se acerca el zoom con los dedos desde el planeta entero hasta un pueblo de
metales, el reloj pasa a días, la gente va a saltos de casa al campo por los caminos, se toca a una
persona, se le pone el rasgo «valiente» y, cuando un fogonazo de su estrella llega, ella sigue
fuera mientras los demás se refugian, y su historia lo cuenta.

**Cómo encaja con lo que ya hay.** La superficie (192 × 96, tiles en Pixi desde `lod.layers.tiles`) y
sus entidades de src/render/surface/ siguen; las manadas, peces y aves pasan a ser individuos al
acercarse. El zoom usa `zoomTarget()` de input/pointer.ts como la vista de sistema. Las ciudades de
`surfaceDecor` dan dónde va cada pueblo y su etapa; `population.ts` sigue contando la población. Los
retratos salen de render/portrait/, los nombres de rules/names.ts, las razas de rules/races.ts y la
personalidad de la civilización de `life.personalities`. Los fogonazos ya pasan por
sim/catastrophes.ts con `flareEffect`. Va después de cerrar la fase 10; los visitantes pasan a la 12.

**Tareas de programación**

- [x] M · Hito 1, zoom continuo: quitar la lupa (`surface:zoom`) y los pasos de `zoomCells`;
  pellizco y rueda con ancla bajo el dedo, cámara libre en las dos direcciones, capas por tamaño
  con fundido (`rules.surface.lod`). En los dos renders. Pruebas de los umbrales y del ancla.
- [x] M · Hito 2, plano de los pueblos: rejilla fina por trozos (solo donde hay gente),
  `rules/settlementLayout.ts` puro con semilla, `data/buildings.json` (plantilla para el
  diseñador), un edificio = una entrada; sprites a color, estilo WorldBox y sin teñir, de
  art/edificios/: humanos (11, una o dos por etapa), reptilianos (7, falta Espacial) e insectoides
  (8), cada uno en pequeño y en detalle (-detalle/) para el zoom cercano; altos blancos (8,
  `tall_*`) y grises (8, `grey_*`); ninguna raza usa ya `skins`. Etapa de cada uno en art/edificios/LEEME.txt; salen de
  scripts/sprites/generar.py. Kenney teñido solo donde aún no haya; ruinas al destruirse. Pruebas:
  misma semilla, mismo plano; cada etapa tiene sus edificios; nada se construye en el agua.
- [x] M · Suelo a 48 px (decisión del 13 dic: se sube lo viejo, no se baja lo nuevo): todo el
  terreno y los pueblos en hojas pregeneradas estilo WorldBox (scripts/sprites/terreno.py): detalle
  de los 26 biomas sobre su color de paleta, bordes y agua a 48 px, objetos a color en vez de Kenney,
  suelos, calles y caminos de pueblo y sombras. Horneado de 48 px solo de lo que se ve. Se borra
  townGround.ts. Pruebas: hojas completas, colores de paleta, sin ruido por píxel, tope de memoria.
  Plan completo en docs/fases/fase-11-suelo48.md.
- [x] M · Hito 3, reloj cercano: el reloj cambia con el zoom (`rules.surface.closeClock`), sus
  velocidades propias, el mundo avanza los años acumulados y se ve qué reloj manda. Pruebas: a zoom
  cercano un segundo son días; al alejarse vuelven las velocidades cósmicas.
- [x] M · Hito 4, habitantes: agentes con semilla y tope (`people.maxAgents`), máquina de estados
  con necesidades y oficios por etapa, campos de flujo, separación local, salto con gravedad y
  deformación (`rules.surface.hop`). Sprites de art/personajes/ (humanos: tribu, metales, industrial, electrónica, átomo y espacial, en pequeño para 32 px por casilla y en
  detalle, humanos-detalle/, para el zoom cercano; piel y
  pelo con los colores de races.json para cambiarlos por los de cada persona). Pruebas: el campo de flujo llega por los caminos; dos agentes
  no se pisan; la altura del salto sigue la parábola; el tope se respeta; regresión de rendimiento.
- [x] M · Hito 5, perfil: ficha con retrato, rasgos (`data/traits.json`), necesidades, relaciones
  e historia; acciones como comandos con apply/undo; notables guardados (versión de guardado nueva
  y su migración). Pruebas: un rasgo cambia las puntuaciones; deshacer deja todo igual; una partida
  de la fase 10 carga.
- [x] M · Hito 6, reacciones: suscriptor del diario y `data/reactions.json` (volcán, meteorito,
  clima, plaga, guerra, noche, eclipse y **fogonazo**: muerte, enfermedad o rasgo nuevo por
  `flareEffect`, refugio según `life.abilities`). Cada reacción se ve y queda en la historia.
  Pruebas: una por reacción.
- [x] M · Hito 7, animales: `data/fauna.json` por bioma y etapa de la vida, mismos agentes con su
  tabla de estados (pastar, huir, cazar, migrar, domesticados), también a saltos. Pruebas: un
  depredador persigue y la presa huye; cada bioma tiene su fauna.
- [x] M · Hito 8, linajes: un notable muerto deja descendientes que heredan rasgos; los rasgos de
  los linajes empujan `life.personalities` de su civilización. Pruebas: el empujón tiene su número
  en rules.json y su tope. Propuesta anotada (15 dic): la esperanza de vida de la raza como sesgo
  más de `civBias` (longevas: laboratorio más rápido, expansión más lenta); no la mueve directo
  porque una etapa son cientos de miles de generaciones.
- [x] ~~E · La gravedad del salto sale de la del cuerpo~~ Descartado (20 dic, diseñador): no saltan,
  se desplazan; se queda como está.
- [x] E · Alejarse del todo pasa al globo (y acercarse vuelve al plano); sin botón Globo.
- [x] E · Logros: Dios cotilla (abrir un perfil; «Vecino» chocaba con Vecinos), Bajo la estrella
  (alguien sobrevive a un fogonazo marcado), Linaje (cinco generaciones de un notable), Pastor
  (tocar un animal domesticado).
- [x] E · La esperanza de vida de la raza como sesgo más de `civBias` (`life.longevity`; 20 dic).

**Tareas del diseñador**

- [ ] Revisar las plantillas de `buildings.json`, `traits.json`, `reactions.json` y `fauna.json`.
- [ ] Números de `hop` (altura, tiempo en el aire, pausa, deformación) jugando en el móvil.
- [x] Decidir si la gravedad del salto depende del cuerpo: no (20 dic).
- [ ] Sprites propios para reemplazar los de Kenney cuando quiera; medallas de los logros.
- [ ] Dibujo de los caminos entre pueblos (16 máscaras) y de los iconos de ciudad de lejos: son lo
  único del suelo que sigue con Kenney. Y si los suelos y calles de pueblo pasan a roles de
  palette.json.

**Peticiones de ejemplo para Claude Code**

> Fase 11, hito 1. Lee el estado de docs/fases/fase-11.md y el apartado 1 de
> docs/gdd/anexo2-superficie-viva.md. Quita la lupa y haz el zoom continuo con capas por tamaño.

**Hecho cuando** el hito se ve en el móvil sin bajar de 30 fps con el tope de agentes, una partida
de la fase 10 carga igual y las pruebas de la superficie pasan.

## Estado y siguiente paso

20 dic, rama `fase-11`, v0.3.31. Hitos 1-8 hechos (v0.3.30: linajes, `?bench=lineage`, barco y
peces en mar abierto con ondas). v0.3.31: game.ts partido (pantallas modales en gameModals.ts, 876
líneas); alejarse del todo pasa al globo (`lod.globeBelow`, `SurfaceView.zoomAt` con `pulled`) y
se quita el botón Globo; esperanza de vida de la raza en `civBias` (`life.longevity`, fila «Vida»
de la pestaña Vida, `longevityNote`); logros Dios cotilla (`person_opened`), Bajo la estrella
(`flare_marked`), Linaje (`lineage_lasted`, `lineage.lastedAt`, con su línea en el diario) y Pastor
(`tame_seen`), los de la vista por `SurfaceActions.extra`. Pruebas: tests/personTap, lineage,
races, surfaceGlobe, reactions. Gravedad del salto: descartada.
Abierto (diseñador): lecciones de los cuatro logros, números de `lineage`, `boat`, `wake`,
`longevity` y `globeBelow`; plantillas y sprites. Puntitos de peces de lejos sin mirar la orilla.
Siguiente tarea: cerrar la fase (30 fps en el móvil con el tope de agentes y cargar una partida
de la fase 10) o lo que pida el diseñador.
