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
- [ ] M · Hito 2, plano de los pueblos: rejilla fina por trozos (solo donde hay gente),
  `rules/settlementLayout.ts` puro con semilla, `data/buildings.json` (plantilla para el
  diseñador), un edificio = una entrada; sprites a color de art/edificios/ (humanos: choza, casa
  de piedra, salón, caldera, taller, edificio de vidrio, torre de pisos, torres gemelas, aguja, cilindro y cúpula; estilo WorldBox,
  sin teñir; etapa propuesta de cada uno en art/edificios/LEEME.txt), Kenney teñido solo donde aún no haya; ruinas
  al destruirse. Pruebas:
  misma semilla, mismo plano; cada etapa tiene sus edificios; nada se construye en el agua.
- [ ] M · Hito 3, reloj cercano: el reloj cambia con el zoom (`rules.surface.closeClock`), sus
  velocidades propias, el mundo avanza los años acumulados y se ve qué reloj manda. Pruebas: a zoom
  cercano un segundo son días; al alejarse vuelven las velocidades cósmicas.
- [ ] M · Hito 4, habitantes: agentes con semilla y tope (`people.maxAgents`), máquina de estados
  con necesidades y oficios por etapa, campos de flujo, separación local, salto con gravedad y
  deformación (`rules.surface.hop`). Sprites de art/personajes/ (humanos: tribu y metales; piel y
  pelo con los colores de races.json para cambiarlos por los de cada persona). Pruebas: el campo de flujo llega por los caminos; dos agentes
  no se pisan; la altura del salto sigue la parábola; el tope se respeta; regresión de rendimiento.
- [ ] M · Hito 5, perfil: ficha con retrato, rasgos (`data/traits.json`), necesidades, relaciones
  e historia; acciones como comandos con apply/undo; notables guardados (versión de guardado nueva
  y su migración). Pruebas: un rasgo cambia las puntuaciones; deshacer deja todo igual; una partida
  de la fase 10 carga.
- [ ] M · Hito 6, reacciones: suscriptor del diario y `data/reactions.json` (volcán, meteorito,
  clima, plaga, guerra, noche, eclipse y **fogonazo**: muerte, enfermedad o rasgo nuevo por
  `flareEffect`, refugio según `life.abilities`). Cada reacción se ve y queda en la historia.
  Pruebas: una por reacción.
- [ ] M · Hito 7, animales: `data/fauna.json` por bioma y etapa de la vida, mismos agentes con su
  tabla de estados (pastar, huir, cazar, migrar, domesticados), también a saltos. Pruebas: un
  depredador persigue y la presa huye; cada bioma tiene su fauna.
- [ ] M · Hito 8, linajes: un notable muerto deja descendientes que heredan rasgos; los rasgos de
  los linajes empujan `life.personalities` de su civilización. Pruebas: el empujón tiene su número
  en rules.json y su tope.
- [ ] E · La gravedad del salto sale de la del cuerpo (lunas con saltos altos y lentos).
- [ ] E · Alejarse del todo pasa al globo.
- [ ] E · Logros (propuesta): Vecino (abrir un perfil), Bajo la estrella (alguien sobrevive a un
  fogonazo marcado), Linaje (cinco generaciones de un notable), Pastor (una manada domesticada).

**Tareas del diseñador**

- [ ] Revisar las plantillas de `buildings.json`, `traits.json`, `reactions.json` y `fauna.json`.
- [ ] Números de `hop` (altura, tiempo en el aire, pausa, deformación) jugando en el móvil.
- [ ] Decidir si la gravedad del salto depende del cuerpo.
- [ ] Sprites propios para reemplazar los de Kenney cuando quiera; medallas de los logros.

**Peticiones de ejemplo para Claude Code**

> Fase 11, hito 1. Lee el estado de docs/fases/fase-11.md y el apartado 1 de
> docs/gdd/anexo2-superficie-viva.md. Quita la lupa y haz el zoom continuo con capas por tamaño.

**Hecho cuando** el hito se ve en el móvil sin bajar de 30 fps con el tope de agentes, una partida
de la fase 10 carga igual y las pruebas de la superficie pasan.

## Estado y siguiente paso

12 dic, rama `fase-11` (desde `fase-10`), v0.3.18: hito 1 hecho. Sin lupa: pellizco y rueda con
ancla bajo el dedo (`SurfaceView` es `Zoomable`; game.ts `zoomTarget`), dos dedos mueven en las dos
direcciones, casilla continua de `lod.minCell` a `maxCell` (2 a 64 px). Cuentas puras en
render/surfaceLod.ts con `rules.surface.lod` (sustituye a `zoomCells`): capas edges 4, tiles 8,
towns 16, people 32, fundido desde px / 1,5. Pixi hornea a 2/4/8/16 px (pixi/surface/BakedChunks.ts)
y escala; entre dos tamaños funde el de más detalle encima. pointer.ts: el segundo dedo suelta el
arrastre del primero. Pruebas: tests/surfaceLod.test.ts, tests/surfacePinch.test.ts y las de vista.
Para el diseñador: probar en el móvil (fps con zoom 64, el fundido de los tiles) y los números de
`lod`. `towns` y `people` aún no dibujan nada (hitos 2 y 4). Fase 10 sigue con dos tareas M sin
hacer (pruebas, eclipses). Extras pendientes del hito: alejarse del todo pasa al globo.
Siguiente tarea: hito 2, plano de los pueblos (con los edificios de art/edificios/humanos/).
