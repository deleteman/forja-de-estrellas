# Fase 4 · Vida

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

## Estado y siguiente paso

Cerrada. No hace falta leer este archivo para trabajar en otra fase.
