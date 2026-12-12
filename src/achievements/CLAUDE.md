# Notas de src/achievements (logros, polvo de estrellas y tienda)

Se carga al trabajar en esta carpeta. Las normas generales están en el CLAUDE.md de la raíz.

- Logros declarativos en data/achievements.json (`when` en conditions.ts); tracker.ts los vigila y
  guarda por logro el año, el asterisco de leyes y el polvo (`dust`, con `dustFactor` del
  StateProvider; reglas en src/rules/stardust.ts).
- Tienda (shop.ts, GDD 11): `Shop` puro sobre `DustOwner` (el tracker). Lo pagado por algo que ya
  regala un logro no cuenta como gastado: la devolución sale sola. Artículos en data/shop.json
  (`reward` = el `requires` del poder o pincel); tests/shop.test.ts exige que todo lo que tiene
  candado se venda y que todo lo vendido tenga un logro que lo regale. En el juego: src/gameShop.ts.
- Títulos (titles.ts, GDD 11): umbrales en rules.json `titles` (`dust` ganado en total o
  `elements` en el universo). El mejor alcanzado va en el tracker (`title`, se guarda) y nunca baja;
  con `title` null (partida vieja) `climbTitle` apunta el de ahora sin aviso. En el juego:
  src/gameTitles.ts; la barra, render/ui/titleBar.ts.
- Condiciones (conditions.ts): un evento puede pedir `state` en ese momento ({"law:gravity":
  {"lte": 0.5}}; la clave de las de antes no cambia) y `distinct` cuenta valores distintos de un
  campo (guardados en TrackerState `distinct`). Estados en sim/counts.ts `stateOf`: `law:`,
  `law_held:`, `laws_altered`, `count:`. Los eventos que no salen de la simulación entran por
  `AchievementMode.extra` (src/gameAchievements.ts): `scenario_shared`, `scenario_opened`,
  `element_read`, `challenge_won` (`allBuiltin`).
- Misiones (missions.ts, GDD 11): `pickMissions` puro (evento → su categoría → el resto; menos
  polvo antes; sin ocultos). En el juego src/gameMissions.ts; botón y panel en
  render/ui/missionsPanel.ts.
- Categoría I, Mundos vivos (fase 9; pestaña en CATEGORY_NAMES, el ancho de las pestañas sale de
  `tabStep` para no pisar la Tienda a 384): los del clima miran `climate_changed` (`cause`,
  `stage`, `peak`), `runaway_greenhouse` (`hasCiv`) y `snowball_ended` (`life`); pruebas en
  tests/climateAchievements.test.ts.
- Logros de órbitas (D): valores `shortest_year_days` y `longest_year_years` (VALUES en
  sim/counts.ts, condición `state`) y recuentos `life_earth_years` y `resonant_pairs`, de
  sim/orbitCounts.ts. `countOf`/`stateOf` reciben las reglas (game.ts pasa las de la partida). Un
  tracker falso de prueba no debe devolver 0 para todo el estado: «año más corto ≤ 7» saltaría.
- Logros de la fase 10 (lunas y terraformación; tests/moonAchievements.test.ts): campos añadidos a
  eventos que ya salían para no necesitar código especial: `civ_born.planetType` (Pandora),
  `life_started.bigMoon` (Mareas), `civ_claimed.homeMoon` (Primer paso, en colonize y placeBase),
  `terraform_done.byCiv` (mundos terraformados por ella que quedan: Jardineros) y
  `terraform_helped.completes` (Manos a la obra). Europa = `moon_probed` con `hasLife`; Obra
  abandonada = `terraform_failed` con `abandoned` (algún paso hecho).
