# Fase 0 · Preparación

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

## Estado y siguiente paso

Cerrada. No hace falta leer este archivo para trabajar en otra fase.
