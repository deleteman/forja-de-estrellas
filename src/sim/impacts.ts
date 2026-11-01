// Choques entre planetas en curso (sección 6 del GDD). Empujar los pone en marcha (planets.ts);
// aquí avanzan en segundos reales, se resuelven al llegar y se quitan cuando acaba el desenlace.
// Qué sale de cada choque lo decide la tabla pura de rules/planetImpacts.ts; lo que hace cada
// resultado está en IMPACT_OUTCOMES (un resultado nuevo es una entrada más). Nada aquí dibuja.
import type { Rules } from '../rules/config';
import { chooseImpact, impactLevel } from '../rules/planetImpacts';
import { BAR_KEYS, normalizeBars, type Bars } from '../rules/planets';
import type { Body } from './bodies';
import {
  destroyPlanet,
  findPlanet,
  reclassify,
  rememberPlanet,
  type Impact,
  type Planet,
} from './planets';
import { emit, findBody, type World } from './state';

export interface ImpactContext {
  world: World;
  rules: Rules;
  impact: Impact;
  striker: Planet;
  target: Planet;
  host: Body;
}

/** Lo que devuelve un efecto: si el que recibe queda fundido (océano de magma). */
interface OutcomeResult {
  molten?: boolean;
}

function mixBars(a: Bars, b: Bars, shareB: number): Bars {
  const out = { ...a };
  for (const k of BAR_KEYS) out[k] = a[k] + b[k] * shareB;
  return normalizeBars(out);
}

function joinElements(into: Planet, from: Planet): void {
  into.elements = [...new Set([...into.elements, ...from.elements])].sort((x, y) => x - y);
}

/** El planeta queda fundido: mundo de lava hasta que se enfría (magmaMy). */
function melt(world: World, rules: Rules, p: Planet, host: Body): void {
  p.moltenSince = world.year;
  p.impactHeatK = rules.planets.impacts.magmaK;
  reclassify(world, rules, p, host, 'impact');
}

export const IMPACT_OUTCOMES: Record<string, (c: ImpactContext) => OutcomeResult> = {
  /** Se rompen los dos y queda un cinturón de asteroides en esa órbita. */
  belt({ world, striker, target, host }) {
    const belt = {
      id: world.nextBeltId++,
      hostId: host.id,
      distance: target.distance,
      angle: target.angle,
      bars: mixBars(target.bars, striker.bars, 1),
      elements: [...new Set([...target.elements, ...striker.elements])].sort((a, b) => a - b),
      bornYear: world.year,
    };
    destroyPlanet(world, striker, 'shattered', host.x, host.y);
    destroyPlanet(world, target, 'shattered', host.x, host.y);
    world.belts.push(belt);
    emit(world, {
      type: 'belt_formed',
      id: belt.id,
      hostId: host.id,
      distance: belt.distance,
      x: host.x,
      y: host.y,
    });
    return {};
  },

  /** Una bola de nieve trae su hielo: el agua de varios cometas de golpe. */
  water({ world, rules, striker, target, host }) {
    const water = rules.planets.cometWater * rules.planets.impacts.waterComets;
    target.bars = normalizeBars({ ...target.bars, water: target.bars.water + water });
    joinElements(target, striker);
    rememberPlanet(target, { year: world.year, kind: 'impact', value: 'water' });
    destroyPlanet(world, striker, 'collision', host.x, host.y);
    reclassify(world, rules, target, host, 'impact');
    return {};
  },

  /** Se juntan en un planeta más grande, con lo de los dos. */
  merge({ world, rules, striker, target, host }) {
    target.bars = mixBars(target.bars, striker.bars, 1);
    joinElements(target, striker);
    target.moons += striker.moons;
    rememberPlanet(target, { year: world.year, kind: 'impact', value: 'merge' });
    destroyPlanet(world, striker, 'merger', host.x, host.y);
    reclassify(world, rules, target, host, 'impact');
    return {};
  },

  /** Sale una luna y el planeta queda fundido, como la Tierra tras el choque con Tea. */
  moon({ world, rules, striker, target, host }) {
    target.moons++;
    joinElements(target, striker);
    rememberPlanet(target, { year: world.year, kind: 'impact', value: 'moon' });
    destroyPlanet(world, striker, 'collision', host.x, host.y);
    emit(world, {
      type: 'moon_formed',
      id: target.id,
      hostId: target.hostId,
      moons: target.moons,
      x: host.x,
      y: host.y,
    });
    melt(world, rules, target, host);
    return { molten: true };
  },

  /** El rocoso se rompe contra el gigante y sus restos quedan en anillos. */
  rings({ world, striker, target, host }) {
    target.rings = true;
    joinElements(target, striker);
    rememberPlanet(target, { year: world.year, kind: 'impact', value: 'rings' });
    destroyPlanet(world, striker, 'shattered', host.x, host.y);
    emit(world, { type: 'rings_formed', id: target.id, hostId: host.id, x: host.x, y: host.y });
    return {};
  },

  /** El gigante (o el que recibe, si los dos lo son) se traga al otro y gana sus metales. */
  swallow({ world, rules, striker, target, host }) {
    const [big, small] =
      target.cls === 'giant' || striker.cls !== 'giant' ? [target, striker] : [striker, target];
    if (big === striker) striker.distance = target.distance;
    big.bars = mixBars(big.bars, small.bars, rules.planets.impacts.swallowShare);
    joinElements(big, small);
    rememberPlanet(big, { year: world.year, kind: 'impact', value: 'swallow' });
    destroyPlanet(world, small, 'swallowed', host.x, host.y);
    reclassify(world, rules, big, host, 'impact');
    return {};
  },
};

/** El choque llega: se decide el resultado, se aplica y se apunta (`planet_impact`). */
function resolve(c: ImpactContext): void {
  const { world, rules, impact, striker, target, host } = c;
  const level = impactLevel(impact.force, rules);
  const outcome = chooseImpact(striker, target, level);
  impact.outcome = outcome;
  const strikerType = striker.type;
  const targetType = target.type;
  const result = IMPACT_OUTCOMES[outcome]!(c);
  emit(world, {
    type: 'planet_impact',
    outcome,
    level,
    force: impact.force,
    strikerId: striker.id,
    targetId: target.id,
    strikerType,
    targetType,
    hostId: host.id,
    molten: !!result.molten,
    x: host.x,
    y: host.y,
  });
}

/**
 * Avanza los choques en segundos reales (también con el tiempo en pausa: los poderes funcionan en
 * pausa y su efecto tiene que verse). Si uno de los dos planetas o la estrella desaparece antes
 * del impacto, el choque se cancela.
 */
export function advanceImpacts(world: World, rules: Rules, seconds: number): void {
  if (world.impacts.length === 0) return;
  const r = rules.planets.impacts;
  world.impacts = world.impacts.filter((impact) => {
    impact.seconds += seconds;
    if (impact.outcome !== null) return impact.seconds < r.travelSeconds + r.aftermathSeconds;
    const striker = findPlanet(world, impact.strikerId);
    const target = findPlanet(world, impact.targetId);
    const host = findBody(world, impact.hostId);
    if (!striker || !target || !host) return false;
    if (impact.seconds < r.travelSeconds) return true;
    resolve({ world, rules, impact, striker, target, host });
    return impact.seconds < r.travelSeconds + r.aftermathSeconds;
  });
}

/** Progreso del choque: 0–1 en el viaje, y 0–1 en el desenlace (null antes del impacto). */
export function impactProgress(
  impact: Impact,
  rules: Rules,
): { travel: number; aftermath: number | null } {
  const r = rules.planets.impacts;
  const travel = Math.min(1, impact.seconds / Math.max(r.travelSeconds, 1e-6));
  if (impact.outcome === null) return { travel, aftermath: null };
  const after = (impact.seconds - r.travelSeconds) / Math.max(r.aftermathSeconds, 1e-6);
  return { travel: 1, aftermath: Math.min(1, Math.max(0, after)) };
}
