# Patrones de gameplay y correcciones

Este archivo se carga en cada sesión (lo importa CLAUDE.md). Tiene dos partes: los patrones de
juego que el diseñador ya confirmó y el registro de correcciones. Cada entrada es corta y se puede
comprobar. Si una corrección se repite o vale para más de un caso, se convierte en patrón y se
borra del registro. El archivo no debe pasar de 150 líneas: al acercarse, se juntan las entradas
parecidas.

## Patrones de gameplay

- **Lo que cambia se ve.** Todo cambio de la simulación que afecte al jugador tiene un efecto
  visible (surfaceFx, planetAlarms, flareLayer o un aviso) y una entrada en la historia del planeta
  o en el diario. Un número que solo cambia en una ficha no basta.
- **Si algo no avanza, la ficha dice por qué.** Ejemplos: «atascada: falta X», «Bombardeo: quedan
  X M años». El jugador nunca tiene que adivinar por qué no aparece la vida o no sube la etapa.
- **Los efectos del dios corren en segundos reales, también en pausa** (choques, cometas,
  asteroides). Su resultado llega al terminar la animación, no al tocar.
- **Derivar antes que guardar.** Lo que sale del tiempo y la semilla (vida en la superficie,
  decoración, nubes) no se guarda. Solo se guardan las ediciones del jugador y lo que no se puede
  recalcular.
- **El azar nuevo usa su propia semilla** (hashSeed) para no mover el del mundo: añadir algo no
  cambia lo que pasaba en una partida con la misma semilla.
- **Los poderes y los pinceles reutilizan las funciones de la simulación**, nunca un camino
  propio: sembrar con el pincel es Sembrar vida, con sus mismas condiciones y su mismo logro.
- **Las civilizaciones se defienden según su etapa**, con umbrales en `life.abilities`, nunca con
  comprobaciones sueltas en el código.
- **Nada se salta las reglas de la vida ni los elementos.** Un poder adelanta o ayuda; no regala
  una etapa sin sus elementos.
- **Cada contenido nuevo es una entrada en una tabla** (estrategia registrada) y sus números van en
  `data/`.

## Registro de correcciones

Formato: `- AAAA-MM-DD · área · Lo que hice mal → Regla a seguir (cómo comprobarlo).`

(sin entradas todavía)
