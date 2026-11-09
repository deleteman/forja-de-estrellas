# Fase 2 · Forja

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

## Estado y siguiente paso

Cerrada. No hace falta leer este archivo para trabajar en otra fase.
