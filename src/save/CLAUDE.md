# Notas de src/save (guardado)

Se carga al trabajar en esta carpeta. Las normas generales están en el CLAUDE.md de la raíz.

- Guardado: src/save/ (formato versionado, SAVE_VERSION; si cambia, añadir una migración).
- Historia de SAVE_VERSION: 9 estrellas múltiples, 11 cometas y asteroides, 12 superficie a
  192 × 96, 13 razas, 14 leyes del universo, 15 gas por trozos (fase 8: save/gasSave.ts, solo los
  trozos con algo, Float32 exactos; `infinite`; semillas por cellKey; la migración convierte la
  rejilla plana y rehace la ley de tamaño desde cols × rows). El clima de la fase 9 no la subió (campos
  opcionales). 16: lunas como cuerpos (fase 10): la migración convierte `planet.moons` (número) en
  `world.moons` con la semilla de la partida (las grandes, por la historia `impact`/`moon`) y
  `settleLoadedMoons` les pone el tipo al cargar.
  Terraformación (fase 10) tampoco la subió: `terraforms` y `terraformSeq` son opcionales.
  17: notables (fase 11, hito 5): `world.notables`, la gente de la superficie que el jugador cambió;
  la migración 16 → 17 los pone vacíos.
