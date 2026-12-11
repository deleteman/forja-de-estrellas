# 13. Controles, interfaz, estilo visual y sonido

El juego se juega con un dedo en un móvil en horizontal, con la misma disposición que WorldBox para que el diseñador se sienta en casa desde el primer minuto.

**Controles táctiles**

| Gesto | Qué hace |
| --- | --- |
| Un dedo arrastrando | Aplica el poder seleccionado (pintar gas, comprimir, empujar en la dirección del arrastre) |
| Toque corto sobre un cuerpo | Abre su ficha |
| Toque en un cuerpo y luego en otro | Con Atraer u Órbita, elige la pareja |
| Dos dedos | Mover el mapa y hacer zoom; en la vista de sistema, zoom de las órbitas |
| Doble toque en una estrella | Entra con la Lupa en su sistema |
| Doble toque en un planeta (en su sistema) | Entra en su superficie |
| Un dedo en la superficie, con Mover | Gira el mapa o el globo; arrastrar de borde a borde del globo da media vuelta |
| Teclado (en el ordenador) | Espacio pausa, `g` enciende el modo grilla, Escape cierra |
| Botón Atrás del móvil | Sale de la superficie o del sistema, o cierra la ficha, nunca cierra el juego sin preguntar |

**Pantalla de título (elegida el 11 dic, maqueta B «La forja», docs/maquetas/titulo/B-la-forja.png).** A la izquierda, una estrella naranja grande con la superficie granulada que hierve despacio y que de vez en cuando suelta un fogonazo, igual que las estrellas de la vista de sistema. A la derecha, el título «Forja de Estrellas» en dos líneas doradas y debajo la columna de botones. El fondo es una nebulosa cálida con estrellas en capas que se mueven un poco, a distinta velocidad cada capa (parallax). La versión va arriba a la derecha. Las otras páginas del menú (Universo nuevo, cambios) usan el mismo fondo, tapado por el panel. Las maquetas A, C y D quedan descartadas.

**Disposición de la pantalla.** Abajo, la barra de poderes con pestañas por categoría y el poder activo resaltado. Arriba a la izquierda, el año del universo, los controles de tiempo y el botón del modo grilla. Arriba a la derecha, las tres misiones (fase 6). En el lateral derecho, los botones de tabla periódica, logros, diario y partida nueva (las leyes llegarán con la fase 6), y debajo la versión del juego. El mapa ocupa todo lo demás y nunca lo tapa un menú mientras el tiempo corre.

**Modo grilla.** Dibuja las celdas del mapa y los alcances de las reglas alrededor de cada cuerpo: la gravedad plena y dónde se apaga, la panspermia, la expansión interestelar, el peligro de supernova, la captura en pareja y la pareja cerrada que se pasa gas. Una leyenda enciende o apaga cada uno y marca con `*` los que quedan dentro de la gravedad. Con una estrella elegida, solo se ven los suyos.

**Vista geopolítica (14 de noviembre de 2026).** Es un velo de colores sobre el mapa que enseña quién domina cada zona. Cada sistema de una civilización tiene una fuerza: la población de sus planetas más un extra por cada planeta colonizado o conquistado. Esa fuerza le da un círculo de influencia, más grande cuanto mayor es la fuerza y más aún en las etapas altas. Cada punto del mapa toma el color de la bandera con más influencia, así que las fronteras salen curvas, como en un mapa de países. Donde dos tienen una fuerza parecida, la zona sale rayada con los dos colores, y si están en guerra, con un parpadeo suave. Se enciende sola al alejarse mucho con el zoom y también se puede encender como una capa más del modo grilla. No añade ningún botón al mapa. Se calcula del estado, sin guardar nada, y se recalcula solo cuando cambia algo de una civilización (colonia, guerra, etapa o población). Números provisionales en `rules.json` (`geo`, 14 nov 2026): radio base de 8 celdas, +4 por etapa desde Espacial y +1 por punto de fuerza; fuerza = 1 punto por tener el sistema + logaritmo de la población + 1 punto por planeta; toda la zona que comparten dos sale disputada cuando la segunda tiene al menos el 80 % de la fuerza de la primera (con la propuesta de 4 celdas las zonas casi no se veían al alejarse, y comparando la influencia punto a punto lo disputado era una línea).

**En la superficie.** Arriba a la izquierda, el nombre del planeta, su tipo, temperatura, mar y población. En la columna izquierda, Vida, Historia y Atrás; junto a Atrás, el zoom y Globo/Plano. Abajo, la barra de pinceles.

**Estilo visual.** Pixel art sobre fondo casi negro con un leve ruido de estrellas lejanas. El gas se dibuja como niebla pixelada cuyo color va del azul grisaceo (hidrógeno puro) al violeta y al dorado según la metalicidad, para que la riqueza del gas se vea sin abrir ninguna ficha. Las estrellas son círculos con halo cuyo color sigue la escala real de temperatura: granate, rojo, naranja, amarillo, blanco, azul, de menos a más masa. Las supernovas son el momento de lucirse: onda expansiva, destello blanco de un fotograma, partículas de colores por elemento (hierro gris, oro dorado) y vibración del móvil. La kilonova es dorada; el agujero negro, un disco negro con un anillo brillante que distorsiona el gas alrededor. Las civilizaciones son puntitos de luz en la cara nocturna del planeta y, en la vista de región, un pequeño anillo de color alrededor de su estrella. El texto usa una fuente pixel propia de 3 × 5.

**Sonido.** Un zumbido grave y continuo de fondo que sube de tono con la velocidad del tiempo. Encender una estrella hace un «whoomp» sordo; la supernova, un trueno largo con cola; la kilonova, una campanada; un elemento nuevo, un tintineo corto; una civilización que sube de etapa, tres notas ascendentes. Todo apagable por separado (música, efectos, vibración), y los efectos nunca tapan la campana de logro.
