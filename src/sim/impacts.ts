// Choques entre planetas en curso (sección 6 del GDD). Empujar los pone en marcha (planets.ts);
// aquí avanzan en segundos reales, se resuelven al llegar y se quitan cuando acaba el desenlace.
// Qué sale de cada choque lo decide la tabla pura de rules/planetImpacts.ts; lo que hace cada
// resultado está en IMPACT_OUTCOMES (un resultado nuevo es una entrada más). Nada aquí dibuja.
import type { Rules } from '../rules/config';
import { chooseImpact, impactLevel } from '../rules/planetImpacts';
import { BAR_KEYS, normalizeBars, type Bars } from '../rules/planets';
import { displayName, type Body } from './bodies';
import { startLife } from './lifeState';
import { addToSystem, createSystem } from './multiples';
import { couldHostLife } from './panspermia';
import { addBigMoon, adoptMoons, moonCountOf } from './moons';
import { massOf } from './planetSize';
import { hashSeed, seededRandom } from '../rules/names';
import { nextRandom } from './rng';
import { planetSurface } from './surface';
import { strikeSurface } from './surfaceDisasters';
import { systemOf } from './starSystems';
import {
  destroyPlanet,
  ejectPlanet,
  findPlanet,
  reclassify,
  rememberPlanet,
  type Impact,
  type Planet,
} from './planets';
import { addStar, emit, findBody, type World } from './state';

export interface ImpactContext {
  world: World;
  rules: Rules;
  impact: Impact;
  striker: Planet;
  target: Planet;
  host: Body;
}

/** Lo que devuelve un efecto: si el que recibe queda fundido (océano de magma), y otro
 * resultado si al final pasó otra cosa (la enana marrón que no cabe en el sistema). */
interface OutcomeResult {
  molten?: boolean;
  outcome?: string;
}

function mixBars(a: Bars, b: Bars, shareB: number): Bars {
  const out = { ...a };
  for (const k of BAR_KEYS) out[k] = a[k] + b[k] * shareB;
  return normalizeBars(out);
}

/** El más masivo de los dos y el otro (a igual masa, el que recibe). */
function bySize(rules: Rules, striker: Planet, target: Planet): [Planet, Planet] {
  return massOf(striker, rules) > massOf(target, rules) ? [striker, target] : [target, striker];
}

/**
 * Se juntan en el más masivo, que se queda donde estaba el que recibe y suma `share` de la masa
 * del otro. Devuelve el que queda y el que desaparece.
 */
function absorb(
  rules: Rules,
  big: Planet,
  small: Planet,
  target: Planet,
  share: number,
): [Planet, Planet] {
  if (big !== target) {
    big.distance = target.distance;
    big.angle = target.angle;
  }
  big.mass = massOf(big, rules) + massOf(small, rules) * share;
  return [big, small];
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

const CRATER_SALT = 0x63726174;

/** El cráter que deja una luna al caer, en una casilla de tierra que sale de su semilla. */
function moonCrater(world: World, rules: Rules, target: Planet, moon: Planet): void {
  const host = findBody(world, target.hostId);
  if (!host || target.cls === 'giant') return;
  const map = planetSurface(world, rules, target, host);
  const random = seededRandom(hashSeed(world.mapSeed, moon.id, CRATER_SALT));
  const tile = Math.floor(random() * map.rel.length);
  strikeSurface(world, rules, target, 'meteor', tile, {
    event: 'moon_crater',
    from: 'moon',
    extra: { tile, moonId: moon.id },
    random,
  });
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
    const [big, small] = absorb(rules, ...bySize(rules, striker, target), target, 1);
    big.bars = mixBars(big.bars, small.bars, 1);
    joinElements(big, small);
    adoptMoons(world, small, big);
    rememberPlanet(big, { year: world.year, kind: 'impact', value: 'merge' });
    destroyPlanet(world, small, 'merger', host.x, host.y);
    reclassify(world, rules, big, host, 'impact');
    return {};
  },

  /** Sale una luna y el planeta queda fundido, como la Tierra tras el choque con Tea. */
  moon({ world, rules, striker, target, host }) {
    addBigMoon(world, rules, target, host);
    joinElements(target, striker);
    rememberPlanet(target, { year: world.year, kind: 'impact', value: 'moon' });
    destroyPlanet(world, striker, 'collision', host.x, host.y);
    emit(world, {
      type: 'moon_formed',
      id: target.id,
      hostId: target.hostId,
      moons: moonCountOf(world, target.id),
      x: host.x,
      y: host.y,
    });
    melt(world, rules, target, host);
    return { molten: true };
  },

  /**
   * Una luna lanzada contra su planeta (sim/moonPowers.ts): golpe medio sin luna nueva. El planeta
   * gana su masa y sus elementos, queda fundido y, al enfriarse, con el cráter.
   */
  moon_crash({ world, rules, striker, target, host }) {
    target.mass = massOf(target, rules) + massOf(striker, rules);
    joinElements(target, striker);
    rememberPlanet(target, { year: world.year, kind: 'impact', value: 'moon_crash' });
    moonCrater(world, rules, target, striker);
    destroyPlanet(world, striker, 'collision', host.x, host.y);
    if (target.cls === 'giant') {
      reclassify(world, rules, target, host, 'impact');
      return {};
    }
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

  /** Un golpe fuerte arranca todo menos el núcleo: queda un planeta de hierro, fundido. */
  strip({ world, rules, striker, target, host }) {
    const keep = rules.planets.impacts.stripKeep;
    const b = target.bars;
    // Le queda el núcleo: su parte de hierro entera y el resto × stripKeep.
    target.mass = massOf(target, rules) * (b.iron + (1 - b.iron) * keep);
    target.bars = normalizeBars({
      iron: b.iron,
      rock: b.rock * keep,
      water: b.water * keep,
      gases: b.gases * keep,
      carbon: b.carbon * keep,
    });
    rememberPlanet(target, { year: world.year, kind: 'impact', value: 'strip' });
    destroyPlanet(world, striker, 'shattered', host.x, host.y);
    melt(world, rules, target, host);
    return { molten: true };
  },

  /** Brutal y rasante: el más pequeño sale despedido del sistema como planeta errante. */
  eject({ world, rules, striker, target, host }) {
    const [stays, small] = bySize(rules, striker, target);
    rememberPlanet(stays, { year: world.year, kind: 'impact', value: 'eject' });
    ejectPlanet(world, small, 'impact', host.x, host.y);
    return {};
  },

  /** Dos gigantes se juntan en uno mayor, con sus lunas y sus anillos. */
  giant_merge({ world, rules, striker, target, host }) {
    const [big, small] = absorb(rules, ...bySize(rules, striker, target), target, 1);
    big.bars = mixBars(big.bars, small.bars, 1);
    joinElements(big, small);
    adoptMoons(world, small, big);
    big.rings = big.rings || small.rings;
    rememberPlanet(big, { year: world.year, kind: 'impact', value: 'giant_merge' });
    destroyPlanet(world, small, 'merger', host.x, host.y);
    reclassify(world, rules, big, host, 'impact');
    return {};
  },

  /**
   * Dos gigantes a lo bestia: con tanto gas junto nace una enana marrón, que pasa a girar con la
   * estrella como compañera (sistema múltiple). Si el sistema ya está lleno, se juntan sin más.
   */
  brown_dwarf(c) {
    const { world, rules, striker, target, host } = c;
    const sys = systemOf(world, host);
    if (sys && sys.members.length >= rules.multiples.maxStars) {
      IMPACT_OUTCOMES.giant_merge!(c);
      return { outcome: 'giant_merge' };
    }
    const mass = rules.planets.impacts.brownDwarfMass;
    const hostMass = host.mass || 1;
    const dwarf = addStar(
      world,
      {
        mass,
        x: host.x + 0.5,
        y: host.y,
        composition: host.composition.map((v) => (v * mass) / hostMass),
      },
      rules,
    );
    destroyPlanet(world, striker, 'merger', host.x, host.y);
    destroyPlanet(world, target, 'merger', host.x, host.y);
    emit(world, {
      type: 'star_born',
      id: dwarf.id,
      mass,
      starType: dwarf.type,
      generation: dwarf.generation,
      cause: 'impact',
      name: displayName(dwarf),
      x: dwarf.x,
      y: dwarf.y,
    });
    // Gira lejos, por fuera de todas las órbitas posibles, para no deshacer el sistema.
    const sepAU = Math.max(
      target.distance,
      (rules.planets.outerAU * Math.sqrt(Math.max(target.baseLuminosity, 1e-9))) /
        rules.multiples.sTypeFactor,
    );
    if (sys) addToSystem(world, rules, sys, dwarf, sepAU, 'impact');
    else createSystem(world, rules, [host, dwarf], [sepAU], 'impact');
    return {};
  },

  /** El gigante (o el que recibe, si los dos lo son) se traga al otro y gana sus metales. */
  swallow({ world, rules, striker, target, host }) {
    const [big, small] = absorb(
      rules,
      ...bySize(rules, striker, target),
      target,
      rules.planets.impacts.swallowShare,
    );
    big.bars = mixBars(big.bars, small.bars, rules.planets.impacts.swallowShare);
    joinElements(big, small);
    rememberPlanet(big, { year: world.year, kind: 'impact', value: 'swallow' });
    destroyPlanet(world, small, 'swallowed', host.x, host.y);
    reclassify(world, rules, big, host, 'impact');
    return {};
  },
};

/**
 * Escombros con vida: si un planeta con vida queda hecho pedazos (no si sale despedido), con
 * debrisLifeChance sus restos llevan microbios a otro planeta habitable del mismo sistema
 * (`life_started` con origen `debris`). Se aplica después de cualquier resultado.
 */
function debrisCarryLife(world: World, rules: Rules, from: Planet, host: Body): void {
  const gone = !findPlanet(world, from.id) && !world.rogues.some((r) => r.planet.id === from.id);
  if (!gone || rules.laws.lifeEase <= 0) return;
  const to = world.planets.find(
    (p) => p.hostId === host.id && couldHostLife(world, rules, p, host),
  );
  if (!to || nextRandom(world.rng) >= rules.planets.impacts.debrisLifeChance) return;
  startLife(world, to, host, 'debris', from.id);
}

/** El choque llega: se decide el resultado, se aplica y se apunta (`planet_impact`). */
function resolve(c: ImpactContext): void {
  const { world, rules, impact, striker, target } = c;
  if (impact.forced) {
    finish(c, impact.forced.outcome, impact.forced.level, false);
    return;
  }
  const level = impactLevel(impact.force, rules);
  const graze = nextRandom(world.rng) < rules.planets.impacts.grazeChance;
  finish(c, chooseImpact(striker, target, level, graze), level, graze);
}

/** Aplica el resultado elegido y lo apunta. */
function finish(c: ImpactContext, chosen: string, level: string, graze: boolean): void {
  const { world, rules, impact, striker, target, host } = c;
  impact.outcome = chosen;
  const strikerType = striker.type;
  const targetType = target.type;
  const living = [striker, target].filter((p) => p.life !== null);
  const result = IMPACT_OUTCOMES[chosen]!(c);
  const outcome = result.outcome ?? chosen;
  impact.outcome = outcome;
  for (const from of living) debrisCarryLife(world, rules, from, host);
  emit(world, {
    type: 'planet_impact',
    outcome,
    graze,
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
