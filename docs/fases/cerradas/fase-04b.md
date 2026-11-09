# Fase 4.5 · Estrellas múltiples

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

## Estado y siguiente paso

Cerrada. No hace falta leer este archivo para trabajar en otra fase.
