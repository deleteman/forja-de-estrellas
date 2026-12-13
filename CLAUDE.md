# Forja de Estrellas
Juego web (TypeScript + Vite + Canvas 2D, con render Pixi por defecto) para móvil. El diseño está
partido por secciones en docs/gdd/ (índice en docs/GDD.md) y el plan, una fase por archivo, en
docs/fases/ (índice en docs/PLAN.md).

## Cómo trabajar sin gastar de más
- Fase nueva o tarea de una fase: lee primero el apartado «Estado y siguiente paso» de
  docs/fases/fase-NN.md y solo después los archivos de docs/gdd/ que esa fase cite. No leas
  docs/PLAN.md entero, el GDD entero ni las fases de docs/fases/cerradas/.
- Bug o iteración pequeña: ve directo al archivo y al síntoma; no leas docs salvo que la regla
  de juego no esté clara.
- Las notas de cada módulo están en el CLAUDE.md de su carpeta (src/sim, src/rules, src/render,
  src/render/pixi, src/input, src/journal, src/save, src/share, src/achievements), que se carga al trabajar en ella.
  Una nota nueva va en el CLAUDE.md de la carpeta del archivo principal que describe, no aquí.
- Al cerrar una sesión de trabajo en una fase, reescribe su «Estado y siguiente paso» (15 líneas
  como máximo): qué quedó hecho, archivos tocados, decisiones abiertas y la siguiente tarea. Marca
  las casillas hechas en la lista de la fase.
- Mientras iteras, ejecuta solo las pruebas afectadas: `npx vitest run tests/<archivo>.test.ts`.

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
- Una iteración solo se da por cerrada con toda la suite en verde: ejecuta `npm run test:quiet`
  al final (la suite entera, que solo enseña los fallos) y, si algo falla, arréglalo antes de dar
  la tarea por hecha. Nunca desactives ni borres una prueba para que pase.
- Toda regla numérica tiene prueba en tests/. Las pruebas se escriben con la regla, no después.

## Datos y permisos
- Los archivos de data/ y art/ son del diseñador: no los modifiques sin que te lo pidan.
- Los logros se definen en data/achievements.json con condiciones declarativas, nunca con código especial.
- Pide confirmación antes de añadir dependencias.

## Patrones y correcciones
@docs/PATRONES.md
- Antes de escribir código, aplica los patrones de gameplay y las correcciones de docs/PATRONES.md.
- Cada vez que el usuario corrija algo (un error de código, de diseño o de forma de trabajar),
  añade en ese mismo turno una entrada al registro de correcciones de docs/PATRONES.md, antes de
  seguir con la tarea: qué hiciste mal, la regla que lo evita y cómo comprobarlo. Si la corrección
  ya estaba anotada, refuerza la entrada en vez de duplicarla. Si vale en general, súbela a patrón.
- Antes de dar una tarea por hecha, repasa el registro de correcciones contra tu diff.

## Comandos
npm run dev -- --host   (servidor para el móvil)   npm test   npm run test:quiet   npm run check
npm run build   (en esta máquina, node viene de nvm: `source ~/.nvm/nvm.sh` antes)

## Mapa del código
- src/sim: estado del mundo y el paso; estrellas, sistemas múltiples, planetas, choques, vida,
  civilizaciones, expansión, catástrofes, caos. Publica eventos; no dibuja.
- src/rules: reglas puras con sus números de rules.json (física, nucleosíntesis, planetas y sus
  tipos, vida, superficie, relieve, ríos, razas, población, leyes).
- src/render: pantallas, vistas (región, sistema, superficie, globo), fichas, efectos e interfaz;
  lo común a Canvas y Pixi (Painter). src/render/pixi: lo que solo es de Pixi.
- src/input: poderes (powers/registry.ts) y botones de pinceles. src/journal: diario y Nombres.
  src/save: guardado y migraciones. src/share: escenarios y códigos FE1-. src/achievements: logros.
- La superficie cruza tres carpetas: rules (generación, vida, relieve, ríos), sim (puente,
  pinceles, desastres) y render (escena, entidades, globo). Si tocas una, mira las notas de las otras.

## Notas generales
- Datos del diseñador: stars.json (tipos y fases), families.json, sources.json (pistas y textos
  de «forjado por primera vez»).
- En el navegador, `window.game` da acceso al juego para depurar.
- La versión que se ve en pantalla sale de package.json. Cada iteración terminada (la que se
  commitea) sube el último número de `version` en package.json en ese mismo commit, salvo que
  el diseñador ya la haya subido (mira `git diff package.json`); así se sabe en el móvil qué
  build se está probando.
- **Changelog obligatorio en cada versión.** En el mismo commit que sube `version`, añade su
  entrada arriba de src/changelog.json: fecha y los cambios contados para el jugador, una línea
  cada uno, sin «;» ni «×» (la fuente no los tiene). Se ve en el botón de la esquina del menú
  principal. tests/changelog.test.ts falla si la versión de package.json no tiene entrada: pasa la
  suite después de subir la versión, no antes.
- GitHub Pages: el workflow pasa BASE_PATH=/<repo>/ a Vite; en local la base es /.
- APK de prueba (Capacitor, android/): `npm run apk` construye la web, sincroniza y deja
  apk/forja-de-estrellas-debug.apk (firmada con la clave de depuración). Necesita Java 21
  (Homebrew openjdk@21) y el SDK de Android (/opt/homebrew/share/android-commandlinetools,
  apuntado en android/local.properties). La app va en horizontal (`sensorLandscape`).
- Escritorio (Electron, electron/ + electron-builder.yml): `npm run desktop` construye con DESKTOP=1
  (sin service worker) y deja en desktop/ un .zip de macOS (universal y firmado ad hoc: sin firma, los fusibles la rompen y Apple Silicon la mata al abrir) y un instalador de Windows (x64, NSIS de un clic, por usuario), sin firmar: cada versión se instala encima de la anterior y la partida sigue.
  El juego se sirve desde app://forja/ (electron/appPath.mjs). `npm run desktop:run` lo abre en local;
  la terminal de VS Code exporta ELECTRON_RUN_AS_NODE=1, que hace que electron arranque como node.
