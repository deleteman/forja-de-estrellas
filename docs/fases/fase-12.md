# Fase 12 · Visitantes y avisos

**Objetivo:** que el espacio tenga sorpresas: visitantes raros y grandes que entran en la región desde fuera, avisan con tiempo, siguen una trayectoria visible y amenazan sistemas enteros, cada uno con su contramedida (docs/gdd/anexo1-06-visitantes.md). Unas 8 horas; si no cabe, se hace el enjambre entero y los demás visitantes pasan a la siguiente fase, porque son módulos de la misma tabla.

**Jugable cuando:** el aviso de un enjambre errante detiene el juego, se ve su trayectoria cruzando dos sistemas con vida, el dios aparta uno empujando su estrella, una civilización interestelar defiende el otro, el enjambre sale del mapa y los dos sistemas siguen vivos («Ni un rasguño»).

**Cómo encaja con lo que ya hay.** El modo caos (src/sim/chaos.ts) ya lanza estrellas errantes, agujeros vagabundos y cometas gigantes sin aviso; los visitantes son su versión rara, con aviso y con regla propia, y el caos sigue igual y se puede combinar. La ley Visitantes es un deslizador más en `SLIDERS` (src/rules/laws.ts) con sus textos en data/laws.json, y cuenta para el asterisco. Empujar sobre una estrella ya mueve su sistema entero (`moveSystems` en starSystems.ts); aquí solo se comprueba con pruebas y se le añaden el punto de posición original y la entrada en la historia. El magnetar no viene de fuera: es una variante de estrella de neutrones que nace en un destino de src/sim/fates/. Los avisos de la fase 9 y el de `confirm.ts` comparten la barra nueva.

**Tareas de programación**

- [ ] M · `data/threats.json` y la ley Visitantes (0 a 3, `laws.visitors`) con su deslizador y su texto en la pantalla de leyes; frecuencia por nivel, primer visitante nunca antes del año 3.000 millones, nunca dos a la vez salvo a nivel 3; con nivel 0, asterisco en los logros.
- [ ] M · Visitantes como cuerpos especiales en `src/sim/visitors/`, uno por módulo registrado en una tabla (`VISITORS`): enjambre, errante oscuro, nube oscura, estrella intrusa; el magnetar como variante de estrella de neutrones en `stars.json` con su estallido periódico en cono (`magnetar_flare`). Estado en `world.visitors`, guardado con versión nueva.
- [ ] M · Trayectorias, radios de efecto, daño por etapa de civilización, defensas (Espacial e Interestelar), evacuaciones (`civ_evacuated`) y lo que cada visitante deja (cinturón en `world.belts`, metales y agua en los planetas, gas en la rejilla, cuerpos capturados que se lleva, `visitor_captured_body`). El enfriamiento de la nube oscura y del enjambre usa el clima de la fase 9. Eventos `visitor_spawned`, `visitor_warning`, `visitor_hit`, `visitor_left`.
- [ ] M · Comportamientos especiales: el errante oscuro gira hacia el gas más denso a su alcance y se entretiene 200 millones de años con una estrella lanzada con Atraer; la nube oscura es gas comprimible (Comprimir enciende estrellas con su metalicidad); el magnetar gira con Empujar y su cono sigue el giro; Agujero negro en el camino del enjambre se lo traga.
- [ ] M · Barra de avisos ámbar arriba (icono, nombre, sistemas en peligro, cuenta atrás en millones de años): tocarla lleva la cámara al visitante, dibuja la trayectoria punteada con el cono de incertidumbre y resalta los sistemas; ajuste «Pausar al avisar» (`pauseOnWarning`, activo por defecto); radio de efecto como rango nuevo en src/render/ranges.ts para el modo grilla. El aviso de clima a +2 °C de la fase 9 pasa a esta barra. En los dos renders.
- [ ] M · Empujar sobre sistemas: pruebas de que un empujón sobre la estrella mueve el sistema entero con planetas y lunas intactos y uno contrario lo frena; punto gris de posición original en la ficha del sistema durante 1.000 millones de años (`system_moved`, `system_returned` al volver a menos de 2 celdas); entrada «el cielo cambió» en la historia de las civilizaciones Tribus o superiores del sistema.
- [ ] M · Nombres generados para los visitantes («el Enjambre de Korrak», sílabas en `threats.json`, generador puro de rules/names.ts) y su ficha en la pestaña Nombres (src/journal/named.ts); cuerpos capturados marcados como «perdidos en el espacio».
- [ ] M · Logros: Visitante (desbloquea el escenario Tormenta, con un visitante ya en camino, en cuanto existan los escenarios de la fase 6), Pastor de sombras, Apuntar la tormenta, Regalo del frío, Bala perdida, Mudanza estelar, Ni un rasguño, Demasiado tarde.
- [ ] M · Pruebas: frecuencia por nivel de ley en 10.000 años simulados con semilla; ningún visitante antes del año 3.000 millones ni dos a la vez por debajo del nivel 3; cada visitante cruza el mapa en el tiempo previsto y aplica su daño exacto por etapa; el errante oscuro gira hacia el gas; el cono del magnetar sigue su giro; un empujón sobre la estrella mueve el sistema entero con planetas y lunas intactos y uno contrario lo frena; el aviso salta con la antelación de `threats.json`; la ley a 0 pone el asterisco.
- [ ] E · Visitantes que recorren los trozos dormidos del universo grande y vuelven (depende de la fase 8).
- [ ] E · Sonido propio de cada aviso y del paso de cada visitante (con el sonido de la fase 7).

**Tareas del diseñador**

- [ ] Sprites de los cinco visitantes y del punto gris de posición original.
- [ ] Sílabas de nombres de visitantes y textos de los avisos (una frase por visitante, en el tono del juego).
- [ ] Decidir jugando si 300 millones de años de aviso son suficientes para reaccionar a ×100; medallas de los ocho logros.

**Peticiones de ejemplo para Claude Code**

> Lee el estado de docs/fases/fase-12.md y docs/gdd/anexo1-06-visitantes.md (y docs/gdd/08-poderes.md o 09-leyes.md solo si hace falta). Implementa el enjambre errante entero (aparición por la ley, aviso, trayectoria, daño por etapa, salida) con sus pruebas antes de tocar ningún otro visitante; el resto son módulos nuevos registrados en la misma tabla.

> Añade la barra de avisos ámbar con cuenta atrás, trayectoria y «Pausar al avisar», y mueve a ella el aviso de clima de la fase 9. Mantén cada archivo por debajo de 1.000 líneas.

**Hecho cuando** el hito se ve en el móvil (con el escenario Tormenta o con la ley a 3 para no esperar), una partida de la fase 11 carga igual, el diseñador consigue Visitante y Mudanza estelar, y las pruebas de visitantes y avisos pasan.

**Al terminar las tres fases:** el diseñador sube los umbrales de rango para el total de 272 puntos; se actualizan la sección 14 del GDD (fases) y la 16 (simplificaciones, con la tabla de la sección 9 del Anexo 1); y los 31 logros quedan en `achievements.json` con sus medallas.

## Estado y siguiente paso

Sin empezar.
