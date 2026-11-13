# Notas de src/share (escenarios y códigos FE1-)

Se carga al trabajar en esta carpeta. Las normas generales están en el CLAUDE.md de la raíz.

- Escenarios y códigos FE1- (fase 6, src/share/): `scenarioFromWorld`/`worldFromScenario` puros en
  scenario.ts (gas en bloques de GAS_BLOCK × GAS_BLOCK con la media ×SCALE, cuerpos de
  SCENARIO_PHASES, solo las leyes cambiadas, elementos sin H ni He; planetas y vida, ver abajo);
  code.ts (`encodeScenario`, `decodeScenario` que nunca lanza: JSON → deflate-raw con
  CompressionStream → base64url, prefijo `FE1-`; `scenarioProblem` valida). menuActions.ts habla
  con el navegador (hoja de compartir, portapapeles, prompt para pegar).
- Modo editor: `EditorSession` en editor.ts (título y descripción de una línea, `save` hace el código
  y enseña su QR). Lo que se coloca está en src/sim/editor.ts; game.ts bloquea el tiempo,
  quita los candados (`isLocked`) y no pasa eventos al tracker mientras `editor.active`.
- Códigos FE2- (los de ahora): packed.ts (puro: [largo JSON][JSON sin gas][un byte por bloque y
  capa, escala logarítmica GAS_MIN..GAS_MAX], base44 sin espacio para el modo alfanumérico del QR);
  `encodeScenario` agrupa el gas (GAS_GROUPING) hasta QR_MAX_CHARS. FE1- solo se lee
  (`encodeOldScenario` para pruebas). Se comparten como QR: `CodeUi.show(code, title)` y `ask()`
  los da render/ui/codeDialog.ts (QR con Compartir/Guardar imagen; leer con cámara, foto o pegar
  un FE1-; nunca window.prompt). `decodeScenario` busca el `FE\d+-` dentro del texto y dice
  «llegó cortado» si trae «…».
- Planetas en los escenarios: `pl` en cada cuerpo (planetToScenario; barras en milésimas, etapa de
  la vida). Al abrir: con `pl`, `addPlanet` + `restoreLife` (sim/scenarioLife.ts); sin `pl`, una
  estrella viva forma los suyos ya (startDisk + formPlanets). Se vacían `pending` y `journal`: abrir
  no da logros.
- Retos (GDD 12): src/share/challenge.ts puro (restricciones = tabla LIMITS con text/locks/broken;
  `startRun`, `challengeEvent` cuenta estrellas por nube y las hojas del objetivo, `checkRun`
  gana/falla por restricción, cambio de ley o tiempo; `challengeProblem` lo usa scenarioProblem).
  Incluidos en data/scenarios.json (src/share/included.ts, `id` + escenario + `challenge`). En el
  juego: src/gameChallenge.ts (`ChallengeMode`); se guarda `challenges` {best, run}. Un código con
  reto empieza con él (`MenuHost.replaceWorld(world, q, from)`), medallas con `code:<nombre>`.
- Taller del editor (share/workshop.ts, localStorage aparte de la partida): `edit` (el diseño) o
  `test` (Probar: el diseño desde el principio). Al arrancar con taller, game.ts abre
  `worldFromScenario(design)` en lugar de la partida, sin su diario, nombres ni reto en marcha; el
  guardado solo pone en la partida el progreso (`progressInto`). Cambiar de modo recarga
  (`GameSaver.reload`). Flujo en src/gameEditor.ts (`enter`, `persist`, `test`, `backToEditor`,
  `exit`); un universo nuevo (`replaceWorld`) borra el taller.
- Escenarios incluidos (GDD 12): las entradas de data/scenarios.json sin `challenge`
  (`includedScenarios`); `requires` es la recompensa de la tienda que piden (`scenarioForReward`).
  `scenarioChoices(lockText)` da la fila de Universo nuevo (render/screens/mainMenu.ts) y
  `Game.newScenario(id)` lo abre con `replaceWorld`. Se generaron con las funciones de la
  simulación (gas con addGasAt, restos con addStar, vida con restoreLife) y scenarioFromWorld;
  tests/includedScenarios.test.ts comprueba que cada uno es lo que dice. Que el QR no pase de la
  versión 22 (tests/qr.test.ts): los planetas sin vida y el gas en todo el mapa son lo que más ocupa.
- Los escenarios no dan logros: worldFromScenario pone `world.fromScenario = true` (incluidos,
  códigos y retos); ver src/sim/CLAUDE.md y src/gameAchievements.ts (`worldEarnsAwards`).
