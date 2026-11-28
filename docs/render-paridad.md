# Contrato de paridad del render (Canvas 2D → PixiJS)

Todo lo que dibuja hoy `src/render`, vista por vista. Una casilla se marca cuando, en el móvil y con
la misma semilla, `?renderer=pixi` se ve y se toca igual (o mejor) que `?renderer=canvas`.

La interfaz (HUD, fichas, pantallas, avisos, vistas previas de poderes, globos de toque, leyenda de
la grilla) sigue en Canvas 2D en un lienzo transparente encima de Pixi; sus casillas se marcan cuando
se compruebe que sigue igual sobre la escena nueva.

## Global
- [ ] Resolución lógica 256 de alto, 384–640 de ancho (o más alto si la pantalla es cuadrada), escalado nítido, cambio en caliente al girar
- [ ] Fuente 3 × 5 con caché de glifos y textos; tildes fuera salvo Ñ
- [ ] Sacudida de cámara (supernova, fusión de agujeros, catástrofe en superficie)
- [ ] Vibración y sonidos ligados a eventos
- [ ] FPS y versión bajo los botones laterales

## Región (mapa)
- [ ] Fondo casi negro con estrellas lejanas que parpadean y paralaje
- [ ] Gas como niebla pixelada: color por metalicidad (azul gris → violeta → dorado), brillo por densidad
- [ ] Estrellas con halo y color por tipo; tamaño por radio actual
- [ ] Protoestrella (Comprimir sobre el vacío)
- [ ] Gigante roja que se hincha y enrojece
- [ ] Parpadeo blanco al fundir hierro
- [ ] Enana blanca
- [ ] Estrella de neutrones con haces de faro
- [ ] Agujero negro: disco negro con anillo brillante
- [ ] Enana marrón
- [ ] Anillo de selección dorado sobre el cuerpo elegido
- [ ] Civilizaciones: anillo de su color alrededor de cada estrella reclamada
- [ ] Civilizaciones: rutas de luz entre sus sistemas
- [ ] Estrellas múltiples: línea entre la pareja central
- [ ] Estrellas múltiples: órbita punteada de las de fuera
- [ ] Estrellas múltiples: puente de gas de la donante mientras se pasan gas
- [ ] Planetas como puntitos girando alrededor de su estrella
- [ ] Planetas errantes
- [ ] Símbolo del elemento efímero (Tc/Pm) parpadeando en la gigante roja
- [ ] Modo grilla: celdas (más clara cada 10)
- [ ] Modo grilla: rangos de RANGES semitransparentes; solo los de la estrella elegida
- [ ] Modo grilla: leyenda que enciende/apaga cada rango, con `*` en los que quedan dentro de la gravedad
- [ ] Vista previa de poder: pincel de gas / borrador
- [ ] Vista previa de poder: Comprimir
- [ ] Vista previa de poder: Empujar
- [ ] Vista previa de poder: Atraer
- [ ] Vista previa de poder: Órbita (con `orbitRanges`)
- [ ] Vista previa de poder: Sembrar elemento
- [ ] Vista previa de poder: GRB

### Efectos por evento (uno por módulo en EffectRegistry)
- [ ] `supernova`: onda expansiva, destello blanco, partículas por elemento, vibración
- [ ] `supernova_ia`
- [ ] `kilonova`: destello dorado
- [ ] `nebula`: nebulosa de colores (paleta normal y la de Flor cósmica)
- [ ] `black_hole_merge`: ondas y sacudida
- [ ] `merge`: dos estrellas en espiral, fogonazo, cáscara en anillo y la nueva hinchada que se encoge (en Pixi, onda); acreción y tragarse, un chorro
- [ ] `flare`: chispazo en el mapa
- [ ] `tidal_disruption`: desgarro junto al agujero negro
- [ ] `disk_formed`: disco de polvo que gira antes de condensarse
- [ ] `star_erased`
- [ ] `black_hole_evaporated`
- [ ] `planet_impact`
- [ ] `grb_fired`
- [ ] `star_born`
- [ ] `nova`
- [ ] `system_formed` / `system_grew`
- [ ] `runaway_star`
- [ ] `galactic_shield` / `galactic_ignite` / `galactic_planet` / `galactic_recycle` (anillo dorado, fase 8)
- [ ] `civ_seceded` (anillo rojo y blanco donde se independiza una parte de un imperio, fase 8)

## Sistema (Lupa)
- [ ] Estrella en el centro con el aspecto de su fase
- [ ] Órbitas circulares en escala logarítmica
- [ ] Zona templada (anillo verde)
- [ ] Línea de hielo punteada
- [ ] Planetas por tipo (los ocho) con radio `planetPx`
- [ ] Lunas y anillos
- [ ] Cinturones de asteroides
- [ ] Zoom con pellizco/rueda: órbitas más grandes y cuerpos que crecen más despacio
- [ ] Arrastre del panel con un dedo
- [ ] Datos de la estrella a la izquierda (la fase brilla al cambiar); tocarlos abre su ficha
- [ ] Datos del sistema; tocarlos abre la ficha de sistema
- [ ] Compañeras: pareja cerrada que baila en el centro
- [ ] Compañeras lejanas en la elipse del borde (tocables, llevan a su sistema)
- [ ] Órbitas prohibidas en rojo
- [ ] Marcas de vida: puntito verde, luces de civilización en la cara de noche, nave que orbita
- [ ] Leyenda de las marcas de vida
- [ ] Anillo rojo de alarma en un planeta al que le pasa algo malo
- [ ] Explosiones y halo verde de guerra nuclear
- [ ] Fogonazo: protuberancia, resplandor, onda hasta `radiusAU`, aviso «¡Fogonazo!»
- [ ] Cometa: cabeza, coma, dos colas lejos de la estrella, vapor al chocar
- [ ] Asteroide: roca que gira, color de su familia, estela, rojo al llegar, golpe
- [ ] Choque de planetas: viaje, destello y desenlace de cada resultado
- [ ] Arrastrar un planeta con Empujar a otra órbita
- [ ] Doble toque en un planeta entra en la superficie
- [ ] Ficha de sistema: estrellas, pareja, gas, novas, barra de Chandrasekhar, páginas

## Superficie
- [ ] Mapa 192 × 96 que da la vuelta en horizontal
- [ ] Zooms (2, 4, 8 y el nuevo de 16) y arrastre con Mover
- [ ] Biomas de data/surface.json
- [ ] Relieve en cuatro niveles (mar profundo, costa, llano, montaña)
- [ ] Mar teñido por los microbios y su brillo a ratos
- [ ] Ríos
- [ ] Volcán que brilla y humea
- [ ] Bosque
- [ ] Campos de cultivo
- [ ] Ciudades por etapa (de tienda a torres), bandera en la capital, ventanas de noche
- [ ] Caminos, con farolas desde la Electrónica
- [ ] Puertos con barco
- [ ] Peces
- [ ] Manadas
- [ ] Aves en V
- [ ] Ballenas con chorro
- [ ] Naves que despegan con llama
- [ ] Humo industrial y satélites
- [ ] Fronteras con el color de bandera
- [ ] Nubes que se desplazan (tenues con un pincel elegido)
- [ ] Estaciones: casquetes que crecen y menguan
- [ ] Día y noche: terminador que avanza y luces de ciudad
- [ ] Gigantes como bandas de nubes que se mueven
- [ ] Ruinas que arden y echan humo
- [ ] Mapa de antes fundiéndose con el nuevo
- [ ] Aviso con la entrada nueva de la historia; destello rojo y sacudida si es catástrofe
- [ ] Guerra nuclear: explosiones con hongo, cráteres que brillan, tono radiactivo
- [ ] Mapa marrón y sin plantas (`scorched`)
- [ ] Final: el planeta que desaparece se ve unos segundos antes de cerrar
- [ ] Globo: proyección ortográfica que gira, sombra de borde, noche
- [ ] Globo: tocar y pintar sobre la casilla bajo el dedo; media vuelta de borde a borde
- [ ] Cursor del pincel
- [ ] Globo de información al tocar (con retrato si es ciudad)
- [ ] Barra de pinceles con páginas, tamaños y candados
- [ ] Fila de personalidad del pincel Tribu
- [ ] Datos arriba a la izquierda: nombre, tipo, temperatura, mar, población animada
- [ ] Botones Vida, Historia, Atrás, zoom y Globo/Plano

## Interfaz y pantallas (Canvas 2D encima)
- [ ] Barra de tiempo: año, velocidades, pausa, botón de grilla
- [ ] Barra de poderes con pestañas, páginas, tamaño de pincel y candados
- [ ] Botones laterales: tabla periódica, logros, diario, partida nueva
- [ ] Ficha de estrella
- [ ] Ficha de planeta: pestaña Ficha (barras, casillas de elementos con globo, sembrados, mini mapa con noche y luces)
- [ ] Ficha de planeta: pestaña Historia con páginas
- [ ] Ficha de planeta: pestaña Vida (retratos, banderas, gráfica de población, páginas)
- [ ] Tabla periódica con filtro y ficha de elemento
- [ ] Logros con pestañas y ficha
- [ ] Diario con pestañas y «Nombres»; tocar una entrada lleva a su sitio
- [ ] Selector de elemento con páginas
- [ ] Medalla de logro
- [ ] Mensajes cortos encima de la barra
- [ ] Aviso de elementos descubiertos
- [ ] Aviso de nacimiento con retrato; avisos de colonias y éxodos
- [ ] Diálogo de nombre (HTML)
- [ ] Iconos 8 × 8, retratos 32 × 32 (y 16), banderas 8 × 8

## Gestos y teclas (no cambian)
- [ ] Un dedo arrastrando aplica el poder
- [ ] Toque corto sobre un cuerpo abre su ficha
- [ ] Toque en un cuerpo y luego en otro (Atraer, Órbita)
- [ ] Dos dedos: mover y zoom (en sistema, zoom de órbitas)
- [ ] Doble toque en estrella entra en su sistema
- [ ] Doble toque en planeta entra en su superficie
- [ ] Mover en la superficie gira el mapa o el globo
- [ ] Espacio, 1–9, `g`, `t`, `m`, Escape
- [ ] Botón Atrás del móvil
