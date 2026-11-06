# Forja de Estrellas — Plan de desarrollo

Oct 31, 2026 · @Fernando Doglio

Nueve fases de un fin de semana cada una, y cada fase termina con algo jugable en el móvil y con un bloque nuevo de logros. Este plan desarrolla la sección 14 del GDD (Doc) con tareas marcables, criterios de hecho y peticiones listas para Claude Code.

## 1. Cómo usar este plan

Cada fase es un fin de semana, y la regla de oro es que el domingo por la tarde haya algo nuevo que jugar en el móvil, aunque sea pequeño. Las tareas están marcadas como **M** (mínimo: sin esto la fase no cierra) o **E** (extra: si sobra tiempo, y si no, pasa a la siguiente). Marcad las casillas aquí mismo según avancéis.

**El ritual de cada fin de semana**

1. Sábado, 15 minutos: el diseñador juega la versión del finde anterior y dicta su lista de deseos. Se eligen tres cosas de esa lista para meterlas en la fase, el resto va a `docs/DESEOS.md`.
2. Sesiones de 45 minutos con Claude Code, una mecánica por sesión, con el móvil al lado conectado por Wi-Fi para probar en el momento. Entre sesiones, descanso de verdad.
3. El diseñador trabaja en paralelo en sus archivos (`data/`, `art/`) con Piskel o un editor de texto, sin esperar al programador.
4. Domingo por la tarde: `git push`, se abre la URL pública en el móvil y se hace una demo a quien haya en casa. Se marcan las tareas hechas y se apunta lo que quedó a medias.

**Definición de hecho.** Una tarea está hecha cuando funciona en el móvil (no solo en el navegador del ordenador), trae sus pruebas unitarias y toda la suite pasa (`npm test` en verde: ninguna iteración se cierra con pruebas en rojo), su contenido vive en un archivo de `data/` si es contenido, ningún archivo del proyecto supera las 1.000 líneas, y está en un commit con un mensaje que lo describa. Una fase está hecha cuando se cumple su hito (la línea «Jugable cuando») y todas sus tareas M están marcadas.

**Cómo pedir cosas a Claude Code.** Cada fase incluye peticiones de ejemplo ya redactadas. Funcionan mejor con cuatro hábitos: empezar la petición señalando la sección del GDD que toca («Lee la sección 3 de docs/GDD.md y...»); pedir primero un plan corto y luego el código cuando la tarea toca más de dos archivos; pedir siempre las pruebas de las reglas en la misma petición; y prohibirle tocar `data/` sin avisar, porque esos archivos son del diseñador. El archivo `CLAUDE.md` de la fase 0 recoge estas normas para no tener que repetirlas.

**Lo que hace cada uno.** El programador (padre con Claude Code) construye la simulación, el render y las herramientas. El diseñador (hijo) decide números, nombres, textos, sprites, escenarios y retos, y es el juez de si algo «se siente bien». Cuando el diseñador quiere cambiar una regla, no pide código: cambia el número en `rules.json`, recarga y mira.

## 2. Mapa de fases

&#91;embedded content: mapa de fases · 7 fases, un hito jugable cada una\]

Cada fase depende de la anterior y ninguna se salta: la fase 2 necesita las estrellas de la 1, la 3 el gas enriquecido de la 2, la 4 los planetas de la 3, la 5 la vida de la 4. Las fases 6 y 7 se pueden intercambiar si el diseñador tiene más ganas de compartir que de pulir. (El mapa de fases de arriba es anterior a las fases de Superficie y de Universo grande: Leyes y retos es ahora la 6, Pulido la 7 y Universo grande la 8.)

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

**El diario de eventos** es la única salida de la simulación hacia el resto del juego. Cada evento lleva `type`, `year`, posición y datos propios. Tipos por fase: fase 1 `star_born`, `gas_painted`; fase 2 `star_phase`, `star_died`, `nebula`, `supernova`, `supernova_ia`, `kilonova`, `black_hole_merge`, `merge`, `tidal_disruption`, `element_discovered`; fase 3 `disk_formed`, `planet_born`, `planet_type_changed`, `planet_ejected`, `moon_formed`, `planet_destroyed`, `decay_elements`, `cosmic_rays`, `ephemeral_seen`; fase 4 `life_started`, `life_ended`, `civ_stage`, `civ_born`, `civ_died`, `civ_claimed`, `war`, `collapse`, `extinction`, `grb_fired`, `lab_element`; fase 5 `surface_edited`, `city_founded`, `city_lost`, `meteor_impact`, `drought`; fase 6 `law_changed`, `scenario_shared`, `scenario_loaded`, `challenge_done`.

**`surface.json`** (fase 5, del diseñador): los biomas de la superficie de un planeta, cada uno con su color, el tile que lo dibuja y sus umbrales de altura y temperatura (`{ "id": "forest", "label": "Bosque", "color": "#2f7a3a", "tile": "art/surface/forest.png", "minHeight": 0.02, "tempK": [250, 310] }`). Los números de la simulación de la superficie (tamaño de la rejilla, ritmos, radios de pincel y de meteorito) van en `rules.json`, sección `surface`.

**`scenarios.json`** y el código `FE1-` comparten el mismo contenido: `{ version, name, description, laws, gas (celdas 4 × 4 comprimidas), bodies [{ type, mass, x, y, vx, vy, age, name }], discovered [z…], challenge? { goal: <when>, limits: { maxStars?, noComets?, chaos? }, medalsMy: [oro, plata, bronce] } }`.

## 4. Fase 0 · Preparación

**Objetivo:** que el domingo el juego (una pantalla negra con un contador) se abra en el móvil por la Wi-Fi de casa y por su URL pública, instalado en la pantalla de inicio con su icono. Todo lo que se monta aquí se usa cada fin de semana, así que merece la pena hacerlo bien. Unas 4 horas de programación.

**Jugable cuando:** el diseñador toca el icono en su móvil y se abre a pantalla completa una pantalla negra con el nombre del juego, la versión y los fotogramas por segundo.

**Tareas de programación**

- [ ] M · Crear el repositorio `forja-de-estrellas` en GitHub (público, para que GitHub Pages sea gratis) y clonarlo.
- [x] M · Proyecto con `npm create vite@latest -- --template vanilla-ts`, más Vitest para pruebas y la estructura de carpetas de la sección 15 del GDD (`src/sim`, `src/rules`, `src/render`, `src/input`, `src/achievements`, `src/share`, `data/`, `art/`, `tests/`, `docs/`).
- [x] M · Exportar el GDD en Markdown a `docs/GDD.md` y este plan a `docs/PLAN.md`.
- [x] M · Escribir `CLAUDE.md` (plantilla más abajo).
- [x] M · Canvas de 384 × 256 escalado a toda la pantalla con `image-rendering: pixelated`, fondo negro, contador de FPS y número de versión en una esquina. Bloqueo de orientación horizontal cuando el navegador lo permita.
- [x] M · Bucle `requestAnimationFrame` con paso de simulación fijo y acumulador, aunque la simulación todavía no haga nada.
- [x] M · PWA con `vite-plugin-pwa`: manifest (nombre, iconos 192 y 512, `display: standalone`, `orientation: landscape`, fondo negro) y service worker que cachea el juego para abrirlo sin conexión.
- [ ] M · Despliegue automático a GitHub Pages con GitHub Actions en cada push a `main`, con la opción `base` de Vite apuntando al nombre del repositorio.
- [x] M · `npm run dev -- --host` documentado en el README, con código QR en la terminal (`vite-plugin-qrcode`) para que el móvil entre escaneando.
- [x] M · Crear `data/rules.json` con los valores de la sección 3 de este plan, y `data/elements.json` con las 118 entradas en plantilla (número, símbolo, nombre y familia rellenos; el resto vacío).
- [x] E · Prettier y ESLint con la configuración por defecto.
- [x] E · Script `npm run check` que pasa tipos, pruebas y lint de una vez.

**Tareas del diseñador**

- [ ] Elegir el nombre definitivo del juego (Forja de Estrellas es el nombre de trabajo).
- [ ] Dibujar el icono en Piskel a 32 × 32 (se escala a 192 y 512) y elegir la paleta de 16 colores del juego.
- [ ] Instalar el juego en su móvil desde la URL pública y comprobar que se abre sin barras del navegador.

**Plantilla de `CLAUDE.md`**

```markdown
# Forja de Estrellas
Juego web (TypeScript + Vite + Canvas 2D) para móvil. El diseño completo está en docs/GDD.md
y el plan por fases en docs/PLAN.md. Lee la sección del GDD que toque antes de implementar.

## Arquitectura y extensibilidad
- La simulación (src/sim, src/rules) no dibuja nada ni toca el DOM: produce estado y eventos.
- Usa patrones que permitan añadir contenido sin tocar lo existente: estrategia para los destinos
  de estrella y los tipos de planeta (un módulo por caso, registrados en una tabla), máquina de
  estados explícita para estrellas y civilizaciones, observador para el diario de eventos (quien
  necesita reaccionar se suscribe; la simulación no conoce a logros, render ni sonido),
  comando para los poderes (cada poder es un objeto con apply/undo) y fábrica para crear cuerpos.
- Añadir un elemento, un logro, un poder o un tipo de planeta nunca debe exigir modificar un
  switch central: se añade un archivo o una entrada en data/ y se registra.
- Ningún archivo supera las 1.000 líneas. Si uno se acerca, divídelo antes de seguir.
- Toda regla numérica lee sus números de data/rules.json, nunca constantes en el código.

## Pruebas (obligatorias)
- Cada iteración incluye pruebas unitarias (Vitest) de lo que añade o cambia. Sin pruebas no hay
  iteración terminada.
- Una iteración solo se da por cerrada con toda la suite en verde: ejecuta `npm test` al final y,
  si algo falla, arréglalo antes de dar la tarea por hecha. Nunca desactives ni borres una prueba
  para que pase.
- Toda regla numérica tiene prueba en tests/. Las pruebas se escriben con la regla, no después.

## Datos y permisos
- Los archivos de data/ y art/ son del diseñador: no los modifiques sin que te lo pidan.
- Los logros se definen en data/achievements.json con condiciones declarativas, nunca con código especial.
- Pide confirmación antes de añadir dependencias.

## Comandos
npm run dev -- --host   (servidor para el móvil)   npm test   npm run check   npm run build
```

**Peticiones de ejemplo para Claude Code**

> Lee docs/GDD.md sección 15 y docs/PLAN.md fase 0. Crea el proyecto Vite con TypeScript y la estructura de carpetas, un canvas pixelado de 384 × 256 que llene la pantalla en horizontal, un bucle con paso fijo de 60 pasos por segundo y un contador de FPS. Sin simulación todavía.

> Configura vite-plugin-pwa con el manifest de la fase 0 y un workflow de GitHub Actions que despliegue a GitHub Pages en cada push a main. Dime qué tengo que activar a mano en la configuración del repositorio.

**Hecho cuando** la URL pública se abre en el móvil, el icono está en la pantalla de inicio, `npm test` pasa (aunque solo haya una prueba de ejemplo) y `CLAUDE.md` está en el repositorio.

## 5. Fase 1 · Chispa

**Objetivo:** el núcleo táctil del juego: pintar gas, comprimirlo y ver nacer una estrella cuyo color y tamaño dependen de la masa, con el tiempo corriendo. Es la fase que decide si el juego «se siente bien» en el dedo, así que el diseñador prueba cada sesión. Unas 8 horas de programación.

**Jugable cuando:** se pinta una nube, se comprime y se enciende una estrella; con más gas sale más grande y más azul, con menos más pequeña y más roja; el año del universo avanza a cuatro velocidades.

**Tareas de programación**

- [x] M · Estado del mundo en `src/sim/world.ts`: año, rejilla de gas, lista de cuerpos, diario de eventos. Función `step(world, rules)` pura que avanza 1.000 años.
- [x] M · Rejilla de gas de 96 × 64: `Float32Array` de densidad y 8 `Float32Array` para los grupos de elementos (hidrógeno, helio, ligeros, CNO, neón a hierro, cobalto a estaño, pesados, sintéticos). Difusión suave entre celdas vecinas y deriva hacia los cuerpos cercanos.
- [x] M · Poderes Pincel (tres tamaños), Borrador y Comprimir. Comprimir mueve densidad de un radio de 3 celdas al centro; cuando la masa acumulada bajo el dedo pasa `ignitionMass` (0,08 soles), se crea una estrella con esa masa y se vacía el gas. Conversión densidad a soles en `rules.json` (`map.cellAU` y un factor `gasToSolar`).
- [x] M · Entidad estrella: masa, posición, velocidad, edad, tipo según las bandas de `rules.json`. Color por tipo (granate, rojo, naranja, amarillo, blanco, azul) y radio proporcional a la masa elevada a 0,8, con halo.
- [x] M · Gravedad entre cuerpos (todas las parejas, Newton con suavizado para evitar infinitos) y arrastre del gas hacia los cuerpos. Enana marrón que brilla débil y se apaga a los 100 millones de años.
- [x] M · Control del tiempo: pausa y velocidades ×1, ×10, ×100, ×1.000. Las velocidades altas ejecutan varios pasos por fotograma hasta `maxStepsPerFrame`; si no llega, suben los años por paso y la interfaz muestra la velocidad real.
- [x] M · Entrada táctil con Pointer Events: un dedo aplica el poder, dos dedos mueven y hacen zoom (pellizco), toque corto sobre un cuerpo abre su ficha. Botones de al menos 44 × 44 píxeles de pantalla.
- [x] M · Barra inferior de poderes con el activo resaltado; arriba a la izquierda el año y el tiempo. Ficha de estrella: nombre, masa, tipo, edad.
- [x] M · Sistema de logros mínimo: carga de `achievements.json`, evaluación de las formas `event`, `count` y `state` sobre el diario, aviso de medalla de 3 segundos. Logros A (8).
- [x] M · Poderes Empujar (arrastre sobre un cuerpo) y Nombrar.
- [x] M · Pruebas: masa a tipo según bandas, conservación de masa al comprimir, ignición exactamente en el umbral, evaluación de las tres formas de condición.
- [x] E · Render del gas por metalicidad (azul grisáceo a dorado); en esta fase todo es hidrógeno, pero deja el camino hecho.
- [x] E · Fondo de estrellas lejanas con parpadeo sutil.

**Tareas del diseñador**

- [ ] Ajustar en `rules.json` cuánto gas hace falta para encender y cuánto tarda en comprimirse hasta que «se sienta bien».
- [ ] Decidir los seis colores de estrella en la paleta y el aspecto del halo.
- [ ] Escribir los textos de los 8 logros de la categoría A en `achievements.json` (nombre, pista, lección).
- [ ] Poner nombre a las primeras estrellas y comprobar que el logro Bautizo salta.

**Decisiones técnicas que conviene fijar ahora.** La simulación es determinista: toda aleatoriedad sale de un generador con semilla guardado en el estado, para que las pruebas y los escenarios compartidos se comporten igual en todos los móviles. Las coordenadas del mundo son celdas con decimales (un cuerpo puede estar en 12,4, 40,7), y el render traduce a píxeles con el zoom actual. El diario de eventos se recorta a los últimos 2.000 eventos, pero los contadores que usan los logros se mantienen aparte.

**Peticiones de ejemplo para Claude Code**

> Lee docs/GDD.md secciones 2 y 3 y docs/PLAN.md fase 1. Implementa la rejilla de gas y los poderes Pincel, Borrador y Comprimir con Pointer Events, con la ignición de una estrella al superar ignitionMass de rules.json. Primero propón el diseño de los tipos en src/sim y las pruebas que escribirías; después implementa.

> Añade el control del tiempo con pasos múltiples por fotograma y el límite maxStepsPerFrame. Si el móvil no llega, la velocidad mostrada debe ser la real, no la pedida.

**Hecho cuando** el diseñador enciende diez estrellas de masas distintas en su móvil, los ocho logros A saltan, y `npm test` pasa con las pruebas de bandas, ignición y condiciones.

## 6. Fase 2 · Forja

**Objetivo:** el ciclo completo de vida y muerte de las estrellas, los choques, la nucleosíntesis y la tabla periódica que se ilumina. Al acabar esta fase el juego ya tiene su bucle principal entero y su colección; todo lo demás se construye encima. Es la fase más cargada, unas 10 horas; si no cabe, las partículas y el sonido pasan a la fase 3.

**Jugable cuando:** una gigante azul parpadea en blanco, explota en supernova, deja una estrella de neutrones, el gas de alrededor cambia de color y el hierro se ilumina en la tabla periódica con la medalla «Bum».

**Tareas de programación**

- [x] M · Máquina de estados de la estrella en `src/sim/star.ts`: `protostar` → `main_sequence` → según tipo: `red_giant` → `nebula` → `white_dwarf` (tipo Sol y blanca); `iron_flash` → `supernova` → `neutron_star` (gigante azul) o `black_hole` (hipergigante); `brown_dwarf` que se apaga; `red_dwarf` sin fin. Duraciones con `lifetimeBase × masa ^ lifetimeExponent` y los porcentajes de `rules.json`.
- [x] M · Cambios visibles por fase: la gigante roja crece 50 veces y se vuelve roja, la nebulosa se expande 3 segundos y se difumina en el gas, la enana blanca es un punto blanco que se apaga, el parpadeo de hierro dura 2 segundos y emite el evento `star_phase: iron_flash`.
- [x] M · Colisiones por solapamiento de radios y tabla de combos de la sección 3 del GDD: fusión de estrellas vivas (suma de masas, nuevo tipo), enana blanca que pasa de 1,4 soles (supernova Ia), dos enanas blancas (Ia), dos estrellas de neutrones (kilonova, queda agujero negro), neutrones y agujero negro, dos agujeros negros (fusión y sacudida de pantalla), estrella cerca de un agujero negro (desgarro y gas en espiral), caníbal entre vecinas.
- [x] M · Nucleosíntesis en `src/rules/nucleosynthesis.ts`: cada evento de muerte añade grupos de elementos al gas en un radio proporcional a la masa, y marca como descubiertos los elementos cuyo `source` coincide (tabla de la sección 4 del GDD). Evento `element_discovered` con el nombre de la estrella y el año.
- [x] M · Metalicidad por celda y render del gas por color según metalicidad.
- [x] M · Pantalla de tabla periódica: 118 casillas con color de familia, apagadas o encendidas, porcentaje, filtro «qué me falta y dónde se hace» (muestra la pista del `source`, no la solución), ficha al tocar con los campos de `elements.json` y el registro del primer forjado. Pausa de medio segundo y animación al iluminar una casilla nueva.
- [x] M · Sistema de logros completo: todas las formas de `when` de la sección 3, pantalla de logros con pestañas por categoría, ocultos como «???», asterisco reservado para la fase 6. Logros B (14) y C hasta el hierro y CHON (10 de los 14).
- [x] M · Poderes que se desbloquean: Encender a la fuerza, Provocar supernova, Agujero negro (10 soles), Atraer (toque largo en dos cuerpos). Sembrar elemento (solo los descubiertos).
- [x] M · Guardado automático en `localStorage` cada 30 segundos con número de versión del formato desde el primer día, y carga al abrir.
- [x] M · Pruebas: destino por masa para las seis bandas y los bordes (0,08, 0,5, 2, 8, 25, 40), fórmula de vida en tres masas, cada combo produce el resultado de la tabla, cada `source` ilumina exactamente sus elementos, 24 logros evaluados sobre diarios sintéticos.
- [x] E · Partículas: onda expansiva y destello blanco de un fotograma en la supernova, partículas de color por grupo de elementos, destello dorado de la kilonova, anillo brillante del agujero negro.
- [x] E · Sonido básico con Web Audio: ignición, supernova, elemento nuevo, medalla. El audio arranca con el primer toque del usuario (requisito de los navegadores móviles).
- [x] E · Vibración en la supernova con `navigator.vibrate` donde exista.

**Tareas del diseñador**

- [ ] Escribir las fichas de los primeros 30 elementos (hasta el zinc) en `elements.json`: dato curioso, dónde se forja, para qué sirve.
- [ ] Dibujar las medallas de 16 × 16 de los logros A, B y C en `art/medals/`.
- [ ] Dibujar el sprite de 8 × 8 de las casillas de los 30 primeros elementos.
- [ ] Ajustar en `rules.json` los porcentajes de fase y los segundos de nebulosa y parpadeo hasta que el espectáculo tenga el ritmo que le guste.
- [ ] Elegir la paleta de la nebulosa planetaria (logro Flor cósmica).

**Peticiones de ejemplo para Claude Code**

> Lee docs/GDD.md sección 3 y docs/PLAN.md fase 2. Implementa la máquina de estados de la estrella con todas las fases y finales, leyendo bandas, porcentajes y fórmula de vida de rules.json. Escribe primero las pruebas de destino por masa en los seis bordes y de la fórmula de vida, y luego el código que las pase.

> Lee docs/GDD.md sección 4. Implementa nucleosynthesis.ts: cada evento de muerte añade grupos de elementos al gas y descubre los elementos de elements.json cuyo source coincide. No edites elements.json; si falta un source, dímelo.

> Implementa la tabla de combos de colisión de la sección 3 del GDD como una función pura `resolveCollision(a, b, rules)` que devuelve los cuerpos resultantes y los eventos, con una prueba por fila de la tabla.

**Hecho cuando** el diseñador consigue en su móvil los 14 logros B sin ayuda, la tabla muestra al menos 26 elementos, una partida guardada se recupera al reabrir, y `npm test` pasa con las pruebas de bandas, vida, combos, fuentes y logros.

## 7. Fase 3 · Mundos

**Objetivo:** que las estrellas nacidas de gas enriquecido tengan planetas con composición, temperatura y tipo, visibles en una vista de sistema con la zona templada dibujada, y que el resto de la tabla natural (hasta el uranio, más los radiactivos) sea alcanzable. Unas 8 horas.

**Jugable cuando:** una estrella de segunda generación nace con un disco que se condensa en planetas, uno de ellos azul en el anillo verde, y al tocarlo la ficha dice «oceánico» con la medalla «Agua».

**Tareas de programación**

- [x] M · Formación en `src/sim/planets.ts`: al encenderse una estrella en una celda con metalicidad ≥ `minMetallicity`, evento `disk_formed`, animación de disco de 2 segundos y creación de 0 a `maxCount` planetas según metalicidad y masa. Distancias repartidas en progresión geométrica entre 0,3 y 30 UA escaladas por la raíz del brillo.
- [x] M · Reglas puras en `src/rules/planets.ts`: brillo `L = M ^ 3.5`; zona templada entre `habitable[0] × √L` y `habitable[1] × √L` UA; línea de hielo en `iceLine × √L`; temperatura de equilibrio `T = 278 × L ^ 0.25 / √d` kelvin; tipo según la tabla de la sección 6 del GDD a partir de distancia, línea de hielo y composición de la celda (hierro, roca, agua, gases, carbono).
- [x] M · Recalcular zonas y tipos cuando la estrella cambia de fase: la gigante roja multiplica el brillo por 100, los interiores pasan a lava y las bolas de nieve se deshielan (`planet_type_changed`). La enana blanca deja todo congelado.
- [x] M · Vista de sistema (Lupa): doble toque o botón, órbitas circulares a velocidad fija, anillo verde de zona templada, línea de hielo punteada, planetas con sprite por tipo, Atrás para salir. Las órbitas no usan gravedad: ángulo que avanza con el tiempo.
- [x] M · Ficha de planeta: nombre, tipo, distancia, temperatura, cinco barras de composición, elementos presentes, historial.
- [x] M · Poderes de sistema: Cometa (sube la barra de agua), Asteroide de regalo (añade un elemento descubierto al planeta), Poner en órbita, Calentar y enfriar (un escalón de temperatura), Empujar para cambiar de órbita o expulsar (`planet_ejected`), chocar dos rocosos de lado (`moon_formed`), tirar un planeta al agujero negro (`planet_destroyed`).
- [x] M · Elementos tardíos: `cosmic_rays` 100 millones de años después de una supernova (litio, berilio, boro); `decay_elements` 500 millones de años después de nacer un planeta rocoso con uranio y torio, con icono radiactivo en el planeta; `ephemeral_seen` al tocar una gigante roja mientras parpadea el tecnecio o el prometio (2 segundos, una vez por gigante roja).
- [x] M · Logros D (13) y el resto de C natural (La fila de arriba, Fugaz, Radiactivo, Tierras raras, Muy nobles, Fiebre del oro, Todo lo natural).
- [x] M · Pruebas: temperatura y tipo para seis casos (Tierra, Mercurio, Júpiter, planeta de enana roja a 0,06 UA, planeta de gigante azul a 56 UA, bola de nieve que se deshiela), número de planetas por metalicidad, cambio de tipo al cambiar de fase, aparición de los elementos tardíos en el año correcto.
- [ ] ~~E · Planetas errantes que cruzan la región y pueden ser capturados por otra estrella.~~ Pasa a la fase 4.
- [ ] ~~E · Mini mapa pixel del planeta en la ficha (ruido simple coloreado por tipo), preparado para las luces de la fase 4.~~ Pasa a la fase 4.

**Tareas del diseñador**

- [ ] Dibujar los 8 tipos de planeta a 16 × 16 y sus versiones de 4 × 4 para la vista de región.
- [ ] Escribir las fichas de los elementos 31 a 92 (se puede repartir en dos fines de semana).
- [ ] Decidir los umbrales de temperatura entre lava, templado y hielo en `rules.json` jugando con el deslizador de distancia.
- [ ] Medallas de la categoría D.

**Peticiones de ejemplo para Claude Code**

> Lee docs/GDD.md sección 6 y docs/PLAN.md fase 3. Implementa src/rules/planets.ts con brillo, zona templada, línea de hielo, temperatura de equilibrio y clasificación por tipo como funciones puras, con las seis pruebas de la fase. Luego la formación de planetas en src/sim/planets.ts a partir de la celda de gas.

> Añade la vista de sistema: al hacer doble toque en una estrella, la cámara entra en su sistema con órbitas circulares, anillo de zona templada y fichas de planeta. El botón Atrás del móvil sale de la vista sin cerrar el juego.

**Hecho cuando** el diseñador consigue Agua, Ricitos de oro, Deshielo y Luna en su móvil, hay al menos 60 elementos iluminados en una partida de prueba, y las pruebas de planetas pasan.

## 8. Fase 4 · Vida

**Objetivo:** la capa WorldBox: vida que aparece sola donde se cumplen las condiciones, civilizaciones que avanzan según los elementos de su planeta, se expanden, pelean y colapsan, y los poderes para cuidarlas o destruirlas. Es la fase con más reglas, unas 10 horas; la expansión interestelar y las guerras son lo primero que se recorta si no cabe.

**Jugable cuando:** un planeta oceánico se tiñe de verde, siglos después aparecen luces de noche, la civilización sube de etapa en etapa y lanza naves a otro planeta de su sistema con la medalla «Despegue».

**Tareas de programación**

- [x] M · Comprobación de condiciones en `src/rules/life.ts` cada 10 pasos (10.000 años): tipo y zona, agua, CHNOPS presentes, estrella tranquila (sin fogonazos en su radio y con más de 1.000 millones de años por delante), sin catástrofe reciente. Contador de estabilidad; al llegar a `stableMy` (500 millones), evento `life_started`.
- [x] M · Máquina de etapas de la civilización en `src/sim/civ.ts` con la tabla de la sección 7 del GDD: requisitos de elementos por etapa, duraciones, estado «atascada: falta X» visible en la ficha, colapso con probabilidad `collapseChance` cada `collapseEveryMy`, autodestrucción del 10 % una sola vez al entrar en Átomo.
- [x] M · Elementos sintéticos: en Átomo, Espacial e Interestelar, un evento `lab_element` cada 10 a 50 millones de años descubre el siguiente elemento del rango de esa etapa.
- [x] M · Catástrofes: supernova a ≤ `supernovaDangerCells` celdas extingue la vida salvo si la civilización es Espacial o superior (logro Supervivientes); fogonazo de enana roja a ≤ 0,3 UA mata microbios y vida compleja; estallido de rayos gamma esteriliza en línea recta; planeta destruido elimina la civilización.
- [x] M · Expansión: Espacial coloniza los rocosos de su sistema; Interestelar reclama sistemas con planeta habitable a ≤ 10 celdas, uno cada 50 millones de años. Mapa de reclamaciones por civilización; anillo de color alrededor de cada estrella reclamada y rutas de luz entre ellas.
- [x] M · Conflicto: cuando dos civilizaciones reclaman el mismo sistema, evento `war` resuelto con etapa y número de sistemas más un 20 % de azar con semilla; la perdedora pierde el sistema, o desaparece si era el único. Vecinos en el mismo sistema se detectan en Electrónica y se alian o pelean (50 %).
- [x] M · Poderes de vida: Sembrar vida, Bendecir (sube una etapa si tiene los elementos), Maldecir (baja una), Plaga (pierde la mitad de sus sistemas), Estallido de rayos gamma (línea desde el punto tocado en la dirección del arrastre). Confirmación una vez por partida antes de borrar una civilización interestelar.
- [x] M · Diario del dios: pestaña con los eventos y su año, filtros por tipo (estrellas, elementos, vida, guerras), y el año de cada entrada tocándola centra la cámara donde ocurrió.
- [x] M · Nombres y banderas: generador de nombres a partir de sílabas de `data/names.json` (del diseñador), bandera procedimental de 8 × 8 con dos colores de la paleta; el jugador puede renombrar.
- [x] M · Índice de nombrados: pestaña con todo lo que tiene nombre (estrellas, restos, planetas, civilizaciones), agrupado por tipo y con su estado actual. Al tocar una entrada, la cámara va a ella: centra la estrella o el resto, abre la vista de sistema del planeta, o va a la estrella natal de la civilización. Lo que ya no existe (estrella muerta, planeta destruido, civilización extinguida) sigue en la lista, atenuado y con el año en que desapareció. Se alimenta de los eventos `star_named`, `planet_named` y `civ_born` y se guarda con la partida.
- [x] M · Render: tinte verde en océanos con microbios, continentes verdes con vida compleja, luces en la cara nocturna desde Tribus, humo en Industrial, satélites en Electrónica, naves en Espacial, rutas en Interestelar.
- [x] M · Logros E (17), F (8) y C sintéticos (Hecho por manos, Oganesón). Hechos los C, los 8 F (los 7 del GDD más «Por fin en el pasto»: acabar con la vida de un planeta en Vida compleja) y 16 de los E; Panspermia (oculto) llega con su extra.
- [x] M · Pruebas: las cinco condiciones una a una (quitar cada una impide la vida), progresión de etapas con y sin el elemento requerido, resolución de guerra determinista con semilla fija, extinción por supernova dentro y fuera del radio, Supervivientes.
- [x] E · Panspermia: un cometa que pasa por un planeta con vida y acaba en otro habitable lleva microbios (`life_started` con origen).
- [x] E · Personalidad de civilización (pacífica, expansiva, científica) que sesga la probabilidad de alianza, el ritmo de expansión y la frecuencia de `lab_element`.
- [x] M · Mini mapa pixel del planeta en la ficha (ruido simple coloreado por tipo), con el tinte verde, las luces, el humo y los satélites de la tarea de render. Viene de la fase 3 y pasa a M aquí porque esa tarea de render lo necesita.
- [x] E · Planetas errantes que cruzan la región y pueden ser capturados por otra estrella (viene de la fase 3; hoy un planeta expulsado desaparece, también los que lanza la supernova de su estrella).
- [x] M · Choques de planetas que se ven (pedido del diseñador): viaje, impacto y desenlace en segundos reales, también en pausa. Resultado según los dos tipos y la fuerza del golpe (cuánto se lanza): luna con océano de magma, fusión, cinturón de asteroides, agua por impacto, anillos y el gigante que se traga al otro. Tabla de combos en src/rules/planetImpacts.ts, efectos en src/sim/impacts.ts, logros Cinturón, Saturno, Agua del cielo y Gran fusión.
- [x] M · Cometas y asteroides que se ven (pedido del diseñador): viajan desde fuera del sistema y su efecto llega al chocar. El cometa, blanco con dos colas que huyen de la estrella, levanta vapor de agua; el asteroide, del color de la familia de su elemento, lanza escombros de ese color y deja un cráter brillante. Guardado v11.
- [x] E · Más resultados de choques de planetas: despojo de hierro (golpe fuerte, nivel nuevo entre medio y brutal: queda un planeta de hierro, como Mercurio); fusión de gigantes (un gigante mayor; a lo bestia, una enana marrón que pasa a girar con la estrella como compañera, logro oculto «Una estrella de más»); expulsión (un golpe brutal y rasante, con `grazeChance`, lanza fuera al pequeño como errante); escombros con vida (tras cualquier choque, los restos de un planeta con vida pueden sembrar otro habitable del sistema, logro oculto «Arca de piedra»). Logros D Corazón de hierro desnudo, Carambola y Gigante de gigantes.

**Tareas del diseñador**

- [ ] Escribir `data/names.json`: sílabas y terminaciones para nombres de civilizaciones y planetas.
- [ ] Escribir los textos del diario (una plantilla por tipo de evento, con huecos para nombres y años).
- [ ] Fichas de los elementos 93 a 118.
- [ ] Dibujar los iconos de etapa (fuego, yunque, chimenea, chip, átomo, cohete, estrella) y las medallas E y F.
- [ ] Ajustar en `rules.json` las duraciones de etapa hasta que una civilización tarde «un rato interesante» en llegar al espacio a ×1.000.

**Peticiones de ejemplo para Claude Code**

> Lee docs/GDD.md sección 7 y docs/PLAN.md fase 4. Implementa src/rules/life.ts con las cinco condiciones como funciones puras y una prueba por condición que demuestre que quitarla impide la vida. Luego el contador de estabilidad en la simulación.

> Implementa la máquina de etapas de civilización leyendo requisitos y duraciones de rules.json. La ficha debe decir qué elemento falta cuando está atascada. Sin expansión ni guerras todavía; eso es la siguiente sesión.

> Añade la expansión interestelar y la resolución de guerras con el generador con semilla del mundo, y una prueba que ejecute la misma guerra dos veces con la misma semilla y compruebe el mismo resultado.

**Hecho cuando** en una partida de prueba a ×1.000 aparecen dos civilizaciones sin intervención, una llega a Espacial, hay al menos una guerra en el diario, el diseñador consigue Caldo primordial, Regalo de los dioses y Fin del mundo, y las pruebas de vida y civilizaciones pasan.

## 8b. Fase 4.5 · Estrellas múltiples

**Objetivo:** estrellas dobles, triples y hasta de cinco, con planetas alrededor de una o de las dos, y lo que pasa entre ellas: paso de gas, novas, espiral hasta chocar y estrellas fugitivas (GDD sección 3, «Estrellas múltiples»). Pedida por el diseñador tras la fase 4.

**Jugable cuando:** una nube grande nace como estrella doble, sus planetas giran alrededor de las dos y, al hacerse gigante roja, se ve el puente de gas hacia su compañera.

**Tareas de programación**

- [x] M · Sistemas sobre raíles (`world.systems`, src/sim/starSystems.ts): pareja central y niveles de fuera, el centro se mueve como un cuerpo con la masa de todas; sin gravedad ni choques entre ellas.
- [x] M · Cómo nacen (src/sim/multiples.ts): la nube se parte al encenderse (`splitChance`, `extraChance`), el poder Órbita las liga (muy cerca, en pareja cerrada) y dos cuerpos lentos y cercanos se capturan. Hasta `maxStars`.
- [x] M · Planetas: alrededor de las dos (pareja cerrada, luz de ambas) o de una; zona prohibida que expulsa (`unstable_orbit`), también al empujar. La vista de sistema baila la pareja, pinta la zona prohibida y enseña las compañeras lejanas, que se tocan para ir a ellas.
- [x] M · Interacciones como tabla de reglas (src/sim/multipleInteractions.ts): paso de gas, novas y supernova Ia, espiral de dos cadáveres hasta el choque de siempre, estrella fugitiva tras una supernova.
- [x] M · Dibujo en el mapa: línea entre la pareja, órbitas de las de fuera, puente de gas; efectos de nova y de sistema nuevo.
- [x] M · Vida con dos soles más lenta (`circumbinaryLifePace`), logros B (Bailando juntas, Tres son multitud, Cinco soles, Vampira estelar, Nova repetida, Estrella fugitiva, Cuenta atrás de oro) y E (Doble atardecer), diario y guardado (versión 9).
- [x] M · Pruebas: reglas puras, nacer partidas, Órbita, captura, raíles, planetas, cada interacción, logros y migración.

**Tareas del diseñador**

- [ ] Ajustar en `rules.json` (`multiples`) cuántas nubes se parten y cuánto tardan la espiral y las novas.
- [ ] Textos del diario y medallas de los logros nuevos.

## 9. Fase 5 · Superficie

**Objetivo:** entrar en un planeta y verlo de cerca, al estilo WorldBox: continentes aleatorios (pero siempre los mismos para ese planeta), mares, biomas según su temperatura, la vida extendiéndose casilla a casilla y, desde Tribus, ciudades con fronteras y luces de noche. Y pinceles para cambiar el terreno, poner vida y provocar desastres, con efecto real en la simulación. Unas 10 horas; si no cabe, lo primero que se recorta son los desastres y los sprites animados.

**Jugable cuando:** el diseñador entra en un planeta oceánico, levanta un continente con el pincel, planta bosque, suelta una tribu y, millones de años después, ve sus ciudades con luces en la cara nocturna; un meteorito sobre la capital la hace retroceder una etapa y la ficha lo cuenta.

**Cómo encaja con lo que ya hay.** La superficie no es una simulación aparte: se deriva del planeta (tipo, barras, temperatura, `planet.life` y su civilización) más las ediciones del jugador. Solo se simula casilla a casilla el planeta que se está mirando; al entrar en otro, su superficie se «pone al día» con su etapa actual. Así cien planetas no cuestan nada y la partida guardada solo crece con lo que el jugador pinta. Los pinceles escriben de vuelta en el planeta (barra de agua, vida, etapa) usando las mismas funciones que los poderes de la fase 4, de modo que el resto del juego no necesita saber que existe la superficie.

**Tareas de programación**

- [x] M · Generación en `src/rules/surface.ts` (puro): rejilla de `surface.cols × surface.rows` casillas (96 × 48 para empezar) con altura por ruido de valor en varias octavas, sembrado con la semilla del mundo y el id del planeta (el mismo planeta da siempre el mismo mapa y no hace falta guardarlo). El nivel del mar sale de la barra de agua: la fracción de casillas bajo el mar sigue a `bars.water`. Biomas leídos de `data/surface.json` por altura, temperatura del planeta y latitud (hielo en los polos si es frío, desierto si es cálido y seco, lava en los mundos de lava). Los gigantes gaseosos y helados se ven como bandas que se mueven, sin pinceles de terreno.
- [x] M · Ediciones guardadas como diferencias por planeta (`planet.surface`: casillas cambiadas y su nuevo terreno), con versión de guardado nueva y migración. Una prueba carga una partida de la fase 4.
- [x] M · Vista de superficie en `src/render/screens/surfaceView.ts`: se entra con el botón Superficie de la ficha de planeta o con doble toque sobre el planeta en la vista de sistema; mapa plano que da la vuelta en horizontal (arrastrar para girar), zoom ×1 y ×2, terminador día/noche que avanza con el tiempo, Atrás vuelve al sistema. Se dibuja en un canvas aparte que solo se rehace al cambiar casillas.
- [x] M · La vida en casillas: microbios = tinte verde en el mar; vida compleja = pastos y bosques que se extienden por la tierra templada; desde Tribus, asentamientos que crecen hasta ciudades (cuántas por etapa en `rules.json`), luces de noche, humo en Industrial, satélites en Electrónica, naves en Espacial. Se extiende cada `life.checkYears` con el azar del mundo, para que sea reproducible. El mini mapa de la ficha de planeta (fase 4) pasa a ser la miniatura de este mapa.
- [x] M · Ciudades y fronteras: cada civilización tiene su color (el de su bandera); varias civilizaciones en el mismo planeta (Vecinos) se reparten el mapa con fronteras, y en una guerra entre vecinas las ciudades de la perdedora cambian de color. Nombres de ciudad con las sílabas de `data/names.json`.
- [x] M · Pinceles de terreno (pestaña Superficie de la barra de poderes, solo dentro de la vista, con tres tamaños): Subir tierra, Hundir en el mar, Bosque, Desierto, Hielo y Volcán. Efecto real: la fracción de mar recalcula la barra de agua, y con ella el tipo del planeta y la condición de agua de la vida; un volcán añade algo de roca y gases; dejar sin tierra a una civilización la condena (`life_ended` con causa `flood`). Evento `surface_edited` con la herramienta y el número de casillas.
- [x] M · Poner vida en una casilla: Microbios (en el mar; es Sembrar vida con sus mismas condiciones y su mismo logro), Animales (necesita microbios y oxígeno; adelanta a vida compleja) y Tribu (necesita vida compleja y tierra; funda la civilización en esa casilla, con `civ_born`). Ninguna se salta los elementos: una tribu sin cobre ni hierro se queda en Tribus igual que en la fase 4.
- [x] M · Vida más visible en el mapa (pedido del diseñador). Que la vida se lea de un vistazo en la superficie y en la miniatura de la ficha, no solo como un cambio de color:
  - Mar con vida: el tinte de los microbios con un brillo suave que se mueve; con vida compleja, bancos de peces (puntitos que nadan en grupo cerca de la costa).
  - Tierra con vida compleja: el bosque con textura de árboles (píxeles de dos tonos, no un color plano) y manadas que pastan y se desplazan despacio por el pasto (pocas, en grupos, con semilla para que no salten de un fotograma a otro).
  - Civilizaciones: la ciudad ocupa más casillas según su etapa (choza → pueblo → ciudad → metrópolis), con campos de cultivo alrededor en Tribus y Metales, caminos que unen las ciudades de una misma civilización, puertos y barcos en las ciudades de costa, y por la noche una red de luces que crece con la población.
  - Todo sale de lo mismo que ya se calcula (escena de surfaceScene.ts, tiempo y semilla): nada nuevo se guarda. Los números (cuántos peces, manadas o casillas por ciudad) en `rules.json` (`surface.life`) y los colores en `data/surface.json`.
- [x] M · Población del planeta (pedido del diseñador). Un contador visible en la vista de superficie (junto al nombre y el mar) y en la ficha de planeta, que sube y baja con la vida:
  - Seres inteligentes: población de cada civilización = ciudades × habitantes por ciudad de su etapa (`life.population.perCity`, de unos miles en Tribus a cientos de millones en Interestelar), escalada por lo que lleva de etapa. El contador cuenta solo a quien vive en ese planeta (sus ciudades, también las de una colonia); el total de la civilización en todos sus planetas sale en las estadísticas.
  - Seres no inteligentes: animales según las casillas con vida compleja (`life.population.animalsPerTile`) y microbios según el mar teñido (un número enorme, en notación corta: «10²⁷»).
  - Pura y derivada (función en src/rules/, como la vida en casillas); se anima al cambiar (el número cuenta hacia arriba o hacia abajo) y una caída brusca (guerra, plaga, meteorito) sale en rojo.
- [x] M · Estadísticas de la vida del planeta (pedido del diseñador). Una pestaña «Vida» en la ficha de planeta (junto a Ficha e Historia) y un botón en la vista de superficie:
  - Población: inteligentes (total y por civilización, con su bandera, etapa, ciudades, parte del territorio y su población total sumando todos sus planetas), animales, plantas (fracción de tierra con bosque o pasto) y microbios (fracción del mar).
  - El planeta: tierra y mar en %, reparto de biomas, temperatura mínima y máxima de sus casillas, cráteres y radiación si los hay.
  - La vida en el tiempo: desde cuándo hay vida y de dónde vino (natural, sembrada, panspermia, colonia), etapa actual y cuánto lleva, máxima población alcanzada, y cuántas extinciones, mutaciones, catástrofes resistidas, guerras y colapsos ha vivido (contados desde su historia).
  - Una gráfica pequeña de la población en el tiempo. Es lo único que se guarda: unas pocas muestras por planeta (`planet.stats`, con su versión de guardado y migración), tomadas en cada comprobación de la vida y reducidas a un máximo fijo para que la partida no crezca.
- [x] M · Razas con retrato (deseo del diseñador). Cada civilización nace con una raza de `data/races.json` (humanoides, reptilianos, insectoides, altos blancos, grises), más probable según el tipo y la temperatura del planeta. Su retrato pixel art de 32 × 32 se genera con rasgos al azar con semilla (forma de cabeza, piel, número, forma y color de ojos, pelo, altura y detalles de la raza) y se ve en la pestaña Vida, al tocar una ciudad, en la lista de Nombres y en el aviso de nacimiento. La raza también cuenta en el juego: inclina los ritmos de expansión, laboratorio y alianzas (como la personalidad) y vive a gusto en su rango de clima (en él el clima no la mata y prefiere esos planetas para colonizar).
- [x] M · Elegir la personalidad de la tribu (deseo del diseñador): con el pincel Tribu aparece una fila con Al azar, Pacífica, Expansiva y Científica; la elegida se recuerda.
- [x] M · Las estrellas tragan gas (pedido del diseñador): cada estrella se traga poco a poco el gas que tiene encima (`gas.accretion`), así que sus alrededores se vacían con el tiempo; si engordar le cambia el tipo, se apunta (`star_grew` con `accretion`).
- [x] M · La enana blanca se enfría y se puede calentar (pedido del diseñador): nace con brillo de 1 sol y se apaga hasta 0,0005 en 5.000 millones de años (`remnants.whiteDwarfCooling`), así que la zona templada se va acercando y puede aparecer vida junto a ella. El gas que traga la calienta; el que traga sola estalla en novas (`remnants.nova`) que lanzan el gas lejos y dañan a sus planetas cercanos; Comprimir encima la engorda sin novas, hacia la supernova Ia.
- [x] M · Huir de la muerte de la estrella (pedido del diseñador): una civilización interestelar mueve sus planetas a la zona templada (lejos de la gigante roja, cerca de la enana blanca; `planet_steered`); una espacial se muda a otro planeta de su sistema que no abrase y pierde entre el 25 y el 60 % de su gente (`civ_exodus`); sin refugio, el calor la mata (causa `scorched`). Aviso en pantalla y en el diario; logros Éxodo, Sol de segunda mano, Mudanza a la desesperada y Calor prestado.
- [x] M · Ver si una pareja se pasa gas: Órbita enseña los dos alcances (cerrada, que se pasan gas, y lejana); la vista de sistema dice la separación y el estado del gas, y al tocarlo abre la ficha del sistema (estrellas, pareja, novas y la barra de cada enana blanca hasta la Ia); el modo grilla tiene el rango «pareja cerrada».
- [x] M · Desastres de superficie: Meteorito (cráter en un radio de `surface.meteorRadius` casillas; destruye bosques y ciudades, y si se lleva la mitad de las ciudades la civilización baja una etapa: `meteor_impact`, `city_lost`), Plaga regional (vacía las ciudades de una zona; la Plaga de sistemas de la fase 4 sigue igual) y Sequía (el bosque de la zona pasa a desierto: `drought`). Las catástrofes de la fase 4 también se ven aquí: una supernova cercana o un rayo gamma dejan el mapa marrón y vacío.
- [x] M · Relieve que importa (pedido del diseñador). Hoy el mapa tiene dos alturas en tierra (llano y montaña) y dos en el mar (costa y mar profundo), pero Subir tierra y Hundir en el mar solo dejan la casilla justo encima o debajo del nivel del mar (`raiseHeight`/`sinkDepth`), y la vida solo distingue mar de tierra (`map.rel[k] < 0`):
  - Pinceles por niveles: pintar sobre lo que ya está en ese nivel sube o baja uno más (llano → montaña, costa → mar profundo), o dos pinceles nuevos (Montaña, Fosa). Las alturas de cada nivel en `rules.json` (`surface`), sin mover el nivel del mar (sigue fijado con `waterForSeaFraction`).
  - La vida lo nota, con todo en `surface.life` de `rules.json`: la montaña cuesta más en el Dijkstra de la vida (cordilleras que frenan la expansión y separan fronteras) y es mala para fundar ciudades y campos; el mar profundo no tiene bancos de peces ni puertos, y la costa sí; los caminos rodean las montañas. Las montañas frenan una inundación (`flood`) y un meteorito (cuando llegue) deja hondonada.
  - Que se vea: sombreado distinto por nivel, la vida que se detiene al pie de la cordillera, y la pista al tocar (`surfaceTip`) dice la altura.
  - Pruebas: un pincel aplicado dos veces llega al segundo nivel y la fracción de mar no cambia; una cordillera entre el origen y una llanura retrasa su llegada; no hay peces ni puertos en mar profundo; ninguna ciudad nace en montaña si hay llano.
- [x] M · Logros de superficie en las categorías D, E y F (unos cinco; los nombres y pistas los decide el diseñador). Propuesta: Pangea (todo el terreno en un solo continente), Archipiélago (diez islas o más), Primera ciudad, Arquitecto de continentes (crear tierra en un planeta sin ella y que acabe teniendo una civilización) y Como los dinosaurios (un meteorito acaba con la vida compleja de un planeta).
- [x] M · Pruebas: misma semilla y mismo planeta dan el mismo mapa; la fracción de mar sigue a la barra de agua y, al revés, hundir tierra sube la barra (y cambia rocoso ↔ oceánico); biomas por temperatura (un mundo de lava no tiene bosque, uno helado tiene casquetes); las ediciones sobreviven a guardar y cargar; la expansión de la vida por casillas es determinista con semilla fija; un meteorito sobre la mitad de las ciudades baja una etapa; Microbios en un planeta sin agua mueren igual que con Sembrar vida; la población sale de ciudades, etapa y casillas con vida (y cae a cero al extinguirse); las estadísticas cuentan bien desde la historia; las muestras de población no pasan del máximo y sobreviven a guardar y cargar; las manadas, peces y luces son deterministas con semilla fija.
- [x] E · Más sprites animados de adorno, además de los de «Vida más visible»: naves despegando de las ciudades, aves sobre los bosques, ballenas en mar abierto.
- [x] E · Nubes que se mueven y estaciones (los casquetes crecen y menguan).
- [x] E · Ríos que bajan de las montañas al mar.
- [x] E · Vista de globo: el mapa proyectado en un círculo que gira, en vez de plano.

**Tareas del diseñador**

- [ ] Escribir `data/surface.json`: los biomas, sus colores y umbrales.
- [ ] Dibujar los tiles de 8 × 8 de cada bioma (mar profundo, mar, playa, pasto, bosque, desierto, nieve, roca, lava) y los de ciudad por etapa (choza, pueblo, ciudad, ciudad con luces).
- [ ] Decidir en `rules.json` el tamaño de la rejilla, los radios de pincel y de meteorito y cuántas ciudades tiene cada etapa, jugando con el planeta abierto.
- [ ] Nombres de ciudad en `data/names.json` y las medallas de los logros de superficie.
- [ ] Decidir los habitantes por ciudad de cada etapa y los animales por casilla (`life.population`), y qué estadísticas enseña la pestaña Vida y en qué orden.
- [ ] Dibujar los sprites pequeños de la vida en el mapa: manada, banco de peces, árbol, campo de cultivo, puerto y barco.
- [x] Decidir si el relieve se pinta subiendo nivel a nivel (nivel a nivel) o con pinceles propios (Montaña, Fosa), y cuánto frena la montaña a la vida.

**Peticiones de ejemplo para Claude Code**

> Lee docs/GDD.md sección 7 (La superficie del planeta) y docs/PLAN.md fase 5. Implementa src/rules/surface.ts como funciones puras: altura por ruido con semilla de mundo y planeta, nivel del mar a partir de la barra de agua y biomas leídos de data/surface.json. Pruebas: mismo mapa con la misma semilla y fracción de mar igual a la barra de agua. Todavía sin vista ni pinceles.

> Añade la vista de superficie: botón Superficie en la ficha de planeta, mapa plano que gira al arrastrar, día y noche, y Atrás para volver al sistema. Dibuja el mapa en un canvas aparte que solo se rehace cuando cambian casillas, y mide que va a 60 fotogramas por segundo en el móvil a ×1.000.

> Añade los pinceles de terreno con efecto real: al hundir o subir tierra se recalcula la barra de agua del planeta y su tipo. Guarda solo las casillas editadas, con migración del guardado y una prueba que carga una partida antigua.

**Hecho cuando** el mismo planeta muestra el mismo mapa tras recargar, la población de un planeta con civilización se ve en la superficie y en la ficha y su pestaña Vida cuenta su historia, hundir tierra en un rocoso lo vuelve oceánico en su ficha, una tribu puesta a mano acaba teniendo ciudades con luces, un meteorito le hace bajar una etapa, la vista va fluida en el móvil del diseñador y las pruebas de superficie pasan.

**Estado (6 de noviembre de 2026): cerrada.** Todas las tareas de programación, también las opcionales, están hechas y probadas en el móvil. Las tareas del diseñador quedan para más adelante: hasta entonces se juega con los valores, colores y sprites provisionales. Pendiente para otra fase: que un centro muy pesado (un agujero negro) tenga varias estrellas, cada una en su propia órbita, y más adelante sistemas enteros girando a su alrededor (hoy Órbita las anida, cada una `hierarchyFactor` veces más lejos que la anterior).

## 10. Fase 6 · Leyes y retos

**Objetivo:** la capa de experimentación y de compartir: las leyes del universo como deslizadores, el editor de escenarios, los códigos `FE1-`, los retos con medallas, los rangos y las misiones en pantalla. Unas 8 horas.

**Jugable cuando:** el diseñador prepara un escenario, copia el código, se lo manda a un amigo por WhatsApp y el amigo lo abre en su móvil y juega el reto.

**Tareas de programación**

- [ ] M · Las seis leyes de la sección 9 del GDD aplicadas en las reglas puras, siempre como multiplicadores leídos de `rules.laws`: gravedad divide la masa de ignición y la vida de las estrellas; fusión a 0 impide encender y a 2 duplica el brillo; ritmo de las estrellas multiplica la velocidad del ciclo; facilidad de la vida divide los tiempos de etapa (0 la desactiva); metalicidad inicial siembra el gas de partida; tamaño del mapa fija la rejilla al crear la partida (en la fase 8 esta ley pasa a elegir entre los tamaños de mundo por trozos, incluido el infinito).
- [ ] M · Los cuatro interruptores (supernovas peligrosas, civilizaciones, desintegración, modo caos con un evento aleatorio cada 100 millones de años).
- [ ] M · Pantalla de leyes con deslizadores e interruptores, cambiables en caliente, y el asterisco en los logros conseguidos con alguna ley fuera de su valor normal, salvo la categoría G.
- [ ] M · Modo editor: tiempo parado, todos los poderes disponibles, paleta de restos (enana blanca, estrella de neutrones, agujero negro) para colocar, elección de elementos ya descubiertos, título y descripción, botón Guardar.
- [ ] M · Serialización `FE1-` en `src/share/`: estado a JSON compacto (gas en bloques de 4 × 4, cuerpos con dos decimales), compresión con `CompressionStream` (deflate) o `pako` donde no exista, base64url, prefijo de versión. Lectura tolerante: un código roto muestra un mensaje y no toca la partida en curso.
- [ ] M · Compartir: copiar al portapapeles, hoja de compartir del móvil (`navigator.share`), código QR en pantalla con la librería `qrcode`, y pegar o escanear (`BarcodeDetector` donde exista, con la cámara) para abrir.
- [ ] M · Retos: objetivo con la misma forma `when` de los logros, restricciones (máximo de estrellas, sin cometas, modo caos obligatorio), tres tiempos de medalla; pantalla de retos con los cinco incluidos de la sección 12 del GDD y los importados.
- [ ] M · Rangos por puntos con los umbrales de la sección 11 del GDD, desbloqueo «el logro o el rango, lo que llegue antes», barra de progreso, escenarios Guardería, Barrio del Sol, Cementerio y Fin de los tiempos.
- [ ] M · Misiones: las tres más cercanas elegidas por la categoría del último evento relevante, sin ocultos, con pista y condición al tocar.
- [ ] M · Logros G (6) y H (7).
- [ ] M · Pruebas: ida y vuelta de serialización (un estado codificado y decodificado es idéntico), código corrupto rechazado sin excepción, cada ley cambia la regla que debe (gravedad 2 reduce la ignición a 0,04), asterisco aplicado solo fuera de la categoría G, umbrales de rango.
- [ ] E · Exportar e importar la partida completa con el mismo formato (para cambiar de móvil).
- [ ] E · Galería local de escenarios guardados con miniatura.

**Tareas del diseñador**

- [ ] Diseñar y probar los cinco retos incluidos y al menos tres escenarios propios.
- [ ] Probar los códigos con dos amigos en móviles distintos y apuntar lo que no entienden.
- [ ] Escribir las descripciones de las leyes (una frase cada una, qué pasa si la subes o la bajas).
- [ ] Medallas G y H, y los iconos de rango.

**Peticiones de ejemplo para Claude Code**

> Lee docs/GDD.md sección 9 y docs/PLAN.md fase 6. Haz que todas las reglas puras lean los multiplicadores de rules.laws, con una prueba por ley que compruebe el efecto descrito en el plan. No cambies los valores por defecto.

> Lee docs/GDD.md sección 12. Implementa src/share con la serialización FE1- (JSON compacto, deflate, base64url) y la lectura tolerante a errores, con una prueba de ida y vuelta y otra de código corrupto. Luego los botones de copiar, compartir y QR.

**Hecho cuando** un código generado en un móvil se abre en otro, los cinco retos se pueden completar, los rangos suben con los puntos, y las pruebas de leyes y serialización pasan.

## 11. Fase 7 · Pulido

**Objetivo:** que el juego se sienta terminado: sonido completo, rendimiento estable en móviles modestos, pantalla de inicio, ranuras de guardado y, si apetece, un APK de Android. Unas 6 horas, más lo que el diseñador quiera invertir en arte y sonido.

**Jugable cuando:** el juego instalado desde la pantalla de inicio va fluido con 100 cuerpos y 20 civilizaciones en el móvil del diseñador, con sonido, vibración y menú de inicio.

**Tareas de programación**

- [ ] M · Perfilado con las herramientas del navegador en el móvil (depuración remota por USB): medir el coste de gas, gravedad, render y partículas a ×1.000 con 100 cuerpos. Objetivo: 60 fotogramas por segundo; si no llega, reducir pasos por fotograma antes que tirones.
- [ ] M · Optimizaciones solo donde el perfil lo pida: rejilla espacial para colisiones, `OffscreenCanvas` para el gas, menos partículas en gama baja (detección por fotogramas medidos en los primeros segundos).
- [ ] M · Sonido completo según la sección 13 del GDD: zumbido de fondo que sube con la velocidad, ignición, supernova, kilonova, elemento nuevo, subida de etapa, campana de logro. Ajustes separados de música, efectos y vibración.
- [ ] M · Pantalla de inicio: continuar, nueva partida (con escenario y leyes), tres ranuras de guardado con fecha y año del universo, retos, ajustes, créditos con el nombre del diseñador.
- [ ] M · Icono final, pantalla de carga con el nombre del juego y versión; comprobar la instalación desde cero en Android (Chrome) y en iPhone (Safari).
- [ ] M · Repaso de accesibilidad básica: botones de al menos 44 píxeles, textos legibles en pantallas pequeñas, modo de color alternativo para las familias de elementos.
- [ ] M · Pruebas: la suite completa en verde, más una prueba de rendimiento que simula 10.000 pasos con 100 cuerpos y falla si tarda más de un umbral.
- [ ] E · APK con Capacitor: `npm i @capacitor/core @capacitor/cli @capacitor/android`, `npx cap init`, `npx cap add android`, `npm run build && npx cap sync`, abrir en Android Studio y ejecutar con el móvil conectado por USB y la depuración activada. El APK generado se puede pasar por WhatsApp o cable.
- [ ] E · Estadísticas de partida en la pantalla de inicio: estrellas encendidas, supernovas, elementos, civilizaciones, años jugados.
- [ ] E · Modo foto: ocultar la interfaz y guardar una captura del universo.

**Tareas del diseñador**

- [ ] Elegir o grabar los sonidos (hay bibliotecas libres como Freesound; también sirve grabar cosas de casa y bajarles el tono).
- [ ] Revisar todas las fichas y textos de logros con ojos de jugador: que se entiendan sin ayuda.
- [ ] Pulir las medallas que quedaron provisionales y el icono final.
- [ ] Probar el juego con tres amigos en móviles distintos y anotar dónde se atascan.

**Peticiones de ejemplo para Claude Code**

> Lee docs/PLAN.md fase 7. Mide el coste por paso de la simulación con 100 cuerpos y 20 civilizaciones a ×1.000 y propón las tres optimizaciones con más efecto antes de tocar nada. Después implementa solo la primera y vuelve a medir.

> Añade la pantalla de inicio con tres ranuras de guardado, nueva partida con escenario y leyes, y la pantalla de ajustes de sonido y vibración. Mantén cada archivo por debajo de 1.000 líneas y añade pruebas del guardado y carga en ranuras.

**Hecho cuando** el diseñador juega media hora seguida sin tirones ni errores en su móvil, la instalación desde cero funciona en Android y en iPhone, y la suite completa, incluida la prueba de rendimiento, pasa.

## 12. Fase 8 · Universo grande

**Objetivo:** que el universo deje de ser una sola pantalla: un mapa mucho más grande (o sin bordes) que se recorre arrastrando y con zoom, desde ver una estrella de cerca hasta ver una galaxia entera de cúmulos, civilizaciones y rutas. Unas 10 horas. Va después de Pulido porque cambia por dentro el gas, la gravedad y el guardado, y conviene hacerlo con las medidas de rendimiento de la fase 7 en la mano; si apetece antes, puede ir justo detrás de la fase 5.

**Jugable cuando:** el diseñador enciende un cúmulo, se aleja con dos dedos hasta verlo como una mancha de luz, viaja arrastrando a una zona vacía lejana, enciende allí otro cúmulo y, con el minimapa, vuelve al primero; una civilización interestelar acaba uniendo ambos con sus rutas.

**Las tres opciones**

| Opción | Cómo es | A favor | En contra |
| --- | --- | --- | --- |
| A · Mapa fijo más grande | La misma rejilla de gas, pero de 256 × 192 celdas (o la que se elija) | Casi no cambia el código: solo la ley de tamaño y la cámara | El gas cuesta memoria y tiempo por cada celda aunque esté vacía: a 256 × 192 son 8 veces más celdas que hoy (unos 2 MB de gas y 8 veces más difusión por paso); más allá no cabe en móviles modestos |
| B · Mundo por trozos con bordes (recomendada) | El espacio se divide en trozos de 32 × 32 celdas que solo existen si tienen algo; el mundo tiene un tamaño máximo grande (p. ej. 1.024 × 1.024 celdas) y bordes suaves | El coste depende de lo que el jugador crea, no del tamaño del mapa; los bordes evitan perderse y que los cuerpos se vayan para siempre | Hay que reescribir el gas, el guardado y el dibujo por trozos; es la mayor parte del trabajo de la fase |
| C · Infinito | Igual que B pero sin bordes: los trozos se crean donde haga falta | La sensación de espacio sin fin; mismo coste que B | Cuerpos que se alejan solos para siempre, jugadores que se pierden y partidas que crecen sin límite; necesita minimapa, «volver al centro» y algo que recoja lo que se escapa |

**Recomendación.** Construir B de forma que C sea solo un ajuste: el código trabaja siempre con trozos y coordenadas sin límite, y el borde es una regla (`map.size` en `rules.json`: pequeño, mediano, grande o infinito). Así el infinito llega casi gratis y se puede ofrecer como una opción más de la ley Tamaño del mapa, con su aviso. El universo empieza vacío y lo llena el jugador, así que «infinito» no significa generar contenido sin fin: significa no poner paredes.

**Lo que hay que cambiar por dentro (y por qué)**

- **Gas:** de una rejilla única a un diccionario de trozos (`Map` con clave «trozo x, trozo y»), cada uno con sus capas de grupos. Un trozo sin gas ni cuerpos cerca se borra; la difusión y la deriva solo corren en trozos activos y en el borde de sus vecinos.
- **Trozos dormidos:** lo que está lejos de toda cámara y de todo cuerpo vivo no se simula. Las estrellas siguen envejeciendo siempre (es barato), pero el gas de un trozo quieto no hace falta difundirlo cada paso.
- **Gravedad y choques:** hoy cada cuerpo mira a todos los demás. Con cientos de cuerpos repartidos hace falta una rejilla espacial (cada cuerpo solo mira su zona y las vecinas) y, para la atracción lejana, agrupar los cuerpos de cada trozo en su centro de masas.
- **Dibujo y zoom:** solo se dibujan los trozos visibles. Al alejarse, cada trozo se dibuja como un único color medio y las estrellas como puntos; más lejos aún, solo cúmulos y rutas de civilizaciones. El zoom va de ver una estrella de cerca a ver todo lo creado de una vez.
- **Coordenadas:** posiciones en celdas con decimales sin límite (los números de JavaScript aguantan de sobra); el trozo de cada cosa se calcula al vuelo.
- **Guardado y códigos `FE1-`:** solo se guardan los trozos con algo, cada uno comprimido. Hace falta una migración que convierta la rejilla vieja en trozos, y los códigos de escenario guardan su recuadro, no el mundo entero.
- **Lo que mide distancias en celdas** (alcance de las civilizaciones, supernovas peligrosas, rayos gamma) sigue igual, porque ya trabaja con posiciones y no con la rejilla.

**Tareas de programación**

- [ ] M · Medir antes de tocar: con la vara de rendimiento de la fase 7, cuánto cuesta hoy el gas por celda y la gravedad por cuerpo, y cuántas celdas y cuerpos aguanta el móvil del diseñador a 60 fotogramas por segundo. Esa cifra decide el tamaño de los trozos y el máximo de cuerpos activos.
- [ ] M · Gas por trozos en `src/sim/chunks.ts`: crear, borrar y recorrer trozos; difusión y deriva entre trozos vecinos; mismas funciones de fuera (pintar, comprimir, sembrar, expulsar), así que el resto de la simulación no se entera del cambio.
- [ ] M · Trozos dormidos y despertar: un trozo se duerme si no tiene cuerpos vivos ni gas en movimiento y nadie lo mira; se despierta al pintar en él, al entrar un cuerpo o al acercarse la cámara.
- [ ] M · Rejilla espacial para gravedad y choques, con prueba de que da los mismos resultados que el cálculo de todos contra todos en un caso pequeño.
- [ ] M · Cámara sin límites con zoom amplio (de ×6 a ver todo lo creado), dibujo por niveles de detalle y minimapa en una esquina que enseña dónde hay cosas y permite saltar tocándolo; botón «volver al centro».
- [ ] M · Tamaños de mundo en `rules.json` (`map.size`: pequeño = el de hoy, mediano, grande, infinito) con bordes suaves que frenan y devuelven a los cuerpos; en infinito, los cuerpos muy lejos de todo lo demás se apuntan en el diario («se pierde en el vacío») y dejan de simularse.
- [ ] M · Guardado por trozos con migración desde el formato de la rejilla única, y prueba que carga una partida de la fase 7 sin cambios en las estrellas ni en el gas.
- [ ] M · Pruebas: misma masa total antes y después de pasar gas entre trozos; un trozo dormido no cambia y uno despertado sigue igual que si no hubiera dormido (en un caso sin cuerpos); la rejilla espacial da la misma gravedad que el cálculo completo; los bordes devuelven a un cuerpo; la migración del guardado conserva todo; rendimiento con el máximo de cuerpos activos por debajo del umbral medido.
- [ ] E · Cúmulos y nubes de gas primordial ya repartidos al empezar una partida grande (opcional en la pantalla de nueva partida), para que no esté todo vacío.
- [ ] E · Marcadores: el jugador pone nombre a una zona («Nebulosa del Dragón») y aparece en el minimapa.
- [ ] E · Vista de galaxia: al alejarse del todo, los cúmulos se ven como brazos de una espiral dibujada a mano por el diseñador.
- [ ] M · Galaxias alrededor de un agujero negro (pedido del diseñador): la gravedad y Órbita ya llegan más lejos con la masa (`physics.reachByMass`); falta que un centro masivo admita muchas más estrellas que `multiples.maxStars` (hoy 5), que con el mapa grande el tope de `reachByMass.maxScale` suba, y que muchas órbitas alrededor del mismo centro no cuesten de más (la rejilla espacial).

**Tareas del diseñador**

- [ ] Decidir los tamaños de mundo y si el infinito se ofrece desde el principio o se desbloquea (por ejemplo, con el rango Dios de las estrellas).
- [ ] Dibujar el minimapa, el icono de «volver al centro» y el aspecto de un cúmulo visto desde muy lejos.
- [ ] Probar a perderse: ¿se encuentra uno a sí mismo sin ayuda? Apuntar qué falta.

**Peticiones de ejemplo para Claude Code**

> Lee docs/PLAN.md fase 8. Antes de cambiar nada, mide en el móvil cuánto cuesta la difusión del gas por celda y la gravedad por cuerpo, y propón el tamaño de trozo y el máximo de cuerpos activos con esos números.

> Implementa src/sim/chunks.ts con el gas por trozos, manteniendo las mismas funciones que usa hoy la simulación. Prueba que la masa total se conserva al difundir entre trozos y que un trozo vacío se borra.

> Añade la cámara sin límites con niveles de detalle y el minimapa, y los tamaños de mundo de rules.json con bordes suaves. Mantén cada archivo por debajo de 1.000 líneas.

**Hecho cuando** un universo grande con cien cuerpos repartidos va fluido en el móvil del diseñador, el minimapa lleva de un cúmulo a otro, una partida guardada antes de esta fase carga igual, y las pruebas de trozos, gravedad y guardado pasan.

## 13. Riesgos y plan B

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
| El alcance crece con la lista de deseos | La lista de `docs/DESEOS.md` tiene más de 20 entradas | Elegir tres por fase y no más; el resto es material para una versión 2 que se decide al acabar la fase 8 |

**Qué no hacer en la versión 1.** Servidores, cuentas, ranking online y multijugador: los códigos `FE1-` cubren el compartir sin nada de eso. 3D o motor externo: el canvas pixelado es parte del encanto y del rendimiento. Tiendas de aplicaciones: la PWA llega al móvil del diseñador y de sus amigos sin pasar por ellas; Google Play solo si al terminar la fase 7 sigue apeteciendo.

**Después de la fase 8.** Si el juego sigue vivo, la lista de deseos decide la versión 2. Candidatos naturales que el GDD ya deja preparados: personalidades de civilización, panspermia, galería de escenarios, modo foto y un modo historia con una secuencia de retos encadenados que recorra la tabla periódica en orden.
