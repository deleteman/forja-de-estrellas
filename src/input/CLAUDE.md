# Notas de src/input (poderes y pinceles)

Se carga al trabajar en esta carpeta. Las normas generales están en el CLAUDE.md de la raíz.

- Los poderes (src/input/powers/) se aplican en tiempo real, también en pausa. Cada poder es un
  módulo registrado en registry.ts con su categoría (pestaña); los bloqueados llevan
  `requires: "power:..."`, que da un logro. Sus reglas están en src/sim/godPowers.ts.
- Comprimir sobre el vacío crea una protoestrella que se enciende al soltar; sobre una estrella
  existente la alimenta (evento `star_grew`).
- Pinceles de terreno: efectos en src/sim/surfaceEdit.ts (`SURFACE_TOOLS`, `paintSurface`); botones
  en src/input/surfaceTools.ts y barra en src/render/screens/surfaceToolbar.ts. Tras pintar, el
  agua se fija con `waterForSeaFraction` para que el nivel del mar no se mueva (solo cambia lo
  pintado); un planeta sin tierra ahoga su civilización (`life_ended` causa `flood`). Evento
  `surface_edited` (`tool`, `tiles`); el cambio de tipo lleva causa `surface`.
- Pincel Tribu: fila de personalidades (render/screens/tribeOptions.ts); `placeLife(..., opts)` y
  `createCiv(..., join, { personality })` (la tirada al azar se hace igual).
- Pestaña Editor (`editorOnly` en CATEGORIES, `categoriesFor(editor)`): editorStar.ts (masa elegida
  en el módulo; volver a tocar pasa a la siguiente) y editorRemnants.ts (un poder por entrada de
  EDITOR_BODIES).
- Pulsación larga: `Draggable.onHold(sx, sy, heldSec)` (widgets.ts), que pointer.ts llama cada
  fotograma mientras el dedo sigue quieto. La usa el pincel Volcán: SUPERVOLCANO_HOLD_SECONDS sobre
  una montaña = supervolcán (`godEruption`, evento `supervolcano` con `god`); un anillo se va
  llenando y, si estalla, soltar no pinta además un volcán. Lo que hacen los pinceles de la
  superficie está en src/gameSurfaceActions.ts (fuera de game.ts).
- Cinturones en la vista de sistema: `Power.tapBelt` (solo con un poder que lo define salen zonas
  tocables a lo largo del anillo, `canTapBelt`). Al agujero lo tira (`throwBeltIntoBlackHole`) y
  Atraer toca el cinturón y después un planeta (`gatherBelt`); sin cinturón elegido, el
  `tapPlanet` de Atraer devuelve false y se abre la ficha.
- Calentar y Enfriar: ±`heatStepK` de temperatura y ±1 °C de clima, permanente (`p.heat` cuenta en
  `thresholdClimateC`); el poder llama a `evaluateClimate(..., 0)` para que el umbral llegue al
  instante.
- Regla (pestaña Info, powers/ruler.ts): estado de la medida en el módulo (`rulerMeasure`,
  `markBody`, `measuredBodies` borra si falta un cuerpo); el imán del vacío usa `env.cellPx()` con
  RULER_SNAP_PX. La cifra sale de rules/distance.ts (`map.lightYearsPerCell`; mismo sistema → UA).
