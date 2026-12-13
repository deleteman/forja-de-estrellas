// Escena para probar los planos de los pueblos (fase 11, hito 2): ?bench=towns. Una estrella por
// etapa con civilización (de Tribus a Galáctica), cada una con un planeta oceánico templado en su
// zona habitable y una civilización en esa etapa. La raza va por turnos entre las de races.json, o
// la de &race=. No sustituye a la partida guardada: el juego no guarda mientras se usa.
import racesJson from '../../../data/races.json';
import type { Rules } from '../../rules/config';
import { COMPOSITION_LENGTH } from '../../rules/groups';
import { stageIndex } from '../../rules/life';
import { habitableZone } from '../../rules/planets';
import { findPlanet } from '../../sim/planets';
import { sceneOf } from '../surfaceScene';
import { createCiv } from '../../sim/civ';
import { startLife } from '../../sim/lifeState';
import { formPlanets, planetsOf } from '../../sim/planets';
import { withWater } from '../../sim/surfaceEdit';
import { addStar, createWorld, type World } from '../../sim/world';

export const TOWNS_SEED = 20261212;
/** Separación entre estrellas (celdas): más que la gravedad, para que no se toquen. */
const SPACING = 12;
/** Años que lleva la vida en cada planeta (para que haya varias ciudades). */
const LIFE_YEARS = 300e6;

export const RACE_IDS: readonly string[] = racesJson.races.map((r) => r.id);

/** Un planeta de la escena: su etapa, su raza y dónde está. */
export interface TownPlanet {
  stage: string;
  race: string;
  planetId: number;
  starId: number;
}

/** Las etapas con ciudades, de Tribus a la última. */
export function civStages(rules: Rules): string[] {
  const ids = rules.life.stages.map((s) => s.id);
  return ids.slice(Math.max(0, ids.indexOf(rules.life.civFrom)));
}

/** La raza del planeta n: la pedida o, por turnos, las de races.json. */
export function raceFor(n: number, race: string | null): string {
  if (race && RACE_IDS.includes(race)) return race;
  return RACE_IDS[n % RACE_IDS.length]!;
}

export function buildTownsWorld(
  rules: Rules,
  race: string | null = null,
): { world: World; planets: TownPlanet[] } {
  const world = createWorld(rules, TOWNS_SEED);
  const { cols, rows } = world.gas;
  const stages = civStages(rules);
  const perRow = Math.ceil(stages.length / 2);
  const planets: TownPlanet[] = [];
  const metalRich = (): number[] => {
    const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
    c[0] = 50;
    c[1] = 15;
    c[2] = 6;
    return c;
  };
  stages.forEach((stage, n) => {
    const x = cols / 2 + ((n % perRow) - (perRow - 1) / 2) * SPACING;
    const y = rows / 2 + (Math.floor(n / perRow) - 0.5) * SPACING;
    const star = addStar(world, { mass: 1, x, y, composition: metalRich() }, rules);
    formPlanets(world, rules, star, 1);
    const p = planetsOf(world, star.id)[0];
    if (!p) return;
    p.cls = 'rocky';
    p.type = 'ocean';
    p.heat = 0;
    const [inner, outer] = habitableZone(p.baseLuminosity, rules);
    p.distance = (inner + outer) / 2;
    p.bars = withWater({ iron: 0.1, rock: 0.4, water: 0, gases: 0.2, carbon: 0.18 }, 0.14);
    startLife(world, p, star);
    p.life!.stage = stageIndex('complex', rules);
    const civ = createCiv(world, rules, p, star);
    if (!civ) return;
    civ.race = raceFor(n, race);
    civ.stage = stageIndex(stage, rules);
    p.life!.stage = civ.stage;
    planets.push({ stage, race: civ.race, planetId: p.id, starId: star.id });
  });
  world.year += LIFE_YEARS;
  return { world, planets };
}

/** El planeta que se abre: el de &stage= si lo hay; si no, el de Metales (o el primero). */
export function townsStart(
  planets: readonly TownPlanet[],
  stage: string | null,
): TownPlanet | null {
  return (
    planets.find((p) => p.stage === stage) ??
    planets.find((p) => p.stage === 'metals') ??
    planets[0] ??
    null
  );
}

/** La casilla (centro) de la capital del planeta, para entrar mirándola; null si no tiene. */
export function townsCapital(
  world: World,
  rules: Rules,
  planetId: number,
): { col: number; row: number } | null {
  const p = findPlanet(world, planetId);
  const scene = p ? sceneOf(world, rules, p) : null;
  if (!scene) return null;
  const city = scene.layer.cities.find((c) => c.capital) ?? scene.layer.cities[0];
  if (!city) return null;
  const { cols } = scene.map;
  return { col: (city.tile % cols) + 0.5, row: Math.floor(city.tile / cols) + 0.5 };
}
