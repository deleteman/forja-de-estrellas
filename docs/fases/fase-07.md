# Fase 7 · Pulido

**Objetivo:** que el juego se sienta terminado: sonido completo, rendimiento estable en móviles modestos, pantalla de inicio, ranuras de guardado y, si apetece, un APK de Android. Unas 6 horas, más lo que el diseñador quiera invertir en arte y sonido.

**Jugable cuando:** el juego instalado desde la pantalla de inicio va fluido con 100 cuerpos y 20 civilizaciones en el móvil del diseñador, con sonido, vibración y menú de inicio.

**Tareas de programación**

- [ ] M · Perfilado con las herramientas del navegador en el móvil (depuración remota por USB): medir el coste de gas, gravedad, render y partículas a ×1.000 con 100 cuerpos. Objetivo: 60 fotogramas por segundo; si no llega, reducir pasos por fotograma antes que tirones.
- [ ] M · Optimizaciones solo donde el perfil lo pida: rejilla espacial para colisiones, `OffscreenCanvas` para el gas, menos partículas en gama baja (detección por fotogramas medidos en los primeros segundos).
- [ ] M · Sonido completo según la sección 13 del GDD: zumbido de fondo que sube con la velocidad, ignición, supernova, kilonova, elemento nuevo, subida de etapa, campana de logro. Ajustes separados de música, efectos y vibración.
- [ ] M · Pantalla de inicio: continuar, nueva partida (con escenario y leyes), tres ranuras de guardado con fecha y año del universo, retos, ajustes, créditos con el nombre del diseñador.
- [ ] M · (Movido de la fase 6.) Fijar un reto desde el editor: botón Reto en la barra del editor con el objetivo (de una lista de logros), las restricciones de `LIMITS` (src/share/challenge.ts) y los tres tiempos; el código FE1- lo lleva y quien lo abre empieza con él.
- [ ] M · (Movido de la fase 6.) Retos de códigos en la pantalla de retos: los que se abrieron con un código se recuerdan (nombre y código) y salen en la lista con su mejor medalla (`code:<nombre>` en `challenges.best`), con Reintentar.
- [ ] M · Icono final, pantalla de carga con el nombre del juego y versión; comprobar la instalación desde cero en Android (Chrome) y en iPhone (Safari).
- [ ] M · Repaso de accesibilidad básica: botones de al menos 44 píxeles, textos legibles en pantallas pequeñas, modo de color alternativo para las familias de elementos.
- [ ] M · Pruebas: la suite completa en verde, más una prueba de rendimiento que simula 10.000 pasos con 100 cuerpos y falla si tarda más de un umbral.
- [ ] E · APK con Capacitor: `npm i @capacitor/core @capacitor/cli @capacitor/android`, `npx cap init`, `npx cap add android`, `npm run build && npx cap sync`, abrir en Android Studio y ejecutar con el móvil conectado por USB y la depuración activada. El APK generado se puede pasar por WhatsApp o cable.
- [ ] E · Estadísticas de partida en la pantalla de inicio: estrellas encendidas, supernovas, elementos, civilizaciones, años jugados.
- [ ] E · Modo foto: ocultar la interfaz y guardar una captura del universo.

**Tareas del diseñador**

- [ ] Elegir o grabar los sonidos (hay bibliotecas libres como Freesound; también sirve grabar cosas de casa y bajarles el tono).
- [ ] Revisar todas las fichas y textos de logros con ojos de jugador: que se entiendan sin ayuda.
- [ ] Pulir las medallas que quedaron provisionales y el icono final.
- [ ] Probar el juego con tres amigos en móviles distintos y anotar dónde se atascan.

**Peticiones de ejemplo para Claude Code**

> Lee el estado de docs/fases/fase-07.md. Mide el coste por paso de la simulación con 100 cuerpos y 20 civilizaciones a ×1.000 y propón las tres optimizaciones con más efecto antes de tocar nada. Después implementa solo la primera y vuelve a medir.

> Añade la pantalla de inicio con tres ranuras de guardado, nueva partida con escenario y leyes, y la pantalla de ajustes de sonido y vibración. Mantén cada archivo por debajo de 1.000 líneas y añade pruebas del guardado y carga en ranuras.

**Hecho cuando** el diseñador juega media hora seguida sin tirones ni errores en su móvil, la instalación desde cero funciona en Android y en iPhone, y la suite completa, incluida la prueba de rendimiento, pasa.

## Estado y siguiente paso

Sin empezar.
