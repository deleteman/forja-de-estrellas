# Notas de src/share (escenarios y códigos FE1-)

Se carga al trabajar en esta carpeta. Las normas generales están en el CLAUDE.md de la raíz.

- Escenarios y códigos FE1- (fase 6, src/share/): `scenarioFromWorld`/`worldFromScenario` puros en
  scenario.ts (gas en bloques de GAS_BLOCK × GAS_BLOCK con la media ×SCALE, cuerpos de
  SCENARIO_PHASES, solo las leyes cambiadas, elementos sin H ni He; planetas y vida no viajan);
  code.ts (`encodeScenario`, `decodeScenario` que nunca lanza: JSON → deflate-raw con
  CompressionStream → base64url, prefijo `FE1-`; `scenarioProblem` valida). menuActions.ts habla
  con el navegador (hoja de compartir, portapapeles, prompt para pegar).
