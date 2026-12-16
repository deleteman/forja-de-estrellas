# Anexo 2 · Superficie viva

Dic 11, 2026 · decisiones del diseñador en la conversación del 11 dic.

La superficie deja de ser un mapa que se mira y pasa a ser un sim al estilo de los juegos de dios
de pueblos: se ven los planos de los pueblos, cada persona tiene un perfil que se puede tocar y
cambiar, la gente y los animales se mueven por caminos y reaccionan a lo que pasa en su planeta o
su luna. El dios no tiene poderes directos sobre las personas: influye a través de los perfiles y
de lo que ya le pasa al planeta.

## 1. Zoom continuo y capas por tamaño

- Se quita el botón de la lupa (`surface:zoom` y `zoomCells` como pasos). El pellizco y la rueda
  van por `zoomTarget()`, como en el mapa y la vista de sistema, con ancla bajo el dedo y la
  cámara libre en las dos direcciones.
- Lo que se ve depende del tamaño de la casilla en pantalla, con fundido entre capas (umbrales en
  `rules.surface.lod`): colores y biomas; tiles (desde `TILES_FROM_PX`, ya existe); plano de los
  pueblos y edificios; personas y animales uno a uno.
- Globo y plano siguen; alejarse del todo puede llevar al globo (extra).

## 2. El reloj cercano

Con el reloj cósmico (un paso = 1.000 años) una vida humana dura una fracción de fotograma, así
que al acercarse hasta donde se ven personas la superficie cambia a **tiempo humano**: velocidades
de día, mes y año por segundo (`rules.surface.closeClock`). El universo casi no se mueve: el mundo
avanza los años cercanos acumulados, un paso cada `stepYears`. Al alejarse vuelve el reloj cósmico
y sus velocidades. En pantalla se ve qué reloj manda.

## 3. Los pueblos y su plano

Un generador puro (`rules/settlementLayout.ts`) saca el plano de cada ciudad de su semilla, su
etapa y su tamaño, sobre una **rejilla fina** (cada casilla partida en subceldas, solo donde hay
gente y alrededor, en trozos que se generan al hacer falta). No se guarda: sale de la semilla y del
tiempo. Cada edificio es una entrada de `data/buildings.json` (etapa desde la que aparece, tamaño,
sprite, para qué sirve: casa, comida, trabajo, culto, refugio). Por etapa, más o menos: tribus con
chozas en círculo y fogata; metales con casas, plaza, templo, muralla y campos con cercas;
industrial con manzanas, fábricas y vías; electrónica en adelante con cuadrícula y torres;
galáctica con cúpulas y faro. Lo destruido deja ruinas.

## 4. Las personas

- **Muestra viva.** La población sigue siendo el número de `population.ts`; las personas que se
  ven la representan, con un tope de agentes cerca de la cámara (`rules.surface.people.maxAgents`).
  Se generan con semilla (raza, nombre, rasgos, oficio) y no se guardan.
- **Notables.** Se guarda quien el jugador tocó y cambió y quien se hizo famoso (líder, quien
  sobrevivió a una catástrofe). Cuando pasa tiempo cósmico mueren, pero dejan un **linaje**: sus
  descendientes heredan sus rasgos y su historia queda en el diario.
- **Perfil** (ficha al tocar): retrato 32 × 32 (render/portrait/), nombre (rules/names.ts), edad,
  raza, oficio, dos o tres rasgos de `data/traits.json`, necesidades (hambre, descanso, compañía,
  seguridad) y ánimo, relaciones (familia, amigo, rival) y una historia corta.
- **Lo que el jugador cambia:** un rasgo, el oficio, hacerla líder, inspirarla, bendecirla o
  maldecirla. Cada acción es un comando con apply/undo. Inspirar adelanta, nunca regala una etapa
  sin sus elementos.
- **Comportamiento:** máquina de estados explícita (dormir, trabajar, comer, socializar, huir,
  refugiarse, rezar, pelear, migrar) que elige por puntuación con las necesidades pesadas por los
  rasgos. Los oficios son una tabla por etapa.
- **Del individuo a la civilización:** los rasgos de los notables y sus linajes empujan la
  personalidad de su civilización (`life.personalities`), que ya usa la simulación de expansión y
  guerras.

## 5. Movimiento: a saltitos

- Las personas y los animales de tierra **no tienen animación de caminar: se mueven a saltos**. Cada salto es
  una parábola con gravedad (velocidad inicial hacia arriba y una gravedad que la frena, no un
  seno), con su tiempo en el aire y una pausa en el suelo entre saltos (`rules.surface.hop`).
- **Deformación mínima del sprite:** se aplasta un poco al aterrizar y al tomar impulso y se
  estira un poco en el aire, sin cambiar su área. Los números en `hop`.
- Propuesta a confirmar: la gravedad del salto sale de la del cuerpo (en una luna se salta más alto
  y más lento; en un planeta grande, saltos cortos).
- Caminos: campos de flujo hacia los destinos comunes (plaza, campos, puerto, refugio), con los
  caminos más baratos y el agua y las montañas cerradas; para no chocar, separación local con una
  rejilla espacial. El sim de los agentes va a pocos pasos por segundo y el dibujo interpola.

## 6. Lo que pasa en el planeta les afecta

Un suscriptor del diario reparte cada evento entre los agentes cercanos; cada reacción es una
entrada en una tabla (`data/reactions.json`) y se ve (un globo o un sprite de estado sobre la
persona) y queda en su historia:

- Volcán, meteorito, terremoto: pánico, huida por el campo de flujo contrario, muertos, ruinas.
- Clima: con frío se meten en casa; con calor bajan las cosechas y llega el hambre; si dura, migran.
- Plaga: enfermos y cuarentena según la etapa. Guerra: tropas en marcha y escaramuzas en la frontera.
- Noche y eclipse: duermen, se encienden las luces, algunos rezan.
- **Fogonazos de estrella** (`flare`, que hoy afecta a civilizaciones con `flareEffect`): también
  llegan al perfil. Quien está al aire libre puede morir (`kill`), enfermar o quedar marcado con un
  rasgo nuevo (`mutate_up`/`mutate_down` pasan a rasgos), se ven auroras, y las etapas que pueden
  defenderse corren a refugiarse (umbrales en `life.abilities`).

## 7. Animales

Las manadas, peces, aves y ballenas que hoy son puntos pasan a ser individuos al acercarse.
Especies en `data/fauna.json` por bioma y etapa de la vida; comportamientos de la misma máquina de
agentes con su propia tabla de estados: pastar, huir, cazar, migrar con las estaciones,
domesticados junto a las tribus. Los de tierra también saltan; peces, ballenas y aves se deslizan
ondulando, como nadaban y volaban de lejos.

## 8. Sprites

Se empieza con `art/kenney-1bit` (CC0, 16 px) teñido con la paleta por raza y etapa, apuntado
desde `data/tileset.json`. Los sprites propios del diseñador lo reemplazan cambiando solo los datos.
Un solo fotograma por cosa más un estado (dormido, asustado, herido, marcado); el movimiento lo da
el salto.
