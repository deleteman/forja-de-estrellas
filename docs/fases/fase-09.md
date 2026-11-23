# Fase 9 · Clima y catástrofes de superficie

**Objetivo:** que los planetas cambien solos. Un número nuevo por planeta, el clima en grados, que se suma a la temperatura de equilibrio y que mueven las civilizaciones industriales, los volcanes y los impactos; con él suben y bajan los mares, se mueven los biomas y se pierden ciudades. Y cuatro catástrofes que ocurren sin que el dios las provoque (docs/gdd/anexo1-03-clima.md y anexo1-05-catastrofes.md). Unas 8 horas; si no cabe, lo primero que se recorta son el deshielo brusco y las animaciones.

**Jugable cuando:** una civilización industrial atascada sube el clima de su planeta a +2 °C, el mar inunda sus puertos y baja de etapa; otra, con silicio y cobre, llega a Electrónica y el planeta se recupera con la medalla «A tiempo».

**Cómo encaja con lo que ya hay.** El clima sustituye a los escalones de Calentar y Enfriar: hoy `planetTemp` suma `heat × planets.heatStepK` (src/rules/planets.ts); el clima pasa a ser ese sumando, en grados, y un escalón viejo se convierte en 1 °C con una migración del guardado (SAVE_VERSION 15). El mar que sube usa los cuatro niveles de relieve (`LEVELS` en rules/surface.ts): subir un nivel convierte la costa en mar sin tocar `waterForSeaFraction`, que sigue fijando el mar de lo pintado. La bajada de etapa reutiliza `regressCiv` y la regla de `cityLossForStageDown`; las ciudades hundidas son ediciones como los cráteres. Las catástrofes espontáneas son estrategias nuevas en la misma tabla que las de la fase 5 (`SURFACE_DISASTERS`) y las tiradas usan `roll()` con semilla propia, como los fogonazos. Como la superficie solo se simula al mirarla, el clima y sus umbrales viven en el planeta (no en las casillas) y la vista se «pone al día» al entrar.

**Tareas de programación**

- [x] M · (13 nov, pedido del diseñador; va primero porque el clima, los cráteres y las lunas de la fase 10 lo usan.) Tamaños de planeta: masa por planeta que sale del disco (masa de la estrella, metalicidad, distancia; números en `data/`), radio por una relación masa-radio y categoría (rocoso pequeño, tamaño Tierra, supertierra, mini-Neptuno, gigante) como tabla registrada. En las partidas viejas la masa se deriva con su semilla (no se guarda). Efectos: los pequeños pierden agua y aire con el tiempo (la ficha lo dice); las supertierras retienen más agua, más población por superficie y la etapa Espacial les cuesta más («trampa de la supertierra»); en un choque gana el más masivo. Se ve: radio en pantalla de 1 a 3 px (rocosos) y de 3 a 5 (gigantes), «Supertierra · 4,2 Tierras» en la ficha. Logros posibles: Gemela de la Tierra, Vida en una supertierra. Regenerar los escenarios incluidos.
- [ ] M · `src/rules/climate.ts` (puro): clima por planeta como sumando de la temperatura de equilibrio; ritmos por causa (etapa Industrial, Electrónica o superior, Interestelar, sin civilización, volcán, supervolcán, impacto grande, poderes) leídos de `data/climate.json`; umbrales y sus efectos como tabla de registro (`caps_shrink`, `sea_up_1`, `pop_-25`...), un módulo por efecto, sin switch central. Se evalúa cada 10 millones de años y cada cruce de umbral entra en la historia del planeta (`climate_changed`).
- [ ] M · Integración con la superficie: nivel del mar por relieve (subir y bajar uno o dos niveles), biomas por latitud y umbral (tundra ↔ pasto, pasto → desierto, bosque → pasto), casquetes que crecen y menguan, ciudades costeras inundadas que pasan a ruinas sumergidas (`city_flooded`, `sea_level_changed`) y la regla existente de «mitad de ciudades, baja una etapa».
- [ ] M · Finales: extinción a +4 °C sostenido 50 millones de años (solo quedan microbios), invernadero descontrolado en la mitad interior de la zona templada (cambio de tipo a mundo de lava en 100 millones de años, `runaway_greenhouse`, causa `climate` en `planet_type_changed`) y bola de nieve temporal a −3 °C sostenido 100 millones de años (`snowball_started`, `snowball_ended`).
- [ ] M · Las cuatro catástrofes de superficie con sus probabilidades de `climate.json`: bombardeo temprano (todos los sistemas, 500 millones de años, +200 con cinturón; el contador de estabilidad de sim/life.ts no arranca mientras dure; barra «Bombardeo: quedan X M años» en la ficha), supervolcán (montaña, cráter de radio 4, ceniza, −2 °C), impacto de cinturón (13 nov, pedido del diseñador: la probabilidad depende de lo cerca que esté la órbita del planeta de la del cinturón, número en `data/`; el cinturón se va vaciando y se ve más claro hasta desaparecer; cada impacto deja en el planeta los elementos del cinturón, como el poder Asteroide; se ve la chispa del cinturón al planeta, el anillo de alarma y la línea «Cinturón cerca: impactos cada ~X M años» en la ficha; cráter de radio 5 como el Meteorito, ola en la costa si cae en el mar; Empujar el planeta lejos es la defensa del dios) y deshielo brusco (al cruzar +2 °C con casquetes de más del 20 %). Eventos `bombardment_started`, `bombardment_ended`, `supervolcano`, `belt_impact`, `flash_melt`.
- [ ] M · (16 nov, pedido del diseñador.) Volcanes que parezcan volcanes. Hoy, en render/surface/volcano.ts, se ven como un plato naranja con brillos.
  - Dibujo: cono con laderas, la sombra de un lado y un cráter en la cima. La lava sale a borbotones de la boca y baja por la ladera en coladas que avanzan y se enfrían de naranja a roca oscura.
  - Actividad: partículas básicas (chispas de lava que saltan y caen, ceniza y humo que suben y se deshacen). Su intensidad marca lo activo que está. Un supervolcán usa el mismo sistema más grande (columna de ceniza, más chispas). Las partículas son decoración: salen del tiempo y la semilla y no se guardan.
  - En el agua: un volcán puesto en el mar o en la costa levanta el relieve a su alrededor con el tiempo hasta crear una isla. El radio crece por pasos (sube un nivel de `LEVELS` cada X M años; los números van en `data/`). La isla se guarda como edición, igual que los cráteres. Se ve el vapor donde la lava toca el agua y queda una entrada en la historia del planeta (`island_formed`).
  - Pruebas: el volcán en el mar crea tierra en el plazo previsto y no pasa de su radio máximo; en tierra no cambia el relieve; las partículas salen iguales con la misma semilla y tiempo; el supervolcán reutiliza el mismo efecto.
- [ ] M · Defensas de las civilizaciones (en `life.abilities`, como las demás): Electrónica detecta el supervolcán 10 millones de años antes y evacúa el radio; Espacial desvía los impactos de cinturón de su planeta natal; Interestelar protege todos sus planetas (`civ_defended`).
- [ ] M · Poderes: Calentar y Enfriar pasan a ±1 °C de clima (migración del guardado); pincel Volcán con pulsación larga de 2 segundos sobre una montaña = supervolcán a propósito (cuenta para la categoría F); tirar un cinturón al agujero o juntarlo con Atraer quita los impactos de cinturón.
- [ ] M · Interfaz: línea «Clima: +2 °C ↑» con tendencia en la ficha, población en rojo en la pestaña Vida, aviso al cruzar +2 °C en un planeta con civilización (de momento con los avisos generales de render/ui/lifeNotices.ts; en la fase 11 pasa a la barra ámbar), entradas de historia (textos en render/ui/planetHistory.ts) y diario; las catástrofes se agrupan por planeta en el diario.
- [ ] M · Logros: Invernadero, A tiempo, Atlántida, Venus, Deshielo industrial, Bombero cósmico, Invierno largo, Toba, Defensa planetaria, Reciclaje (condiciones declarativas en `achievements.json`; si alguno necesita un recuento nuevo, va a src/sim/counts.ts).
- [ ] M · Pruebas: cada umbral dispara exactamente sus efectos; una civilización industrial sin elementos de Electrónica muere en el año previsto con semilla fija; una con ellos se recupera a 0; Calentar y Enfriar mueven 1 °C; la migración convierte los escalones viejos en grados; el bombardeo impide la vida hasta su fin; cada catástrofe respeta su probabilidad en 10.000 tiradas; las defensas evitan el daño en su etapa.
- [ ] E · Animación de marea avanzando desde el litoral; ruinas sumergidas visibles en el zoom cercano (en los dos renders: entidad en src/render/surface/ y tile en data/tileset.json).
- [ ] E · Gráfica de clima en la pestaña Vida junto a la de población (muestras en `planet.stats`).

**Tareas del diseñador**

- [ ] Revisar `data/climate.json` y escribir los textos de historia de cada umbral y catástrofe.
- [ ] Decidir jugando si +2 °C llega demasiado pronto o demasiado tarde a ×1.000.
- [ ] Dibujar los tiles de ruina sumergida, ceniza y cráter de supervolcán; medallas de los diez logros.

**Peticiones de ejemplo para Claude Code**

> Lee el estado de docs/fases/fase-09.md, docs/gdd/anexo1-03-clima.md y docs/gdd/anexo1-05-catastrofes.md (y docs/gdd/06-planetas.md o 07-vida.md solo si hace falta una regla de antes). Implementa src/rules/climate.ts como funciones puras con los umbrales como tabla de registro, leyendo data/climate.json, con una prueba por umbral y la prueba de la civilización industrial que muere a los años previstos con semilla fija. No toques todavía el render.

> Sustituye los escalones de Calentar y Enfriar por el clima en grados: planetTemp suma el clima, los poderes mueven 1 °C y una migración del guardado convierte los escalones viejos. Prueba que una partida de la versión 14 carga con la misma temperatura.

> Añade las cuatro catástrofes de superficie como estrategias registradas junto a las de surfaceDisasters.ts, con su azar propio, y el bombardeo temprano bloqueando el contador de estabilidad. Una prueba de 10.000 tiradas por probabilidad.

**Hecho cuando** el hito se ve en el móvil a ×1.000 sin tocar nada, una partida guardada antes de la fase carga con las mismas temperaturas, el diseñador consigue A tiempo y Atlántida, y las pruebas de clima y catástrofes pasan.

## Estado y siguiente paso

18 nov · Tamaños de planeta hechos, con dos logros E: Vida en una supertierra y Trampa de gravedad
(civilización nacida en una supertierra que llega a Espacial; Gemela de la Tierra descartada). Masa del disco (estrella, metalicidad, distancia
a la línea de hielo, azar propio), radio, px 1–3 / 3–5 y categorías en `planets.sizes` de rules.json
(números nuevos, para que el diseñador los revise). Pequeños pierden agua y aire (causa `volatiles`),
supertierras con más agua al nacer, ×1,5 de población y ×4 en la etapa antes de Espacial; en un
choque gana el más masivo. Ficha: fila «Tam.» y nota del efecto. Partidas viejas: masa derivada, sin
migración. Archivos: rules/planetSizes.ts, sim/planetSize.ts, render/ui/sizeText.ts, sim/planets.ts,
impacts.ts, civ.ts, life.ts, population.ts, rules/life.ts, planetLook.ts, planetSheet.ts,
share/scenario.ts; pruebas en tests/planetSizes.test.ts.
Eventos: `life_started` lleva `planetSize` y `civ_stage` lleva `homeSize`. Abierto: medallas de los
dos logros (diseñador); los escenarios incluidos no hace falta regenerarlos (la masa sale al abrir),
pero se puede si se quiere fijarla. La migración del clima será SAVE_VERSION 16 (la 15 ya existe).
Siguiente: src/rules/climate.ts con data/climate.json (segunda tarea).
