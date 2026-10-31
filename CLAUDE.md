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

## Notas del proyecto
- Resolución lógica 384 × 256 (src/render/screen.ts); el texto se dibuja con la fuente pixel 3×5
  de src/render/font.ts.
- Tiempo (src/sim/time.ts): a ×1, stepsPerSecond pasos de stepYears años. Más velocidad = más
  pasos por fotograma hasta maxStepsPerFrame; por encima, cada paso cubre más años.
  `step(world, rules, years)` mueve cuerpos y gas un paso y envejece `years`.
- Los poderes (src/input/powers/) se aplican en tiempo real, también en pausa. Cada poder es un
  módulo registrado en registry.ts; los bloqueados llevan `requires: "power:..."`, que da un logro.
- Comprimir sobre el vacío crea una protoestrella que se enciende al soltar; sobre una estrella
  existente la alimenta (evento `star_grew`).
- Eventos actuales: `star_born` (con `starType`, porque `type` es el tipo de evento),
  `star_grew`, `star_named`, `gas_painted`. Se publican en el EventBus desde game.ts.
- Colores y nombres de los tipos de estrella en data/stars.json.
- En el navegador, `window.game` da acceso al juego para depurar.
- La versión que se ve en pantalla sale de package.json.
- GitHub Pages: el workflow pasa BASE_PATH=/<repo>/ a Vite; en local la base es /.
