# Fase 6 · Leyes y retos

**Objetivo:** la capa de experimentación y de compartir: las leyes del universo como deslizadores, el editor de escenarios, los códigos `FE1-`, los retos con medallas, los rangos y las misiones en pantalla. Unas 8 horas.

**Jugable cuando:** el diseñador prepara un escenario, copia el código, se lo manda a un amigo por WhatsApp y el amigo lo abre en su móvil y juega el reto.

**Tareas de programación**

- [x] M · Las seis leyes de la sección 9 del GDD aplicadas en las reglas puras, siempre como multiplicadores leídos de `rules.laws`: gravedad divide la masa de ignición y la vida de las estrellas; fusión a 0 impide encender y a 2 duplica el brillo; ritmo de las estrellas multiplica la velocidad del ciclo; facilidad de la vida divide los tiempos de etapa (0 la desactiva); metalicidad inicial siembra el gas de partida; tamaño del mapa fija la rejilla al crear la partida (en la fase 8 esta ley pasa a elegir entre los tamaños de mundo por trozos, incluido el infinito).
- [x] M · Los cuatro interruptores (supernovas peligrosas, civilizaciones, desintegración, modo caos con un evento aleatorio cada 100 millones de años).
- [x] M · Pantalla de leyes con deslizadores e interruptores, cambiables en caliente, y el asterisco en los logros conseguidos con alguna ley fuera de su valor normal, salvo la categoría G.
- [ ] M · Modo editor: tiempo parado, todos los poderes disponibles, paleta de restos (enana blanca, estrella de neutrones, agujero negro) para colocar, elección de elementos ya descubiertos, título y descripción, botón Guardar.
- [x] M · Serialización `FE1-` en `src/share/`: estado a JSON compacto (gas en bloques de 4 × 4, cuerpos con dos decimales), compresión con `CompressionStream` (deflate) o `pako` donde no exista, base64url, prefijo de versión. Lectura tolerante: un código roto muestra un mensaje y no toca la partida en curso.
- [ ] M · (Hecho: hoja de compartir, portapapeles y pegar un código desde el menú; falta el QR, que necesita la dependencia `qrcode`, y escanear.) Compartir: copiar al portapapeles, hoja de compartir del móvil (`navigator.share`), código QR en pantalla con la librería `qrcode`, y pegar o escanear (`BarcodeDetector` donde exista, con la cámara) para abrir.
- [x] M · Menú principal básico, adelantado de la fase 7 (`src/render/screens/mainMenu.ts`): sale al abrir el juego y con el botón de arriba a la derecha del mapa; Continuar, Universo nuevo (tamaño del mapa, leyes de ahora), Retos (apagado hasta que existan), Abrir código y Compartir este universo. Las ranuras, ajustes, créditos y estadísticas siguen en la fase 7.
- [ ] M · Retos: objetivo con la misma forma `when` de los logros, restricciones (máximo de estrellas, sin cometas, modo caos obligatorio), tres tiempos de medalla; pantalla de retos con los cinco incluidos de la sección 12 del GDD y los importados.
- [ ] M · (Los umbrales viven en `data/` para que el diseñador los suba un 27 % cuando lleguen los 58 puntos del Anexo 1, fases 9 a 11: de 214 a 272.) Rangos por puntos con los umbrales de la sección 11 del GDD, desbloqueo «el logro o el rango, lo que llegue antes», barra de progreso, escenarios Guardería, Barrio del Sol, Cementerio y Fin de los tiempos.
- [ ] M · Misiones: las tres más cercanas elegidas por la categoría del último evento relevante, sin ocultos, con pista y condición al tocar.
- [ ] M · Logros G (6) y H (7).
- [ ] M · Pruebas: ida y vuelta de serialización (un estado codificado y decodificado es idéntico), código corrupto rechazado sin excepción, cada ley cambia la regla que debe (gravedad 2 reduce la ignición a 0,04), asterisco aplicado solo fuera de la categoría G, umbrales de rango.
- [ ] E · Exportar e importar la partida completa con el mismo formato (para cambiar de móvil).
- [ ] E · Galería local de escenarios guardados con miniatura.

**Tareas del diseñador**

- [ ] Diseñar y probar los cinco retos incluidos y al menos tres escenarios propios.
- [ ] Probar los códigos con dos amigos en móviles distintos y apuntar lo que no entienden.
- [ ] Escribir las descripciones de las leyes (una frase cada una, qué pasa si la subes o la bajas).
- [ ] Medallas G y H, y los iconos de rango.

**Peticiones de ejemplo para Claude Code**

> Lee docs/gdd/09-leyes.md y el estado de docs/fases/fase-06.md. Haz que todas las reglas puras lean los multiplicadores de rules.laws, con una prueba por ley que compruebe el efecto descrito en el plan. No cambies los valores por defecto.

> Lee docs/gdd/12-escenarios.md. Implementa src/share con la serialización FE1- (JSON compacto, deflate, base64url) y la lectura tolerante a errores, con una prueba de ida y vuelta y otra de código corrupto. Luego los botones de copiar, compartir y QR.

**Hecho cuando** un código generado en un móvil se abre en otro, los cinco retos se pueden completar, los rangos suben con los puntos, y las pruebas de leyes y serialización pasan.

## Estado y siguiente paso

*Actualizado el 9 de noviembre de 2026.*

- **Hecho:** las seis leyes y los cuatro interruptores (src/rules/laws.ts, src/sim/laws.ts), la pantalla de leyes con su panel de explicación (lawsScreen.ts, data/laws.json), el asterisco, el modo caos (src/sim/chaos.ts), los códigos FE1- (src/share/) y el menú principal básico (mainMenu.ts). Pruebas en tests/laws, lawsScreen, chaos, share y mainMenu.
- **Sin commit:** todo lo anterior está en la rama `fase-6` sin confirmar; conviene hacer el commit antes de seguir.
- **Falta (M):** modo editor; QR y escaneo en Compartir; retos; rangos, con los umbrales en `data/` pensando en los 272 puntos del Anexo 1; misiones; logros G y H; las pruebas de retos y rangos.
- **Decisión abierta:** el QR necesita la dependencia `qrcode` (pedir confirmación antes de añadirla).
- **Siguiente tarea:** el modo editor, porque los escenarios incluidos (Guardería, Barrio del Sol, Cementerio, Fin de los tiempos) y los cinco retos se preparan con él.
