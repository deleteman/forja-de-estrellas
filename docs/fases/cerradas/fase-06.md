# Fase 6 · Leyes y retos

**Objetivo:** la capa de experimentación y de compartir: las leyes del universo como deslizadores, el editor de escenarios, los códigos `FE1-`, los retos con medallas, los rangos y las misiones en pantalla. Unas 8 horas.

**Jugable cuando:** el diseñador prepara un escenario, copia el código, se lo manda a un amigo por WhatsApp y el amigo lo abre en su móvil y juega el reto.

**Tareas de programación**

- [x] M · Las seis leyes de la sección 9 del GDD aplicadas en las reglas puras, siempre como multiplicadores leídos de `rules.laws`: gravedad divide la masa de ignición y la vida de las estrellas; fusión a 0 impide encender y a 2 duplica el brillo; ritmo de las estrellas multiplica la velocidad del ciclo; facilidad de la vida divide los tiempos de etapa (0 la desactiva); metalicidad inicial siembra el gas de partida; tamaño del mapa fija la rejilla al crear la partida (en la fase 8 esta ley pasa a elegir entre los tamaños de mundo por trozos, incluido el infinito).
- [x] M · Los cuatro interruptores (supernovas peligrosas, civilizaciones, desintegración, modo caos con un evento aleatorio cada 100 millones de años).
- [x] M · Pantalla de leyes con deslizadores e interruptores, cambiables en caliente, y el asterisco en los logros conseguidos con alguna ley fuera de su valor normal, salvo la categoría G.
- [x] M · Modo editor: tiempo parado, todos los poderes disponibles, paleta de restos (enana blanca, estrella de neutrones, agujero negro) para colocar, elección de elementos ya descubiertos, título y descripción, botón Guardar.
- [x] M · Serialización `FE1-` en `src/share/`: estado a JSON compacto (gas en bloques de 4 × 4, cuerpos con dos decimales), compresión con `CompressionStream` (deflate) o `pako` donde no exista, base64url, prefijo de versión. Lectura tolerante: un código roto muestra un mensaje y no toca la partida en curso.
- [x] M · (11 nov: el código de texto se sustituye por el QR, por decisión del diseñador; dependencias `qrcode` y `jsqr` autorizadas.) Compartir: copiar al portapapeles, hoja de compartir del móvil (`navigator.share`), código QR en pantalla con la librería `qrcode`, y pegar o escanear (`BarcodeDetector` donde exista, con la cámara) para abrir.
- [x] M · Menú principal básico, adelantado de la fase 7 (`src/render/screens/mainMenu.ts`): sale al abrir el juego y con el botón de arriba a la derecha del mapa; Continuar, Universo nuevo (tamaño del mapa, leyes de ahora), Retos (apagado hasta que existan), Abrir código y Compartir este universo. Las ranuras, ajustes, créditos y estadísticas siguen en la fase 7.
- [x] M · (Fijar el reto desde el editor y los importados en la lista pasan a la fase 7.) Retos: objetivo con la misma forma `when` de los logros, restricciones (máximo de estrellas, sin cometas, modo caos obligatorio), tres tiempos de medalla; pantalla de retos con los cinco incluidos de la sección 12 del GDD y los importados.
- [x] M · Polvo de estrellas (sección 11 del GDD, rediseñada el 9 de noviembre): cada logro da sus puntos como polvo, una vez, con el porcentaje de las leyes al conseguirlo (pesos y mínimo en `data/`, redondeo hacia arriba, nunca menos de 1; la categoría G siempre entero). Polvo inicial para las partidas guardadas. Aviso «+N polvo» en la medalla.
- [x] M · Indicador «Polvo por logro: N %» en la pantalla de leyes, en directo, con la marca de las leyes que lo bajan.
- [x] M · Tienda del dios (hecha sin los extras, que aún no existen: se añaden a data/shop.json cuando estén): pantalla con los 13 poderes con candado, los pinceles de vida de la superficie (Microbios, Animales, Tribu, que dejan de ser gratis; cada uno con su logro que lo regala) y los extras (paleta, cursor, escenarios Cementerio y Fin de los tiempos), precios en `data/shop.json`, «o gratis con «logro»», compra para siempre en todos los universos y devolución al conseguir el logro que lo regalaba. Las restricciones de un reto mandan sobre lo comprado.
- [x] M · Títulos por polvo ganado en total (umbrales en `data/`, reescalados a 202 puntos), barra en logros y tienda, aviso al subir. Escenarios Guardería y Barrio del Sol (libres) y Cementerio y Fin de los tiempos (tienda).
- [x] M · Misiones: las tres más cercanas elegidas por la categoría del último evento relevante, sin ocultos, con pista y condición al tocar.
- [x] M · Logros G (6) y H (7).
- [x] M · Pruebas (polvo con leyes, compra, devolución, títulos): ida y vuelta de serialización (un estado codificado y decodificado es idéntico), código corrupto rechazado sin excepción, cada ley cambia la regla que debe (gravedad 2 reduce la ignición a 0,04), asterisco aplicado solo fuera de la categoría G, porcentaje de polvo por ley, compra y devolución, umbrales de título.
- [x] M · (13 nov, pedido del diseñador.) Duración de la órbita: años = √(UA³ / masa de la estrella), con sus números en `rules.json`; línea «Año: 0,6 años terrestres (220 días)» en la ficha del planeta y la animación de la vista de sistema con la masa de la estrella (alrededor de una enana roja se gira más despacio a la misma distancia). Logro con lección para un año muy corto, si el diseñador lo quiere.
- [ ] E · Exportar e importar la partida completa con el mismo formato (para cambiar de móvil).
- [ ] E · Galería local de escenarios guardados con miniatura.

**Tareas del diseñador**

- [ ] Diseñar y probar los cinco retos incluidos y al menos tres escenarios propios.
- [ ] Probar los códigos con dos amigos en móviles distintos y apuntar lo que no entienden.
- [ ] Escribir las descripciones de las leyes (una frase cada una, qué pasa si la subes o la bajas).
- [ ] Medallas G y H, los iconos de título y los precios de la tienda (`data/shop.json`).

**Peticiones de ejemplo para Claude Code**

> Lee docs/gdd/09-leyes.md y el estado de docs/fases/fase-06.md. Haz que todas las reglas puras lean los multiplicadores de rules.laws, con una prueba por ley que compruebe el efecto descrito en el plan. No cambies los valores por defecto.

> Lee docs/gdd/12-escenarios.md. Implementa src/share con la serialización FE1- (JSON compacto, deflate, base64url) y la lectura tolerante a errores, con una prueba de ida y vuelta y otra de código corrupto. Luego los botones de copiar, compartir y QR.

**Hecho cuando** un código generado en un móvil se abre en otro, los cinco retos se pueden completar, se compra en la tienda con el polvo y los títulos suben con lo ganado, y las pruebas de leyes y serialización pasan.

## Estado y siguiente paso

*Cerrada el 13 de noviembre de 2026.*

- **Hecho:** todas las tareas M (leyes, caos, códigos FE2- y QR, menú, editor con taller, polvo, tienda, títulos, retos, misiones, logros G y H y de órbitas, escenarios con planetas y vida, los cuatro escenarios incluidos, duración de la órbita, escenarios sin logros, Compartir en la APK). Detalle de cada módulo en los CLAUDE.md de src/achievements, src/share, src/sim, src/rules y src/render.
- **Fuera de la fase (decisión del diseñador):** las dos E (exportar la partida completa, galería de escenarios). Fijar el reto desde el editor y los retos de códigos en la lista pasaron a la fase 7.
- **Tareas del diseñador sin hacer:** pasan a la lista de la fase 8 (escenarios propios, prueba con amigos, frases de las leyes, medallas e iconos).
- **Por probar en el móvil (si falla, se arregla como bug en la fase 8):** cámara y foto en Android, iPhone y la APK; Compartir y Guardar imagen en la APK; el taller del editor; los cuatro escenarios; el año en la ficha.
