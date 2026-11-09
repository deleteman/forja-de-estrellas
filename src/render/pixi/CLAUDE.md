# Notas de src/render/pixi (detalles solo de Pixi)

Se carga al trabajar en esta carpeta. Las normas generales están en el CLAUDE.md de la raíz.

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
  data/render.json fija los dos por encima de la dirección y el navegador (`quality`:
  auto/normal/light, `palette`: on/off; null = sin fijar). En ligero nunca hay filtro de paleta.
