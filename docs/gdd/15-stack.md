# 15. Stack técnico y arquitectura

Juego web en TypeScript con Canvas 2D, publicado como aplicación web instalable (PWA) en GitHub Pages: sin tiendas, sin certificados, sin coste, y cada cambio llega al móvil con recargar. Para instalarlo como app, Capacitor envuelve el mismo código sin reescribir nada: `npm run apk` ya deja una APK de prueba en `apk/`, que va siempre en horizontal.

| Pieza | Elección | Por qué |
| --- | --- | --- |
| Lenguaje y herramientas | TypeScript con Vite | Recarga instantánea, tipos que evitan errores tontos en las reglas, y es lo que Claude Code maneja mejor |
| Render | Canvas 2D a baja resolución (256 de alto y de 384 a 640 de ancho, según la pantalla) escalado con `image-rendering: pixelated`; fuente pixel propia de 3 × 5 con caché | Pixel art nítido y barato; PixiJS solo si el rendimiento lo pide en la fase 7 |
| Simulación | Paso de tiempo fijo (60 pasos de 1.000 años por segundo a ×1), independiente del dibujado; azar con semilla | Resultados iguales en cualquier móvil y pruebas reproducibles |
| Gas | Rejilla de 96 × 64 celdas, cada una con densidad y un vector de 8 grupos de elementos | Barato de simular y suficiente para colorear la metalicidad |
| Cuerpos | Lista de hasta 150 entidades (estrellas, restos, planetas, cometas) con masa, posición, velocidad, edad y estado | Gravedad entre todas las parejas cabe de sobra en ese tamaño |
| Planetas | Órbitas circulares a velocidad fija alrededor de su estrella, no gravedad real | Estables, baratas y nunca se desmontan solas |
| Estrellas múltiples | Sistemas sobre raíles: las estrellas giran alrededor del centro de masas y el sistema se mueve como un cuerpo | Estables y sin gravedad entre ellas |
| Superficie | Se genera con la semilla del mundo y el id del planeta; solo se guardan las casillas que pinta el jugador, y la vida en casillas sale del tiempo transcurrido | Cien planetas no cuestan nada y la partida no crece |
| Datos de diseño | Los archivos de `data/` (lista abajo) | El diseñador los edita sin tocar código |
| Guardado | `localStorage` con guardado automático cada 30 segundos; formato con versión (hoy la 13) y una migración por cada cambio, para que las partidas viejas sigan abriendo. Partidas con nombre (14 nov 2026, en vez de tres ranuras): tantas como se quiera, con nombre, fecha y año del universo; se guardan, cargan, renombran y borran, y el guardado automático sigue siendo «Continuar». Si `localStorage` se queda corto (unos 5 MB), se pasan a IndexedDB, que no necesita dependencias | Sin servidor |
| Pruebas | Vitest sobre las reglas puras y la simulación (más de 1.000 pruebas); toda regla numérica tiene la suya y nada se da por hecho sin la suite en verde | Son las que se rompen al ajustar números |
| Publicación | GitHub Pages con despliegue automático al hacer push; manifest y service worker para instalar en la pantalla de inicio | Gratis y un solo comando |

**Estructura del proyecto**

```
forja-de-estrellas/
  CLAUDE.md              reglas resumidas para Claude Code y notas del proyecto
  docs/GDD.md            este documento
  docs/PLAN.md           el plan por fases, con las tareas marcadas
  data/                  lo que edita el diseñador
    rules.json           todos los números de las reglas
    elements.json        118 fichas
    families.json        familias de la tabla periódica y sus colores
    sources.json         pistas y textos de «forjado por primera vez»
    stars.json           tipos y fases de estrella, con sus colores
    planets.json         tipos de planeta
    achievements.json    102 logros con condición, pista, puntos y recompensa
    journal.json         plantillas del diario
    names.json           sílabas de nombres y paleta de banderas
    races.json           razas, su clima y sus rasgos de retrato
    surface.json         biomas, sus colores y lo que tiene cada etapa en la superficie
    scenarios.json       escenarios y retos incluidos (fase 6)
  art/                   sprites y medallas en PNG
  android/               el proyecto de Capacitor para la APK
  src/
    sim/                 gas, gravedad, estrellas, planetas, vida, civilizaciones (sin dibujar nada)
    rules/               funciones puras: destino por masa, vida, zonas, nucleosíntesis, superficie
    achievements/        evaluación de condiciones sobre los eventos del diario
    journal/             el diario del dios y el índice de nombrados
    render/              canvas, pantallas, superficie, interfaz
    input/               gestos táctiles, poderes y pinceles
    save/                guardado con versión y migraciones
    share/               códigos FE1-, compresión (fase 6)
  tests/
```

**Dos decisiones que simplifican todo.** La simulación no sabe nada del dibujado: `sim/` produce un estado y una lista de eventos («supernova en (12, 40) de 14 soles»), y `render/` y `achievements/` solo leen eso. Y los logros no se comprueban con código especial para cada uno, sino como condiciones sobre el diario de eventos y el estado («existe evento kilonova», «número de elementos ≥ 59»), de modo que añadir un logro nuevo es añadir una línea en `achievements.json`. Lo mismo vale para el resto del contenido: cada destino de estrella, tipo de planeta, poder, pincel, catástrofe o cosa que se ve en la superficie es un módulo propio registrado en una tabla, así que añadir uno nunca obliga a tocar los que ya hay.

**Rendimiento objetivo.** 60 fotogramas por segundo con 100 cuerpos y 20 civilizaciones en un móvil de gama media de hace cuatro años. A ×1.000 la simulación puede correr varios pasos por fotograma; si no llega, baja la velocidad efectiva y lo muestra, antes que dar tirones.
