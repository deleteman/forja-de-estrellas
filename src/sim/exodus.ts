// Huir de la muerte de su estrella (pedido del diseñador). Cuando la estrella deja la secuencia
// principal (gigante roja, nebulosa, enana blanca):
// - Una civilización interestelar (`life.abilities.steerPlanet`) mueve sus planetas rocosos a la
//   zona templada nueva: lejos mientras la gigante abrasa, y otra vez cerca cuando queda una enana
//   blanca que se va enfriando (`planet_steered`).
// - Una espacial (`life.abilities.evacuate`) no mueve planetas: si el suyo pasa de domeMaxK (ni
//   las cúpulas aguantan), se muda a otro de su sistema que aguante y pierde entre lossMin y
//   lossMax de su gente (`civ_exodus`), que recupera en recoverMy. Si no hay adónde ir, el calor
//   acaba con ella (causa `scorched`, en life.ts).
// Todo el azar sale del generador del mundo. Nada aquí dibuja.
import { hasAbility } from '../rules/civs';
import type { Rules } from '../rules/config';
import { exodusLoss, scorching } from '../rules/exodus';
import { habitableZone, isTemperate, temperateRange } from '../rules/planets';
import { displayName, type Body } from './bodies';
import { civPlanets, type Civ } from './civ';
import { colonize } from './expansion';
import { endLife } from './lifeState';
import {
  inFallout,
  planetClimate,
  planetFacts,
  planetName,
  reclassify,
  rememberPlanet,
  type Planet,
} from './planets';
import { nextRandom } from './rng';
import { emit, findBody, type World } from './state';
import { orbitLimits } from './starSystems';

/** Fases de la estrella en las que una interestelar recoloca sus planetas. */
const STEER_PHASES = ['red_giant', 'nebula', 'white_dwarf'];
/** Distancias que prueba dentro de la zona templada. */
const STEER_TRIES = 12;

/**
 * La distancia (UA) de la zona templada actual de la estrella a la que llevar el planeta: de las
 * que la dejan templada y caben en las órbitas permitidas, la más alejada de los demás planetas
 * (para no ponerlos en la misma órbita). null si no hay ninguna.
 */
export function steerTarget(world: World, rules: Rules, p: Planet, host: Body): number | null {
  const L = planetFacts(p, host, rules).luminosity;
  if (L <= 0) return null;
  const [a, b] = habitableZone(L, rules);
  const limits = orbitLimits(world, rules, host);
  const others = world.planets.filter((q) => q.hostId === host.id && q.id !== p.id);
  const was = p.distance;
  let best: number | null = null;
  let bestGap = -Infinity;
  for (let i = 0; i < STEER_TRIES; i++) {
    const d = a * Math.pow(b / a, (i + 0.5) / STEER_TRIES);
    if (d < limits.minAU || d > limits.maxAU) continue;
    p.distance = d;
    const ok = isTemperate(planetClimate(p, host, rules).tempK, rules);
    if (!ok) continue;
    const gap = Math.min(Infinity, ...others.map((q) => Math.abs(Math.log(d / q.distance))));
    if (gap > bestGap) {
      bestGap = gap;
      best = d;
    }
  }
  p.distance = was;
  return best;
}

/** La interestelar lleva su planeta a la zona templada. Devuelve si lo ha movido. */
function steer(world: World, rules: Rules, civ: Civ, p: Planet, host: Body): boolean {
  const to = steerTarget(world, rules, p, host);
  if (to === null) return false;
  const from = p.distance;
  p.distance = to;
  rememberPlanet(p, { year: world.year, kind: 'steered', value: to, who: civ.name });
  reclassify(world, rules, p, host, 'steered');
  emit(world, {
    type: 'planet_steered',
    id: p.id,
    civId: civ.id,
    hostId: host.id,
    hostPhase: host.phase,
    fromAU: from,
    toAU: to,
    outward: to > from,
    name: civ.name,
    planet: planetName(p),
    star: displayName(host),
    x: host.x,
    y: host.y,
  });
  return true;
}

/**
 * El planeta adonde huir: de la misma estrella, que no abrase, sin radiación, vacío (de un tipo
 * colonizable) o ya suyo; el de temperatura más cercana a la templada.
 */
export function refugeFor(
  world: World,
  rules: Rules,
  civ: Civ,
  p: Planet,
  host: Body,
): Planet | null {
  const [lo, hi] = temperateRange(rules);
  const mid = (lo + hi) / 2;
  const options = world.planets.filter((q) => {
    if (q.id === p.id || q.hostId !== host.id || inFallout(world, q)) return false;
    if (scorching(planetClimate(q, host, rules).tempK, rules)) return false;
    if (!q.life) return rules.life.expansion.colonyTypes.includes(q.type);
    return q.life.civId === civ.id;
  });
  const score = (q: Planet) => Math.abs(planetClimate(q, host, rules).tempK - mid);
  return options.sort((a, b) => score(a) - score(b))[0] ?? null;
}

/** La espacial se muda de su planeta abrasado a `to`, perdiendo parte de su gente. */
function evacuate(world: World, rules: Rules, civ: Civ, p: Planet, to: Planet, host: Body): void {
  const loss = exodusLoss(nextRandom(world.rng), rules);
  const share = 1 - loss;
  if (!to.life) {
    colonize(world, civ, to, host, 'exodus');
    to.life!.survivors = { share, year: world.year };
  }
  const percent = Math.round(loss * 100);
  rememberPlanet(to, {
    year: world.year,
    kind: 'exodus',
    value: percent,
    who: civ.name,
    from: planetName(p),
  });
  emit(world, {
    type: 'civ_exodus',
    civId: civ.id,
    id: to.id,
    fromId: p.id,
    hostId: host.id,
    loss: percent,
    name: civ.name,
    planet: planetName(to),
    from: planetName(p),
    star: displayName(host),
    x: host.x,
    y: host.y,
  });
  endLife(world, rules, p, 'exodus');
}

/** En cada comprobación de la vida, antes de mirar los planetas: quién huye y quién se mueve. */
export function updateExodus(world: World, rules: Rules): void {
  for (const civ of [...world.civs]) {
    if (!world.civs.includes(civ)) continue;
    const steers = hasAbility(civ.stage, 'steerPlanet', rules);
    const flees = hasAbility(civ.stage, 'evacuate', rules);
    if (!steers && !flees) continue;
    for (const p of civPlanets(world, civ)) {
      const host = findBody(world, p.hostId);
      if (!host || !p.life) continue;
      const { tempK, temperate } = planetClimate(p, host, rules);
      if (steers) {
        const due = scorching(tempK, rules) || (STEER_PHASES.includes(host.phase) && !temperate);
        if (due && p.cls === 'rocky') steer(world, rules, civ, p, host);
        continue;
      }
      if (!scorching(tempK, rules) || p.life.civId !== civ.id) continue;
      const to = refugeFor(world, rules, civ, p, host);
      if (to) evacuate(world, rules, civ, p, to, host);
    }
  }
}
