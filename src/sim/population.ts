// La población de un planeta vista desde la simulación (fase 5). Con la capa de vida de la
// superficie (la que se dibuja) cuenta lo que se ve: ciudades puestas, casillas verdes y mar
// teñido. Sin ella (planetas que nadie mira, muestras de la gráfica) la estima con lo mismo de lo
// que sale esa capa: ciudades de cada etapa y la fracción de mar y tierra cubiertas.
import { moonSurfaceSize } from '../rules/moonSurfaces/registry';
import type { Rules } from '../rules/config';
import { stageIndex } from '../rules/life';
import {
  addSample,
  planetPopulation,
  type PeoplePopulation,
  type Population,
  type PopulationInput,
} from '../rules/population';
import { popFactor } from '../rules/planetSizes';
import { seaFractionForWater } from '../rules/surface';
import { categoryOf } from './planetSize';
import { populationLossFactor } from './populationLoss';
import type { LifeLayer } from '../rules/surfaceLife';
import { civPlanets, findCiv, type Civ } from './civ';
import { lifeBodies, thresholdClimateC, type Planet } from './planets';
import type { World } from './state';
import { civProgress, surfaceLifeInput } from './surface';

/** Lo que cuenta la población: de la capa de vida si se tiene, si no, estimado. */
export function populationInputOf(
  world: World,
  rules: Rules,
  p: Planet,
  layer?: Pick<LifeLayer, 'cities' | 'growth' | 'microbes'>,
): PopulationInput {
  const life = surfaceLifeInput(world, rules, p);
  const civFrom = stageIndex(rules.life.civFrom, rules);
  const placed = new Map<number, number>();
  if (layer) for (const c of layer.cities) placed.set(c.civId, (placed.get(c.civId) ?? 0) + 1);
  const peoples: PeoplePopulation[] = life.peoples.flatMap((pp) => {
    const civ = findCiv(world, pp.civId);
    if (!civ) return [];
    return [
      {
        civId: civ.id,
        rel: civ.stage - civFrom,
        progress: civProgress(civ, rules),
        cities: layer ? (placed.get(civ.id) ?? 0) : pp.cities,
      },
    ];
  });
  // El tamaño del planeta y lo que le quita población ahora (clima, supervolcán).
  const density = popFactor(categoryOf(p, rules)) * populationLossFactor(world, p);
  if (layer) {
    let complexTiles = 0;
    let microbeTiles = 0;
    for (let k = 0; k < layer.growth.length; k++) {
      if (layer.growth[k]! >= 0) complexTiles++;
      if (layer.microbes[k]) microbeTiles++;
    }
    return { peoples, complexTiles, microbeTiles, density };
  }
  const { cols, rows } = p.moon ? moonSurfaceSize() : rules.surface;
  const tiles = cols * rows;
  const sea = seaFractionForWater(p.bars.water, rules.surface);
  return {
    peoples,
    complexTiles: life.complex * tiles * (1 - sea),
    microbeTiles: life.microbes * tiles * sea,
    density,
  };
}

export function populationOf(
  world: World,
  rules: Rules,
  p: Planet,
  layer?: Pick<LifeLayer, 'cities' | 'growth' | 'microbes'>,
): Population {
  return planetPopulation(populationInputOf(world, rules, p, layer), rules);
}

/** Población inteligente de la civilización sumando todos sus planetas (estimada). */
export function civPopulation(world: World, rules: Rules, civ: Civ): number {
  let total = 0;
  for (const p of civPlanets(world, civ)) total += populationOf(world, rules, p).byCiv[civ.id] ?? 0;
  return total;
}

/**
 * En cada comprobación de la vida: una muestra para las gráficas de cada planeta (población y
 * clima, el de la línea «Clima» de la ficha, redondeado a una décima). Con vida, siempre; sin
 * ella, desde que su clima se mueve de 0 (la gráfica de clima sale también sin vida).
 */
export function samplePopulations(world: World, rules: Rules): void {
  for (const p of lifeBodies(world)) {
    const climate = Math.round(thresholdClimateC(p) * 10) / 10;
    if (!p.life && !p.stats && climate === 0) continue;
    const pop = p.life ? populationOf(world, rules, p) : null;
    const fresh = !p.stats;
    p.stats = addSample(
      p.stats,
      [world.year, pop?.intelligent ?? 0, pop?.animals ?? 0, climate],
      rules.life.checkYears,
      rules,
    );
    if (p.life) delete p.stats.lived;
    else if (fresh) p.stats.lived = false;
  }
}

/** ¿Ha tenido vida alguna vez? (las estadísticas que solo apuntan el clima, no). */
export function hasLived(p: Pick<Planet, 'life' | 'stats'>): boolean {
  return !!p.life || (!!p.stats && p.stats.lived !== false);
}
