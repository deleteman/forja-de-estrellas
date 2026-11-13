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
