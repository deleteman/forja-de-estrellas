# Fase 10 · Lunas y terraformación

**Objetivo:** que las lunas sean cuerpos de verdad (con composición, temperatura, superficie y vida posible, también bajo el hielo) y que las civilizaciones Espaciales conviertan por su cuenta mundos hostiles en habitables, con el dios acelerando, ayudando o cancelando (docs/gdd/anexo1-02-lunas.md y anexo1-04-terraformacion.md). Es la fase más cargada del anexo, unas 10 horas; si no cabe, se parte en dos fines de semana: lunas el primero y terraformación el segundo.

**Jugable cuando:** en la vista de sistema, al acercarse a un gigante aparecen sus lunas tocables, una tiene océano bajo el hielo y, generaciones después, una civilización Espacial la coloniza, la sondea («Europa») y empieza a terraformar el planeta helado de al lado hasta volverlo azul («Marte verde»).

**Cómo encaja con lo que ya hay.** Hoy una luna es solo un número (`moons` en el planeta, `initialMoons` en rules/planets.ts) y la luna grande sale de un choque medio (`moon_formed`). Las lunas pasan a ser cuerpos creados por la fábrica de cuerpos, con su planeta anfitrión y órbita sobre raíles alrededor de él; el número viejo se convierte en lunas generadas con la semilla del planeta (migración del guardado). Para que la vida, la superficie, las fichas y los poderes funcionen igual sin duplicar código, una luna se trata como un planeta más con `hostPlanetId` (la estrella de la que recibe luz es la de su planeta). Los tipos de luna son estrategias nuevas en src/rules/planetTypes/. La terraformación es un proyecto de la civilización con un paso por condición de la vida, cada paso un módulo registrado en una tabla.

**Tareas de programación**

- [x] M · Lunas como cuerpos: `data/moons.json`, generación con semilla por planeta (rocosos 0 a 2, gigantes 2 a 6, helados 1 a 4), índice de marea para las dos más cercanas de un gigante, composición heredada con menos gases, tipos como estrategias (rocosa, grande, helada, con océano bajo el hielo, volcánica), órbitas sobre raíles alrededor del planeta. Migración desde el número `moons` (`moon_born`).
- [x] M · Vista de sistema: lunas como puntos girando alrededor de su planeta; con el zoom de src/render/systemZoom.ts se agrandan, se separan y se vuelven tocables (toque corto: ficha con las tres pestañas; doble toque: superficie); iconos de luna en la ficha del planeta que hacen el zoom solos; punto azul de océano confirmado y anillo verde de vida (render/lifeMarks.ts). En la vista de región no se ven. En los dos renders (las capas de puntos reciben `PixelCtx`).
- [x] M · Vida bajo el hielo en rules/life.ts: calor de marea en vez de estrella, agua asegurada, 750 millones de años de estabilidad, tope en Vida compleja, inmune a supernovas y rayos gamma; descubrimiento por sondeo de una civilización Espacial del sistema (`moon_ocean_found`) o por el brillo de las grietas. `moon_life_started`.
- [x] M · Lunas habitables de gigante en zona templada (`habitableGiantOdds`): planeta a todos los efectos (vida, Tribus, civilización); el gigante ocupa media bóveda y eclipsa el sol en la vista de superficie (`eclipse_seen`). La luna grande acelera un 20 % la vida de su planeta.
- [x] M · Superficie de luna (96 × 48, misma tubería): hielo con grietas que se iluminan con vida, cráteres sin mar en la rocosa; Hundir hasta el agua abre el hielo (mata la vida de la zona sin atmósfera, permite sondear). Tiles nuevos en data/tileset.json.
- [x] M · Poderes sobre lunas (los de planeta valen tal cual): Empujar fuera de su planeta (pasa a planeta del sistema o a errante con src/sim/rogues.ts), contra su planeta (choque de rocosos con golpe medio, sin luna nueva) y hacia la zona templada (deshielo en mundo oceánico en 200 millones de años).
- [x] M · Colonización de lunas por civilizaciones Espaciales (primero la del planeta natal, luego las heladas, en `claimTarget` de expansion.ts), sondeo a los 20 millones de años.
- [ ] M · Terraformación en `src/sim/terraform.ts` (reglas puras en src/rules/terraform.ts): elección del candidato por pasos que faltan (nunca gigantes, lava por encima de 800 K ni mundos con vida compleja propia; sí lunas con océano bajo el hielo), los cuatro pasos (temperatura, agua, aire, suelo) con sus tiempos y lo que mueven de verdad (clima de la fase 9, barra de agua, vida, elementos), un proyecto por civilización Espacial y uno por cada tres sistemas en Interestelar, sesgo por personalidad, −25 % por luna helada colonizada, pausa al bajar de etapa, cancelación por cambio de fase o clima disparado, paso perdido por supernova, cambio de tipo al terminar y cúpulas que pasan a ciudades, bandera en el mundo terminado, conflicto por candidato entre Vecinos (motivo de guerra en expansion.ts). Ficha «Terraformando: paso 2 de 4, 40 %». Eventos `terraform_started`, `terraform_step`, `terraform_done`, `terraform_failed`, `terraform_paused`.
- [ ] M · Influencia del dios sobre un proyecto en curso: Bendecir (mitad del paso), Maldecir (cancela), Calentar o Enfriar (completan el paso 1), Cometa (un nivel del paso 2), Asteroide con el elemento que falte (esa parte del paso 4), Sembrar vida (completa el 3 con agua y temperatura); Al agujero, Empujar fuera o un choque acaban con proyecto y colonia.
- [ ] M · Logros: Europa, Bajo el hielo, Pandora, Mareas, Eclipse, Marte verde, Luna verde, Jardineros, Obra abandonada, Manos a la obra (categoría I), Ío y Deshielo lunar (D), Primer paso (E).
- [ ] M · Pruebas: número y tipo de lunas por tipo de planeta con semilla; probabilidad de océano por índice de marea en 10.000 tiradas; la vida bajo el hielo nunca pasa de Vida compleja y sobrevive a una supernova; una luna habitable de gigante llega a Tribus; el candidato elegido es siempre el de menos pasos; un proyecto completo tarda lo previsto y deja el tipo correcto; cada poder del dios adelanta exactamente su paso; la migración convierte el número de lunas en cuerpos; el zoom de sistema hace tocables las lunas a la escala prevista.
- [ ] M · (14 nov, idea del hijo del diseñador.) Eclipses que cambian una sociedad (docs/gdd/anexo1-02-lunas.md, «Eclipses que cambian una sociedad»). Cuentan los de una luna grande o los del gigante en su luna habitable, de Tribus a Espacial, con una tirada de azar propio (hashSeed). Mito o estudio según la etapa y la personalidad, como una tabla de efectos en `moons.eclipse`. Al llegar, oscurece la superficie y sale el aviso con Mito y Ciencia durante unos segundos reales (también en pausa). El mito congela la etapa X M años y la ficha lo dice; el estudio acorta la espera de la etapa, nunca sus elementos. Historia del planeta y diario `eclipse_myth`/`eclipse_study` (con `forced`). Pruebas: en Tribus sale mito la mayoría de las veces y en Industrial, estudio (10.000 tiradas); la científica estudia más; el botón cambia el resultado; el estudio no pasa de etapa si faltan elementos.
- [x] M · (11 dic, elección del hijo del diseñador.) Pantalla de título de la maqueta B (docs/gdd/13-interfaz.md, «Pantalla de título»): estrella granulada a la izquierda con fogonazos de vez en cuando (los de flareLayer.ts), título y botones a la derecha, nebulosa y estrellas en capas con parallax leve.
- [ ] E · (13 nov, pedido del diseñador.) Cara fija al sol: un planeta con un año muy corto (la duración de la órbita de la fase 6) queda acoplado por marea; un lado arde y el otro se hiela, y la vida solo vive en la franja del medio, que se ve en la superficie.
- [ ] E · Luna volcánica que añade azufre al sistema; anillos del gigante visibles desde la superficie de sus lunas.
- [ ] E · Espejos orbitales y cometas en fila como animación de los pasos 1 y 2.

**Tareas del diseñador**

- [ ] Sprites de los cinco tipos de luna a 16 × 16 y 4 × 4; tiles de hielo con grietas, grietas con vida y cúpulas.
- [ ] Revisar `data/moons.json` y escribir los textos de los pasos de terraformación para el diario.
- [ ] Decidir cuántas lunas por gigante se ven bien en el móvil; medallas de los trece logros.
- [ ] (De la fase 9.) Revisar `data/climate.json` (también `hysteresisC`) y escribir los textos de historia de cada umbral y catástrofe; decidir jugando si +2 °C llega demasiado pronto o demasiado tarde a ×1.000.
- [ ] (De la fase 9.) Dibujar los tiles de ceniza y cráter de supervolcán y las medallas de los diez logros del clima.
- [ ] (De la fase 9.) Ver en el móvil los choques de estrellas y ajustar cuánto duran y cuánto se hinchan (`collisions.mergeFx`); elegir el radio mínimo y máximo de los agujeros negros (`minCells`, `maxCells`, `lensScale`).
- [ ] (14 nov.) Revisar los números de los eclipses (`moons.eclipse`), los textos del aviso y del diario, y si hay logros de eclipse (por ejemplo, una civilización que llega al espacio gracias a uno).

**Peticiones de ejemplo para Claude Code**

> Lee el estado de docs/fases/fase-10.md y docs/gdd/anexo1-02-lunas.md (y docs/gdd/06-planetas.md solo si hace falta una regla de antes). Primero las lunas como cuerpos con su generación, sus tipos como estrategias y sus pruebas, con la migración desde el número de lunas, sin render; después la vista de sistema con el zoom.

> Propón el diseño de src/sim/terraform.ts (estrategia por paso, registrada en una tabla; qué guarda el proyecto en el estado y cómo lo lee la ficha) antes de escribirla. Después impleméntala con la prueba del proyecto completo y la de cada poder del dios.

**Hecho cuando** el hito se ve en el móvil sin tocar nada a ×1.000 (o con una semilla preparada), una partida de la fase 9 carga con sus lunas, el diseñador consigue Europa y Marte verde, y las pruebas de lunas y terraformación pasan.

## Estado y siguiente paso

11 dic, rama `fase-10`, sin commit desde v0.3.12 (lunas habitables, superficie, poderes y
colonización de lunas irán juntos). 8) Colonización de lunas (src/sim/moonColonies.ts, `colony` en
data/moons.json): la Espacial coloniza primero las lunas de su planeta natal (la grande antes) y
luego las heladas de los gigantes; en la de océano bajo el hielo pone una base aparte (`moon.base`,
decisión del diseñador: la vida de debajo no se toca) que la sondea a los 20 M años (`moon_probed`).
Interestelar: planeta vacío → luna vacía → vida propia (claimTarget). Se ve: punto naranja de base
(moonView.ts `BASE_DOT`), «Base de X: sondeo en N M años» en la ficha (hazardText.ts), historia
`base`/`probed`/`base_lost`, aviso «ha colonizado la luna X de P». Pruebas: tests/moonColonies.test.ts
(tres de colonies.test.ts vacían las lunas para seguir probando solo planetas). Abierto para el
diseñador: textos del diario de `moon_probed`, `moon_base_lost`, `moon_freed`, `moon_thawed`,
`moon_crater`; de antes, ver en el móvil poderes de luna y pantalla de título (`FLARE_EVERY`).
planets.ts va por ~937 líneas: partirlo antes de crecer.
Siguiente tarea: terraformación (proponer antes el diseño de src/sim/terraform.ts; usar `icyMoonsOf`).
