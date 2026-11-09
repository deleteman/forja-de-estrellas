# Fase 3 · Mundos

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

## Estado y siguiente paso

Cerrada. No hace falta leer este archivo para trabajar en otra fase.
