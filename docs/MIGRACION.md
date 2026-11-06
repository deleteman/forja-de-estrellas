# Petición para Claude Code · Nuevo render con PixiJS, tiles tintados y shaders

> Cómo usarlo: guarda este archivo como `docs/RENDER.md` en el repositorio, crea una rama `render-pixi` y abre Claude Code con este mensaje: **«Lee CLAUDE.md, docs/GDD.md (secciones 6, 7, 13 y 15) y docs/MIGRACION.md entero. Empieza por la sesión 0 de MIGRACION.md: dame el plan y las preguntas antes de tocar código.»** Después, una sesión por bloque, en orden. No le pidas todo de golpe.

---

## Contexto

Forja de Estrellas es un juego web (TypeScript + Vite) para móvil en horizontal. Hoy el render es Canvas 2D puro a baja resolución (256 píxeles de alto, de 384 a 640 de ancho según pantalla) escalado con `image-rendering: pixelated`, con una fuente pixel propia de 3 × 5. Tiene tres vistas: **región** (gas, estrellas, restos, nebulosas, efectos), **sistema** (órbitas, planetas, zona templada) y **superficie** (mapa de 192 × 96 casillas con relieve en cuatro niveles, ríos, biomas, nubes, estaciones, día y noche, vida, ciudades y fronteras; tres zooms; vista plana o como globo que gira). La simulación (`src/sim`, `src/rules`) no sabe nada del dibujado: produce estado y eventos, y `src/render` solo los lee. Hay más de 1.000 pruebas en verde.

El problema: la superficie se dibuja «por código» (un color por casilla) y se ve plana y fea. Queremos el acabado de WorldBox: tiles dibujados, costas con transición, sombreado por relieve, agua animada, luces de noche, y en la vista de región estrellas con brillo real, nebulosas suaves y un agujero negro que deforma lo que tiene detrás.

## Objetivo

Sustituir `src/render` por un renderizador **PixiJS 8** (WebGL, con WebGPU si está disponible) que:

1. Mantenga **paridad total** con lo que ya se ve y se hace (ninguna función del juego se pierde, ningún gesto cambia).
2. Dibuje la superficie como **tilemap** con tiles del **1-Bit Pack de Kenney** (CC0) tintados por bioma, etapa y civilización, con **autotiling** en costas y transiciones, **sombreado por altura**, **agua animada**, **día y noche** y **nubes** como capas.
3. Añada en la vista de región **brillo** (bloom) en estrellas y nebulosas, **distorsión gravitatoria** alrededor de los agujeros negros, onda expansiva en supernovas y ondas gravitatorias en fusiones, todo con shaders.
4. Imponga una **paleta limitada** (32 colores) en todo el juego, con un filtro final opcional que ajusta cada píxel al color más cercano de la paleta.
5. Siga siendo **pixel art nítido**: todo se renderiza a la resolución interna y se escala a pantalla sin suavizado.
6. Vaya a **60 fotogramas por segundo** en un móvil de gama media de hace cuatro años, con un «modo ligero» que apaga los efectos caros.

## Reglas que no se negocian (están en CLAUDE.md)

- `src/sim` y `src/rules` **no se tocan**. Si el render necesita un dato que la simulación no expone, se añade un selector de solo lectura y su prueba, nada más.
- Ningún archivo supera las **1.000 líneas**. El render se divide por vista y por capa.
- **Pruebas en cada bloque**, y la suite completa en verde antes de cerrar cada sesión. Nunca se desactiva ni se borra una prueba para que pase.
- Patrones extensibles: `Renderer` como interfaz con dos implementaciones (`CanvasRenderer`, la actual, y `PixiRenderer`, la nueva) elegidas por un **flag** `renderer` en los ajustes; una **estrategia** por tipo de cuerpo para dibujarlo; una **tabla de registro** evento → efecto (añadir un efecto nuevo es añadir un módulo y una línea, no tocar un `switch`); fábrica para sprites y texturas.
- Los archivos de `data/` y `art/` son del diseñador. Aquí se **crean** `data/palette.json`, `data/tileset.json` y las plantillas de `art/terrain/`, con los huecos marcados; no se modifica ningún archivo de datos existente sin pedirlo.
- Antes de añadir una dependencia, decirlo y esperar confirmación. Previstas: `pixi.js` (8.x), `pixi-filters` (para bloom y shockwave) y, solo si es compatible con Pixi 8, `@pixi/tilemap`.
- Trabajo en la rama `render-pixi`. El `CanvasRenderer` se mantiene funcionando detrás del flag hasta que la paridad esté confirmada en el móvil; se borra al final, en una sesión propia.

## Arquitectura objetivo de `src/render`

```
src/render/
  Renderer.ts              interfaz: init(canvas), resize(), render(state, events, dt), destroy()
  canvas/                  el renderizador actual, sin cambios (fallback)
  pixi/
    PixiRenderer.ts        crea la app, el RenderTexture interno y las vistas; elige la vista activa
    pipeline/
      PixelStage.ts        RenderTexture a resolución interna + sprite escalado a pantalla con nearest
      PaletteFilter.ts     shader: ajusta cada píxel al color más cercano de la paleta (opcional)
      Quality.ts           modo ligero: qué efectos se apagan y cuándo (medición de fps al arrancar)
    assets/
      Palette.ts           carga data/palette.json; acceso por nombre semántico, nunca por hex
      Atlas.ts             carga art/kenney-1bit/*.png y art/terrain/*.png; recorta por data/tileset.json
      Fonts.ts             la fuente 3 × 5 actual como BitmapFont
    region/
      RegionView.ts        compone las capas de la vista de región
      GasLayer.ts          niebla por metalicidad (mesh o sprites por celda, con cache)
      BodiesLayer.ts       una estrategia por tipo de cuerpo (estrella, enana blanca, neutrones, agujero…)
      GlowLayer.ts         capa aditiva con halos; es la única que recibe el bloom
      effects/             un módulo por efecto, registrados en EffectRegistry.ts
        EffectRegistry.ts  evento → efecto (supernova, kilonova, nebulosa, fusión, novas, fogonazo…)
        Supernova.ts, Kilonova.ts, Nebula.ts, GravitationalWave.ts, BlackHoleLens.ts, Flare.ts…
    system/
      SystemView.ts, OrbitsLayer.ts, PlanetsLayer.ts, ZoneLayer.ts
    surface/
      SurfaceView.ts       compone capas y zooms; plano o globo
      Tilemap.ts           terreno por chunks de 32 × 32 casillas, cada chunk horneado en un RenderTexture
      Autotile.ts          máscara de vecinos → índice de tile (función pura)
      Shading.ts           factor de luz por altura + sombra de ladera (función pura)
      WaterLayer.ts        tiles de agua animados y espuma en costas
      PropsLayer.ts        árboles, rocas, animales, campos, caminos, barcos (sprites tintados)
      CitiesLayer.ts       ciudades por etapa, humo, naves, ruinas y cráteres
      BordersLayer.ts      fronteras con el color de bandera
      SkyLayer.ts          nubes y estaciones
      DayNightLayer.ts     terminador como multiplicación + luces aditivas de noche
      Globe.ts             shader que proyecta el RenderTexture del plano sobre una esfera
      Minimap.ts           render lejano: color sombreado por casilla, sin tiles
    ui/                    paneles, barra de poderes, fichas, misiones (BitmapText con la fuente 3 × 5)
```

Cada capa recibe el estado y devuelve nada: dibuja. Las funciones puras (`Autotile`, `Shading`, proyección del globo, lectura de paleta, validación de `tileset.json`, control de chunks sucios) viven separadas y tienen pruebas.

## Bloques de trabajo (una sesión cada uno)

### Sesión 0 · Plan y preguntas (sin código)

Lee los documentos indicados y responde por escrito:

1. Inventario de todo lo que dibuja hoy `src/render` (vista por vista, capa por capa, cada gesto y cada pantalla). Esta lista es el contrato de paridad y se guarda en `docs/render-paridad.md` con una casilla por elemento.
2. Propuesta de estructura de archivos (puede afinar la de arriba) y de la interfaz `Renderer`.
3. Dependencias exactas con versión y por qué, y confirmación de si `@pixi/tilemap` funciona con Pixi 8; si no, los chunks horneados en RenderTexture son el plan.
4. Cómo se va a medir el rendimiento antes y después (un overlay con fps, número de draw calls y memoria de texturas, activable con la tecla `f`).
5. Preguntas abiertas que necesites resolver antes de empezar.

No escribas código hasta recibir respuesta.

### Sesión 1 · Cimientos: Pixi, resolución interna, paleta y flag

- Instalar Pixi 8 y `pixi-filters`. Crear `PixiRenderer` detrás del flag `renderer: 'pixi' | 'canvas'` (por defecto `canvas` hasta el final).
- `PixelStage`: todo se dibuja en un `RenderTexture` de la resolución interna actual (256 de alto, ancho según pantalla) y se muestra escalado a pantalla con `scaleMode: 'nearest'` y `roundPixels`. Los filtros se aplican a esa textura, nunca a la pantalla.
- `data/palette.json`: 32 colores con nombre semántico. Usar como base una paleta libre de Lospec (propón dos opciones, por ejemplo Endesga 32 y Resurrect 64 reducida a 32) y organizar los nombres por uso: `ui.*`, `star.*` (granate, rojo, naranja, amarillo, blanco, azul), `gas.*` (de hidrógeno a metálico), `biome.*`, `water.*`, `relief.*`, `night.*`, `flag.*`. Ningún hex fuera de este archivo.
- Prueba «guardiana de paleta»: recorre `src/render/pixi` y falla si encuentra un literal de color (`#rrggbb`, `0x......` o `rgb(`) fuera de `Palette.ts`.
- Portar la fuente 3 × 5 a `BitmapFont`.
- Pruebas: carga y validación de la paleta (32 entradas, nombres únicos, hex válidos), `PixelStage` calcula el tamaño interno correcto para cinco tamaños de pantalla.
- Hecho cuando: con `renderer: 'pixi'` se ve el fondo negro con el contador de años y la versión, en la misma posición que hoy, nítido en el móvil.

### Sesión 2 · Vista de región con paridad

- `GasLayer`: la niebla por metalicidad con los mismos colores (ahora de la paleta) y cache por celda sucia.
- `BodiesLayer` con una estrategia por tipo (`StarSprite`, `BrownDwarfSprite`, `WhiteDwarfSprite`, `NeutronStarSprite`, `BlackHoleSprite`, `ProtostarSprite`), cada una en su archivo, registradas en una tabla.
- `GlowLayer`: halos aditivos de las estrellas (el bloom llega en la sesión 5).
- Sistemas múltiples sobre raíles, planetas errantes, cometas y asteroides en vuelo, modo grilla con sus alcances y leyenda, selección y fichas: todo igual que hoy.
- Efectos existentes portados como módulos en `EffectRegistry`: nebulosa planetaria, supernova (onda + destello + partículas por grupo de elementos), kilonova dorada, fusión de agujeros con sacudida, novas, fogonazo de enana roja, desgarro junto al agujero negro, parpadeo de hierro.
- Pruebas: `EffectRegistry` tiene exactamente un efecto por cada tipo de evento que lo necesita (lista en `docs/render-paridad.md`), cada estrategia de cuerpo está registrada para su tipo, el cache de gas marca sucias solo las celdas que cambian.
- Hecho cuando: `docs/render-paridad.md` tiene marcada toda la sección de región tras comparar en el móvil las dos implementaciones con la misma semilla.

### Sesión 3 · Vista de sistema con paridad

- Órbitas a escala logarítmica, zoom de órbitas, zona templada, línea de hielo, planetas con su sprite por tipo (los ocho) y anillo rojo de peligro, compañeras del sistema múltiple, fichas de sistema y de planeta con sus tres pestañas, gráfica de población, cometas y asteroides llegando, choques de planetas con su destello y desenlace.
- Pruebas: proyección logarítmica (ida y vuelta de distancia a píxel), posición de cada planeta en su órbita para cuatro ángulos.
- Hecho cuando: paridad marcada para la sección de sistema.

### Sesión 4 · Superficie nueva: tiles, autotiling, sombreado, agua, ciudades

Esta es la sesión que cambia el aspecto del juego. Orden dentro de la sesión:

1. **Atlas**. Copiar el 1-Bit Pack de Kenney (versión monocroma con transparencia) a `art/kenney-1bit/` con su licencia CC0 al lado. Crear `data/tileset.json` con este esquema y rellenarlo con la mejor suposición, marcando con `"todo": true` cada hueco del que no estés seguro para que el diseñador lo revise:

   ```json
   {
     "atlas": { "kenney": { "file": "art/kenney-1bit/tilesheet.png", "tile": 16, "margin": 0, "spacing": 1 },
                "terrain": { "file": "art/terrain/edges.png", "tile": 16 } },
     "biomes": { "grass": { "fill": "biome.grass", "props": ["kenney:tree_1", "kenney:tree_2", "kenney:bush"], "propDensity": 0.18 },
                 "forest": { "fill": "biome.forest", "props": ["kenney:tree_1", "kenney:tree_2", "kenney:tree_3"], "propDensity": 0.6 },
                 "desert": { "fill": "biome.desert", "props": ["kenney:cactus", "kenney:rock"], "propDensity": 0.08 },
                 "ice":    { "fill": "biome.ice", "props": ["kenney:rock_small"], "propDensity": 0.03 },
                 "mountain": { "fill": "relief.mountain", "props": ["kenney:mountain", "kenney:mountain_snow"], "propDensity": 1 } },
     "water": { "deep": "water.deep", "coast": "water.coast", "frames": ["kenney:water_1", "kenney:water_2", "kenney:water_3"], "foam": "terrain:foam_*" },
     "edges": { "set": "terrain", "mode": "4bit", "pairs": [["water", "land"], ["ice", "land"], ["desert", "grass"]] },
     "cities": { "tribes": ["kenney:hut"], "metals": ["kenney:house", "kenney:house_2"], "industrial": ["kenney:factory", "kenney:chimney"],
                 "electronics": ["kenney:tower", "kenney:antenna"], "atom": ["kenney:reactor"], "space": ["kenney:rocket", "kenney:dome"],
                 "interstellar": ["kenney:spire"], "ruins": ["kenney:ruin_1", "kenney:ruin_2"], "crater": ["kenney:crater"], "port": ["kenney:dock"], "boat": ["kenney:boat"] },
     "life": { "microbes": null, "animals": ["kenney:deer", "kenney:bird", "kenney:fish", "kenney:whale"], "crops": ["kenney:wheat"], "road": "kenney:road_*" },
     "effects": { "smoke": ["kenney:smoke_1", "kenney:smoke_2"], "volcano": "kenney:volcano", "cloud": ["kenney:cloud_1", "kenney:cloud_2"] }
   }
   ```

   Los nombres `kenney:*` se resuelven a coordenadas del atlas en una tabla dentro del mismo archivo (`"names": { "tree_1": [x, y], ... }`). Prueba: cada nombre referenciado existe en `names`, cada `fill` existe en la paleta, cada atlas existe en disco.

2. **Plantilla de bordes**. Generar `art/terrain/edges.png` con los 16 tiles del autotiling de 4 bits para cada pareja de `edges.pairs`, dibujados de forma provisional (formas simples con dithering de dos colores), más una imagen `edges-guia.png` con cada hueco numerado y rotulado para que el diseñador los repinte en Piskel sin equivocarse de casilla. Lo mismo para la espuma de costa (`foam_*`).

3. **Autotile.ts** (puro): máscara de 4 vecinos (N, E, S, O) → índice 0..15, y variante con 8 vecinos preparada pero sin usar. Prueba: los 16 casos, y que el mapa de ejemplo del GDD (un lago en una isla) produce los bordes correctos.

4. **Shading.ts** (puro): factor de luz por los cuatro niveles de relieve (por ejemplo 0,82 / 0,91 / 1 / 1,08) multiplicado por una sombra de ladera: luz desde el noroeste, comparando la altura con la del vecino NO (más claro si sube hacia la luz, más oscuro si baja). Prueba: llano uniforme devuelve 1; una ladera orientada a la luz devuelve más que una a la sombra.

5. **Tilemap.ts**: el mapa se divide en chunks de 32 × 32 casillas. Cada chunk se hornea en un `RenderTexture` con: relleno de bioma (color de paleta × sombreado), tile de borde si la máscara lo pide, props deterministas (semilla del mundo + id del planeta + casilla, respetando `propDensity`) tintados con el color del bioma. Un chunk solo se rehornea cuando una casilla suya cambia (pintar, catástrofe, cambio de bioma por clima). El mapa da la vuelta: los chunks del borde este tienen como vecinos los del oeste.

6. **WaterLayer**: tiles de agua con tres fotogramas a 2 por segundo, tinte `water.deep` o `water.coast` según nivel, y espuma en las casillas de costa (del autotile). Sigue animándose en pausa, como dice el GDD.

7. **CitiesLayer, PropsLayer, BordersLayer**: ciudades con el tile de su etapa tintadas con el color de bandera de su civilización, campos y caminos alrededor, puertos en costa y barcos que se mueven entre ellos, humo en Industrial, naves en Espacial, ruinas y cráteres tras un desastre; animales y bancos de peces de la vida compleja; fronteras como línea de un píxel del color de bandera, solo donde cambia el dueño.

8. **SkyLayer y DayNightLayer**: nubes como sprites semitransparentes que cruzan el mapa (más cuanta más agua, en franjas por latitud, tenues mientras se pinta), casquetes que crecen y menguan con la estación; terminador como capa de multiplicación con `night.*` y luces de ciudad aditivas que se encienden en la zona de noche.

9. **Minimap** para el zoom lejano: color por casilla × sombreado, sin tiles, igual de rápido que hoy.

10. **Globe.ts**: la superficie plana se renderiza a un `RenderTexture` (ya existe, es la suma de chunks) y un shader de fragmento la proyecta sobre una esfera que gira, con sombreado de terminador. Prueba de la función pura de proyección: el ecuador y los polos caen donde deben, el arrastre de borde a borde da media vuelta.

11. Los **pinceles** (relieve, biomas, volcán, vida, meteorito, plaga, sequía) marcan sucias exactamente las casillas que tocan. Prueba: pintar una casilla rehornea un chunk; pintar en la esquina de cuatro chunks rehornea cuatro y no más.

Hecho cuando: en el móvil, un planeta oceánico con una civilización industrial se ve con costas con orilla y espuma, relieve sombreado, bosques con árboles, ciudades del color de su bandera con humo, barcos entre puertos y luces al caer la noche; y el fps no baja del que había con el render anterior.

### Sesión 5 · Shaders y efectos de la vista de región

- **Bloom** (`pixi-filters`, AdvancedBloom o Bloom) aplicado **solo** a `GlowLayer`, con umbral alto para que brillen estrellas y nebulosas y no la interfaz. Intensidad por tipo: las azules más que las rojas; la enana blanca pequeña y muy blanca.
- **BlackHoleLens**: shader de fragmento propio que deforma radialmente lo que hay detrás de cada agujero negro (desplazamiento hacia el centro que crece al acercarse, cero fuera del radio de influencia; el radio escala con la raíz de la masa, como la gravedad del GDD), más el anillo brillante en `GlowLayer`. Varios agujeros negros a la vez: uniforms en array con un máximo (8) o un pase por agujero visible.
- **Supernova**: onda expansiva con `ShockwaveFilter` centrada en la estrella, un fotograma blanco, partículas por grupo de elementos con los colores de la paleta.
- **GravitationalWave**: dos ondas de `ShockwaveFilter` concéntricas más sacudida de cámara, al fusionarse agujeros negros.
- **Nebula**: partículas suaves aditivas con la paleta de la nebulosa (la extra del logro «Flor cósmica» como segunda paleta en `palette.json`), que se difuminan en el gas.
- **Kilonova**: destello dorado con bloom alto y lluvia de partículas `star.white` → `flag.gold`.
- **Novas y fogonazos**: pulso corto del halo, protuberancia y onda pequeña.
- Pruebas: la tabla de efectos sigue cubriendo todos los eventos; los shaders compilan en un test de humo si el entorno de pruebas tiene WebGL (si no, se documenta y se prueba a mano); el radio de la lente para tres masas.
- Hecho cuando: una supernova, una kilonova y un agujero negro cruzando una nebulosa se ven en el móvil como el GDD los describe, y el modo ligero los apaga sin que se rompa nada.

### Sesión 6 · Paleta final, modo ligero, medición y limpieza

- **PaletteFilter**: shader que, para cada píxel de la textura interna, elige el color más cercano de la paleta (32 uniforms). Activable en ajustes; apagado en modo ligero. Permite que blends y shaders no saquen colores fuera de la paleta.
- **Quality.ts**: al arrancar mide el fps durante dos segundos con una escena de referencia y elige modo normal o ligero (sin bloom, sin lente, sin filtro de paleta, nubes estáticas). El jugador puede forzarlo en ajustes.
- Overlay de rendimiento (tecla `f`): fps, draw calls, chunks rehorneados por segundo, memoria de texturas.
- Comparativa documentada en `docs/render-rendimiento.md`: misma semilla, 100 cuerpos y 20 civilizaciones, antes (canvas) y después (pixi), en el ordenador y en el móvil.
- Si la paridad está completa y el rendimiento es igual o mejor: poner `renderer: 'pixi'` por defecto. El borrado de `src/render/canvas` es una sesión aparte, cuando el diseñador lo confirme tras una semana jugando.
- Créditos: Kenney (CC0) y la paleta elegida, junto al nombre del diseñador.

## Lo que quiero ver al final de cada sesión

1. `npm test` en verde, con las pruebas nuevas listadas.
2. Qué archivos has creado o cambiado y cuántas líneas tiene el mayor (ninguno por encima de 1.000).
3. Qué casillas de `docs/render-paridad.md` quedan marcadas.
4. Qué hay que mirar en el móvil para dar la sesión por buena, en tres frases.
5. Qué dejaste fuera y por qué.