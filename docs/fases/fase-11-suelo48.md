# Fase 11 · Plan: suelo a 48 px (todo el terreno y los pueblos)

Plan del 13 dic, para seguirlo en otra sesión. Tarea en docs/fases/fase-11.md («Suelo a 48 px»).

## Por qué

El suelo de los pueblos (hito 2) se hizo horneando una imagen por ciudad a 48 texeles por casilla
(render/surface/townGround.ts), con colores propios. No pega con el resto del mapa, que son tiles de
16 px (Kenney 1-bit y art/terrain/edges.png) teñidos con data/palette.json, con bordes de dentado a
cuadros y sombreado por relieve. Propuse bajar los pueblos a 16 px y el diseñador lo corrigió: **se
sube lo viejo al estilo nuevo, nunca se baja lo nuevo** (docs/PATRONES.md, entrada de Kenney
reforzada). Además, todo se **pregenera** en hojas, no se pinta por código en el juego.

## Objetivo

Todo el terreno a **48 px por casilla** (la densidad de los edificios pequeños de art/edificios/),
en hojas pregeneradas estilo WorldBox: color en zonas de 2-3 tonos, texturas con forma y nunca ruido
por píxel, contorno oscuro (#2a1c1e) en los objetos, luz arriba a la izquierda.

## 1. Las hojas: `scripts/sprites/terreno.py`

Mismo método que scripts/sprites/generar.py (leer su LEEME y art/edificios/LEEME.txt antes).

- **Detalle de los 26 biomas** de data/surface.json: 2-3 variantes de 48 × 48 por bioma (matas en el
  pasto, copas en el bosque, ondas en la arena, grietas en la roca, vetas en la lava, cráteres en el
  regolito...). Cada variante son **dos máscaras en blanco, sombra y luz**, que el juego tiñe con el
  color del bioma oscurecido y aclarado. Así siguen funcionando la paleta, el sombreado del relieve y
  los tintes de la vida (territorio, microbios, radiación, quemado) sin rehacer tileLooks.ts.
- **Bordes a 48 px**: agua, hielo, arena y espuma con orillas curvas en vez del dentado a cuadros, y
  la pareja nueva pueblo/hierba; las 16 máscaras de siempre (formato de art/terrain/edges.png).
- **Agua**: 3 fotogramas de olas.
- **Objetos a color** en vez de los 44 tiles de Kenney que se usan (árboles, pinos, arbustos,
  cactus, rocas, montaña, montaña nevada, cristal, árbol seco, trigo, muelle, barco, ruinas, cráter...)
  y los 9 objetos de pueblo (hoy píxeles en data/buildings.json `props`), en PNG. Los iconos de
  ciudad de lejos se quedan hasta que tengan dibujo.
- **Pueblos**: suelos (tierra, empedrado, adoquín, baldosa oscura y clara) con variantes; calles con
  las 16 máscaras, bordillo y raya; piezas de 6 px (una subcelda) para los bordes camino/suelo y
  suelo/hierba; plaza y fogata; sombras por ancho de pie.
- Una **hoja `-vista.png`** de cada cosa para revisarla.

Lista de biomas: lava, basalt, graphite, diamond, metal, moon_ice, ice_crack, regolith,
moon_crater, crater_rim, sulfur, open_water, pit, volcano, crater, sea_ice, deep_sea, sea, snow,
mountain, desert, dry, beach, forest, grass, rock.

## 2. Datos

- data/tileset.json apunta a las hojas nuevas (atlas nuevo); Kenney solo de reserva para lo que aún
  no tenga dibujo.
- Colores nuevos (suelos y calles de pueblo, sombra) como roles de data/palette.json.
- **Pedir permiso al diseñador antes de tocar palette.json y tileset.json** (son suyos).

## 3. Horneado

- Nivel nuevo de 48 px en Pixi (src/render/pixi/surface/BakedChunks.ts, `rules.surface.lod.bakeCells`)
  **solo de los trozos que se ven**, en trozos pequeños (8 × 8 casillas), con tope de memoria y 1-2
  trozos por fotograma. El mapa entero a 48 px serían ~170 MB de GPU: inviable en el móvil.
- De lejos, los niveles de 2-16 px salen reduciendo las mismas hojas (pixi/assets/reduceTiles.ts):
  un solo dibujo a varios tamaños.
- Los pueblos entran en ese mismo horneado (suelo, caminos, calles, plaza por casilla y subcelda).
  Se borra el horneado por ciudad: render/surface/townGround.ts, `groundOf`/GROUNDS_PER_FRAME de
  render/surface/buildings.ts y `registerImage`/MADE de render/spriteUrls.ts, con sus pruebas
  (tests/townGround.test.ts se rehace sobre las hojas). El plano puro (rules/settlementGround.ts)
  se queda: dice dónde hay suelo, camino, calle y objetos.
- Canvas: las mismas hojas compuestas en lienzos por trozo.

## 4. Pruebas

- Hojas completas: cada bioma, cada máscara de borde, cada objeto de tileset.json y buildings.json.
- Solo colores de la paleta.
- Sin ruido por píxel: la prueba de texeles sueltos de tests/townGround.test.ts pasa a las hojas.
- Tope de memoria de los trozos de 48 px.
- FPS con `?bench=surface` y `?bench=towns&zoom=48&renderer=pixi`, y capturas de comparación.

## Orden y puntos de control

1. (Hecho, con visto bueno.) **Script y hojas `-vista`** → enseñarlas al diseñador y **no enchufar nada sin su visto bueno**
   (dirección de arte; ver en PATRONES las correcciones de arte del 12 dic: forma antes que color,
   preguntar si un dibujo tiene dos lecturas).
2. Horneado a 48 px con biomas, bordes y agua. **Hecho el 13 dic** (ver «Estado» de fase-11.md):
   `lod.detail` aparte de `bakeCells` (con 48 en bakeCells se horneaba el mapa entero).
3. Objetos a color en vez de Kenney. **Hecho el 13 dic**: horneado a 48 px y barco en pantalla
   (detailProps.ts); caminos e iconos de ciudad siguen con Kenney (pueblo, paso 4).
4. Pueblos dentro del horneado; borrar townGround.ts. **Hecho el 13 dic**: townFloor.ts compone
   las hojas del pueblo por trozo (detailTowns.ts); de lejos y en Canvas, suelo liso por subcelda.
5. Canvas, limpieza, notas de los CLAUDE.md de cada carpeta, versión y changelog. **Hecho el 13 dic**:
   canvas/CanvasDetail.ts + detailCompose.ts (trozo compuesto en píxeles, mismo orden que Pixi);
   cargador común render/surface/detailPixels.ts; `ChunkSigs` y `cutTownCoast` compartidos.

6. Niveles de 2-16 px con las hojas reducidas (decisión del 13 dic, en vez de Kenney). **Hecho el
   13 dic**: assets/reduceDetail.ts y surface/groundSprites.ts (ver pixi/CLAUDE.md).

## Riesgo y plan B

Rendimiento en el móvil: medir el paso 2 con el panel de FPS (tecla `f` o `?perf=1`). Si no llega a
30 fps, hornear a 48 px solo desde casillas de 32 px y usar el de 16 px por debajo. Medido el 13 dic
por el diseñador: 30 fps o más, sin plan B.

## Para probar

`npm run dev -- --host` y `?bench=towns&zoom=48` (`&race=`, `&stage=`). Ojo: `?renderer=canvas` se
recuerda; para volver a Pixi, `&renderer=pixi`. Capturas sin ventana: Chrome con
`--remote-debugging-port` y `window.game.surface` (`cell`, `scroll`, `panY`); para centrar en una
ciudad, `lastScene` de /src/render/surfaceScene.ts.
