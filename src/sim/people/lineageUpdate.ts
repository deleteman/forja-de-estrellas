// Linajes en la simulación (fase 11, hito 8): en cada fotograma (game.ts, con el año del reloj,
// world.year + los años pendientes) mira los notables. Quien murió (le pasó su generación o murió
// antes de tiempo) va al diario una vez (`notable_died`, con si su linaje sigue) aunque su pueblo
// no esté a la vista: su sitio lleva su reloj (`Notable.life`). Luego rehace lo que los linajes
// vivos empujan a cada civilización (`civ.lean`) y, si cambia hacia dónde empujan más, lo cuenta
// (`civ_leaned`). Cuando el linaje de un notable muerto llega a `lineage.lastedAt` generaciones,
// lo cuenta una vez (`lineage_lasted`, logro Linaje). No dibuja nada.
import type { Rules } from '../../rules/config';
import { lifeAt } from '../../rules/lifespan';
import { findPlanet, planetName } from '../planets';
import { emit, type World } from '../state';
import { civLeans, lineageOf, livingLines, topLean } from './lineage';

export function updateLineages(world: World, rules: Rules, year: number): void {
  const lr = rules.surface.people.lineage;
  const adult = rules.surface.people.adultAge;
  for (const n of world.notables) {
    if (n.ended || !n.life) continue;
    const early = n.died !== undefined;
    if (!early && lifeAt(n.life, year, adult).gen <= n.gen) continue;
    n.ended = true;
    // Quien viene detrás en su sitio: su heredera (murió antes de tiempo) o la generación siguiente.
    const next = early
      ? lineageOf(world.notables, n, n.gen, (n.heir ?? 0) + 1, lr)
      : lineageOf(world.notables, n, n.gen + 1, 0, lr);
    const own = lineageOf(world.notables, n, n.gen, n.heir ?? 0, lr);
    const planet = findPlanet(world, n.planetId);
    emit(world, {
      type: 'notable_died',
      name: n.name,
      planetId: n.planetId,
      planet: planet ? planetName(planet) : '',
      civId: n.civId ?? null,
      early,
      heirs: next !== null,
      // Lo último de su historia, para que el diario la recuerde por algo.
      story: storyOf(n.history[n.history.length - 1]?.text),
      founder: own?.founder ?? n.name,
      generations: own?.generations ?? 0,
    });
  }
  // Linajes que llegan a `lastedAt` generaciones (logro Linaje), una vez por notable muerto: el
  // último de su sitio, con descendientes que aún heredan algo.
  for (const n of world.notables) {
    if (!n.ended || n.lasted || !n.life) continue;
    const gen = lifeAt(n.life, year, adult).gen;
    if (gen <= n.gen) continue;
    const line = lineageOf(world.notables, n, gen, 0, lr);
    if (!line || line.parent !== n || line.generations < lr.lastedAt) continue;
    n.lasted = true;
    const planet = findPlanet(world, n.planetId);
    emit(world, {
      type: 'lineage_lasted',
      founder: line.founder,
      generations: line.generations,
      planetId: n.planetId,
      planet: planet ? planetName(planet) : '',
    });
  }
  const leans = civLeans(livingLines(world.notables, year, rules), rules);
  for (const civ of world.civs) {
    const lean = leans.get(civ.id);
    if (lean) civ.lean = lean;
    else delete civ.lean;
    const top = topLean(lean, rules);
    if (top === (civ.leanTop ?? null)) continue;
    if (top === null) {
      delete civ.leanTop;
      continue;
    }
    civ.leanTop = top;
    emit(world, {
      type: 'civ_leaned',
      civId: civ.id,
      name: civ.name,
      personality: top,
      planetId: civ.homeId,
    });
  }
}

/** La última línea de una historia, en minúscula, para ir dentro de otra frase. */
export function storyOf(text: string | undefined): string {
  if (!text) return 'sin nada que contar';
  return text.charAt(0).toLowerCase() + text.slice(1);
}
