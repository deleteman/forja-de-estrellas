# Fase 1 · Chispa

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

## Estado y siguiente paso

Cerrada. No hace falta leer este archivo para trabajar en otra fase.
