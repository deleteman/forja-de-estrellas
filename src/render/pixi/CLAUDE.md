# Notas de src/render/pixi (detalles solo de Pixi)

Se carga al trabajar en esta carpeta. Las normas generales están en el CLAUDE.md de la raíz.

- Superficie en Pixi (sesión 4a): hoja de Kenney 1-Bit (CC0) en art/kenney-1bit/ (16 px, 1 de
  separación, 49 × 22); data/tileset.json dice qué tile dibuja cada bioma, ciudad, vida y efecto
  (`names` con [col, fila]; `"todo": true` = suposición a revisar) y el sombreado; se lee y valida en
  pixi/assets/Tileset.ts. Plantillas de bordes en art/terrain/ (edges.png: fila = pareja de
  edges.pairs o espuma, columna = máscara N1 E2 S4 O8; las hace `node scripts/terrainTemplates.mjs`
  sin pisar las que existan). Puras: pixi/surface/Autotile.ts (mask4, mask8) y Shading.ts. El
  horneado más fino es de 16 px (tile de Kenney 1:1); más cerca se escala.
- Superficie en Pixi (sesión 4b): con `?renderer=pixi` el suelo lo dibuja pixi/surface/PixiSurface.ts
  (frame `view: 'surface'` desde `SurfaceView.baseFrame`) y la vista pone `baseElsewhere`: no pinta
  fondo ni mapa de colores, sí todo lo de encima (lo que se mueve, nubes, noche, luces, efectos,
  interfaz). Aspecto por casilla en
  pixi/surface/tileLooks.ts (puro: color de la paleta × sombreado + tintes, objeto con semilla,
  caminos con `roadTile` según vecinos, bordes, espuma, frontera de 1 px, firma); horneado por
  trozos de 32 × 32 (chunks.ts, `dirtyChunks`). Zoom continuo (fase 11): pixi/surface/BakedChunks.ts
  hornea a cada tamaño fijo de `lod.bakeCells` (uno por tamaño, guardados hasta cambiar de
  planeta) y `placeChunks` los escala a la casilla redondeando cada borde una vez (sin rendijas);
  `bakePlan` (surfaceLod.ts) pone el horneado anterior debajo mientras se funden los bordes o los
  tiles. Por debajo de `lod.layers.edges` solo color (minimapa); `&zoom=N` del bench son px. Hojas
  cargadas con <img> (Atlas.ts), no con Assets.load. `?bench=surface` abre un planeta oceánico con
  civilización industrial; `&zoom=N&col=X&row=Y` centra la vista.
- Suelo de cerca a 48 px (fase 11, paso 2 de docs/fases/fase-11-suelo48.md): hojas de art/terreno/
  (`detail` y atlas `*48` de tileset.json). pixi/surface/DetailChunks.ts hornea encima de los 16 px
  solo los trozos que se ven, de `lod.detail.chunk` casillas, con `perFrame` y `maxChunks` (cuentas
  puras en detailPlan.ts; si se ven más trozos de los que caben no se pinta) y se funde de
  `fadeFrom` a `from`. Por casilla: color de tileLooks, dibujo del bioma (`looks.biome`, variante)
  en sombra × `dark` y luz aclarada `light`, y cada pareja de `detail.pairs` que entra
  (detailLooks.ts, tabla PAIR_RULES: varias por casilla, esquinas de dentro en las columnas 16-19):
  orilla, color de la casilla vecina que entra (`otherNeighbor`, nunca un color propio) y dibujo del
  bioma `other` ya recortado por el borde (assets/detailSheets.ts, hecho al cargar), espuma en la
  pareja con `foam` y olas recortadas (`clipWaves`, PixiSurface `coastWaves`) en la que lleva
  `waves`. El río se dibuja como agua (`detail.riverBiome`, luz del nivel de costa) con su pareja
  `river` sin espuma. El agua que se mueve pasa a art/terreno/agua.png con el mismo fundido. Objetos (paso 3): el
  PNG a color de art/terreno/objetos/<nombre de `names`>.png (glob en Atlas.ts, `objectDetail`),
  sin teñir ni girar, centrado y con la base BASE_LIFT sobre el borde (`propSpot`, detailProps.ts,
  igual que objetos-vista.png); lo que no tiene dibujo (caminos, iconos de ciudad) sigue con
  `addProp` de Kenney. Pueblos (paso 4): detailTowns.ts (puro) da los de cada trozo (`chunkTowns`,
  con su firma mezclada en la del trozo) y compone su suelo en una imagen del trozo
  (`bakeTownChunk`, render/surface/townFloor.ts) que va encima del bioma y debajo de objetos y
  frontera; en sus casillas no va objeto ni icono de ciudad, y lo que entra del agua por la costa
  (parejas con `other` de bioma `sea`, y su orilla) se recorta (`cutTown`). Las hojas del pueblo y
  bordes/orilla se guardan en memoria en el Atlas (`townSheets`, `edgePixels`), que las carga con
  render/surface/detailPixels.ts (el mismo cargador que el Canvas). Recorte por la costa:
  `cutTownCoast`; firmas y pueblos por trozo: `ChunkSigs` (los dos en detailTowns.ts, compartidos
  con canvas/CanvasDetail.ts). `PixiPainter.tile` (el barco) usa el mismo dibujo desde `lod.detail.fadeFrom`
  (`objectOnScreen`, `objectRect`). Frontera: `addBorder` de BakedChunks.ts. Ojo: el
  disco no distingue mayúsculas (DetailChunks.ts y detailChunks.ts serían el mismo archivo).
- Región en Pixi, sesión 5 (el Canvas no cambia): brillo (bloom) en PixiPainter, una copia
  desenfocada y sumada de lo que va en la capa `glow` y de cada estrella (`bloomStrength`: las
  azules más); RegionShaders (pixi/region/) pone la lente de los agujeros negros (filtro propio,
  lensShader.ts; radio `lensRadiusCells` de rules/blackHoles.ts = `lensScale` × el disco),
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
  data/render.json fija los dos por encima de la dirección y el navegador (`quality`:
  auto/normal/light, `palette`: on/off; null = sin fijar). En ligero nunca hay filtro de paleta.
