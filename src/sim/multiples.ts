// Cómo nacen, crecen y se deshacen las estrellas múltiples: una nube que se parte al encenderse,
// el poder Órbita, la captura de dos cuerpos que se cruzan despacio y la limpieza cuando una
// estrella desaparece. Lo que pasa entre las estrellas de un sistema está en multipleInteractions.ts.
import type { Rules } from '../rules/config';
import { mapBox } from './border';
import {
  bindReach,
  closeSeparation,
  coreSeparation,
  mapRadiusCells,
  orbitAllowed,
  orbitFits,
  outerSeparation,
  splitMasses,
  starCount,
  systemLabel,
} from '../rules/multiples';
import { displayName, type Body } from './bodies';
import { ejectPlanet, planetsOf } from './planets';
import { setCircularOrbit } from './godPowers';
import { nextRandom } from './rng';
import { nearPairs } from './spatialGrid';
import { retype } from './star';
import { addStar, emit, findBody, type World } from './state';
import {
  coreOf,
  findSystem,
  hasCloseCore,
  orbitLimits,
  placeMembers,
  primaryOf,
  sameSystem,
  systemBodies,
  systemOf,
  type StarSystem,
} from './starSystems';

const roll = (world: World) => nextRandom(world.rng);

/** Lo más lejos que llega un sistema: la separación del nivel más alto. */
function outermostAU(sys: StarSystem): number {
  return Math.max(0, ...sys.members.map((m) => m.sepAU));
}

function maxLevel(sys: StarSystem): number {
  return Math.max(0, ...sys.members.map((m) => m.level));
}

/**
 * Al encenderse una protoestrella, a veces se parte en varias estrellas (como la mitad de las
 * estrellas reales). Cambia la masa de `star` y crea las demás, sin eventos. Devuelve todas, de
 * más pesada a más ligera (solo `star` si no se parte).
 */
export function splitProtostar(world: World, rules: Rules, star: Body): Body[] {
  const extra = Array.from({ length: rules.multiples.maxStars }, () => roll(world));
  const n = starCount(star.mass, roll(world), extra, rules);
  if (n <= 1) return [star];
  const masses = splitMasses(
    star.mass,
    Array.from({ length: n - 1 }, () => roll(world)),
    rules,
  );
  // Ninguna por debajo de una enana marrón: si no llega, no se parte.
  if (masses.some((m) => m < rules.stars.brownDwarfMinMass)) return [star];
  const total = star.mass;
  const comp = star.composition;
  const share = (m: number) => comp.map((v) => (v * m) / total);
  star.mass = masses[0]!;
  star.composition = share(masses[0]!);
  retype(star, rules);
  const out = [star];
  for (const m of masses.slice(1)) {
    out.push(addStar(world, { mass: m, x: star.x, y: star.y, composition: share(m) }, rules));
  }
  return out;
}

/** Forma el sistema de las estrellas recién partidas, con separaciones al azar. */
export function formBirthSystem(world: World, rules: Rules, stars: Body[]): StarSystem | null {
  if (stars.length < 2) return null;
  const seps = [coreSeparation(roll(world), rules)];
  for (let i = 2; i < stars.length; i++) {
    const inner = seps[seps.length - 1]!;
    seps.push(
      outerSeparation(inner, inner * rules.multiples.hierarchyFactor * (1 + roll(world)), rules),
    );
  }
  const angles = stars.map(() => roll(world) * Math.PI * 2);
  return createSystem(world, rules, stars, seps, 'birth', angles);
}

/**
 * Crea un sistema: las dos primeras estrellas son la pareja central (separación seps[0]); cada
 * una de las siguientes, un nivel de fuera (seps[i - 1]). Sin ángulos, se respetan las posiciones
 * actuales. Emite `system_formed`.
 */
export function createSystem(
  world: World,
  rules: Rules,
  stars: Body[],
  seps: number[],
  origin: string,
  angles?: number[],
): StarSystem {
  const mass = stars.reduce((s, b) => s + b.mass, 0) || 1;
  const sys: StarSystem = {
    id: world.nextSystemId++,
    x: stars.reduce((s, b) => s + b.x * b.mass, 0) / mass,
    y: stars.reduce((s, b) => s + b.y * b.mass, 0) / mass,
    vx: stars.reduce((s, b) => s + b.vx * b.mass, 0) / mass,
    vy: stars.reduce((s, b) => s + b.vy * b.mass, 0) / mass,
    members: [],
    bornYear: world.year,
    origin,
    novaYears: 0,
    novas: 0,
    transferring: false,
    inspiral: false,
  };
  const angleOf = (i: number) =>
    angles?.[i] ?? Math.atan2(stars[i]!.y - sys.y, stars[i]!.x - sys.x);
  stars.forEach((b, i) => {
    b.systemId = sys.id;
    sys.members.push({
      id: b.id,
      level: Math.max(0, i - 1),
      sepAU: seps[Math.max(0, i - 1)] ?? seps[seps.length - 1] ?? 1,
      // La pareja central gira junta: las dos guardan el ángulo de la primera.
      angle: angleOf(i === 1 ? 0 : i),
    });
  });
  world.systems.push(sys);
  placeMembers(world, rules, sys);
  emit(world, {
    type: 'system_formed',
    id: sys.id,
    origin,
    stars: stars.length,
    label: systemLabel(stars.length),
    close: hasCloseCore(sys, rules),
    names: stars.map(displayName),
    name: displayName(stars[0]!),
    x: sys.x,
    y: sys.y,
  });
  refreshPlanets(world, rules, sys);
  return sys;
}

export type AddOutcome = 'grew' | 'full' | 'off_map';

/**
 * ¿Cabe en el mapa la órbita de una estrella nueva por fuera de `sys`, pedida a `wantedAU`? Tiene
 * que ir a hierarchyFactor veces la de dentro como poco, así que puede quedar más lejos.
 */
export function outerOrbitFits(
  world: World,
  rules: Rules,
  sys: StarSystem,
  wantedAU: number,
): boolean {
  if (sys.members.length < 2) return true;
  const sepAU = outerSeparation(outermostAU(sys), wantedAU, rules);
  const radius = mapRadiusCells(sepAU, maxLevel(sys) + 1, rules);
  const box = mapBox(world.gas);
  return orbitFits(sys.x - box.x0, sys.y - box.y0, radius, box.x1 - box.x0, box.y1 - box.y0);
}

/**
 * Suma una estrella por fuera de un sistema (un nivel más). `full` si ya está lleno y `off_map`
 * si su órbita se saldría del mapa (allí no se vería: mejor no ligarla).
 */
export function addToSystem(
  world: World,
  rules: Rules,
  sys: StarSystem,
  body: Body,
  wantedAU: number,
  origin: string,
): AddOutcome {
  if (sys.members.length >= rules.multiples.maxStars) return 'full';
  const core = coreOf(sys);
  if (core.length === 1 && sys.members.length === 1) {
    sys.members.push({ id: body.id, level: 0, sepAU: wantedAU, angle: core[0]!.angle });
  } else {
    if (!outerOrbitFits(world, rules, sys, wantedAU)) return 'off_map';
    sys.members.push({
      id: body.id,
      level: maxLevel(sys) + 1,
      sepAU: outerSeparation(outermostAU(sys), wantedAU, rules),
      angle: Math.atan2(body.y - sys.y, body.x - sys.x),
    });
  }
  body.systemId = sys.id;
  placeMembers(world, rules, sys);
  emit(world, {
    type: 'system_grew',
    id: sys.id,
    origin,
    stars: sys.members.length,
    label: systemLabel(sys.members.length),
    name: displayName(body),
    x: sys.x,
    y: sys.y,
  });
  refreshPlanets(world, rules, sys);
  return 'grew';
}

/** Saca una estrella de su sistema (con velocidad propia). Si quedan menos de dos, se deshace. */
export function leaveSystem(world: World, rules: Rules, body: Body): void {
  const sys = systemOf(world, body);
  body.systemId = undefined;
  body.companionL = undefined;
  if (!sys) return;
  dropMember(world, rules, sys, body.id);
}

function dropMember(world: World, rules: Rules, sys: StarSystem, id: number): void {
  sys.members = sys.members.filter((m) => m.id !== id);
  // Si la pareja central se queda vacía, la estrella de dentro del todo pasa al centro.
  if (sys.members.length > 0 && coreOf(sys).length === 0) {
    const inner = Math.min(...sys.members.map((m) => m.level));
    for (const m of sys.members) m.level -= inner;
  }
  if (sys.members.length >= 2) {
    refreshPlanets(world, rules, sys);
    return;
  }
  for (const m of sys.members) {
    const b = findBody(world, m.id);
    if (!b) continue;
    b.systemId = undefined;
    b.companionL = undefined;
    for (const p of planetsOf(world, b.id)) p.circumbinary = false;
  }
  world.systems = world.systems.filter((s) => s !== sys);
}

/**
 * Los planetas se acomodan a la forma del sistema: los de una pareja cerrada pasan a girar
 * alrededor de las dos (si están lo bastante lejos) y los que caen en una órbita inestable salen
 * despedidos (`planet_ejected` con causa `unstable_orbit`).
 */
export function refreshPlanets(world: World, rules: Rules, sys: StarSystem): void {
  const primary = hasCloseCore(sys, rules) ? primaryOf(world, sys) : undefined;
  const primaryLimits = primary ? orbitLimits(world, rules, primary) : undefined;
  for (const body of systemBodies(world, sys)) {
    const limits = orbitLimits(world, rules, body);
    for (const p of planetsOf(world, body.id)) {
      if (orbitAllowed(p.distance, limits)) {
        p.circumbinary = limits.circumbinary;
        continue;
      }
      // La pequeña de una pareja cerrada: sus planetas lejanos pasan a girar alrededor de las dos.
      if (
        primary &&
        primaryLimits &&
        primary.id !== body.id &&
        orbitAllowed(p.distance, primaryLimits)
      ) {
        p.hostId = primary.id;
        p.circumbinary = true;
        continue;
      }
      ejectPlanet(world, p, 'unstable_orbit', body.x, body.y);
    }
  }
}

export type BindOutcome = 'formed' | AddOutcome | 'too_far' | 'same' | 'galaxy';

/**
 * Órbita: la más ligera de las dos pasa a girar con la más pesada, se toquen en el orden que
 * se toquen (así un agujero negro no abandona su sistema para girar alrededor de una estrella).
 * Muy cerca, en pareja cerrada; si el centro ya tiene sistema, la otra entra por fuera. Si la
 * que gira estaba en otro sistema, sale antes.
 */
export function bindStars(world: World, rules: Rules, first: Body, second: Body): BindOutcome {
  const [body, center] = first.mass > second.mass ? [second, first] : [first, second];
  if (body.id === center.id || sameSystem(body, center)) return 'same';
  // Alrededor de un supermasivo no hay sistema: órbita libre en su galaxia (sim/galaxy.ts).
  if (center.supermassive) return orbitGalaxy(world, rules, body, center);
  const m = rules.multiples;
  const d = Math.hypot(body.x - center.x, body.y - center.y);
  // Un centro pesado (un agujero negro) liga desde más lejos, como su gravedad.
  if (d > bindReach(Math.max(body.mass, center.mass), rules)) return 'too_far';
  const target = systemOf(world, center);
  if (target && target.members.length >= m.maxStars) return 'full';
  const sepAU = d <= m.tightCells ? closeSeparation(roll(world), rules) : d * rules.map.cellAU;
  // Si no cabe, se queda como estaba (también en su sistema de antes).
  if (target && !outerOrbitFits(world, rules, target, sepAU)) return 'off_map';
  if (body.systemId !== undefined) leaveSystem(world, rules, body);
  if (target) return addToSystem(world, rules, target, body, sepAU, 'player');
  const [a, b] = center.mass >= body.mass ? [center, body] : [body, center];
  createSystem(world, rules, [a, b], [sepAU], 'player');
  return 'formed';
}

/**
 * Órbita sobre un supermasivo: sale de su sistema (si tenía) y gira en círculo a la distancia a la
 * que está, sin raíles. `too_far` si su gravedad no llega; `galaxy` si queda en órbita.
 */
function orbitGalaxy(world: World, rules: Rules, body: Body, center: Body): BindOutcome {
  if (body.supermassive) return 'too_far';
  const d = Math.hypot(body.x - center.x, body.y - center.y);
  if (d <= 0 || d > rules.supermassive.reachCells) return 'too_far';
  if (body.systemId !== undefined) leaveSystem(world, rules, body);
  return setCircularOrbit(world, rules, body, center) ? 'galaxy' : 'too_far';
}

/** Captura: dos cuerpos que se cruzan muy cerca y despacio quedan ligados. */
export function captureStars(world: World, rules: Rules): void {
  const m = rules.multiples;
  const busy = new Set(world.attractions.flat());
  const bodies = world.bodies;
  // Rejilla espacial: las mismas parejas y en el mismo orden que el doble bucle de antes.
  const partners = nearPairs(bodies, new Float64Array(bodies.length).fill(m.captureCells));
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]!;
    for (const j of partners[i]!) {
      const b = bodies[j]!;
      // El supermasivo no forma sistemas: lo suyo son las galaxias (sim/galaxy.ts).
      if (a.supermassive || b.supermassive) continue;
      if (sameSystem(a, b) || busy.has(a.id) || busy.has(b.id)) continue;
      if (a.systemId !== undefined && b.systemId !== undefined) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > m.captureCells) continue;
      if (Math.hypot(a.vx - b.vx, a.vy - b.vy) > m.captureSpeed) continue;
      const host = a.systemId !== undefined ? a : b.systemId !== undefined ? b : null;
      if (host) {
        const sys = systemOf(world, host)!;
        const added = addToSystem(
          world,
          rules,
          sys,
          host === a ? b : a,
          d * rules.map.cellAU,
          'capture',
        );
        if (added !== 'grew') continue;
      } else {
        const [big, small] = a.mass >= b.mass ? [a, b] : [b, a];
        createSystem(world, rules, [big, small], [d * rules.map.cellAU], 'capture');
      }
      return; // una por paso: la lista de sistemas acaba de cambiar
    }
  }
}

/** Quita de los sistemas las estrellas que ya no existen (explotadas, tragadas, borradas). */
export function cleanSystems(world: World, rules: Rules): void {
  for (const sys of [...world.systems]) {
    for (const m of [...sys.members]) {
      const b = findBody(world, m.id);
      if (!b || b.systemId !== sys.id) dropMember(world, rules, sys, m.id);
      if (!findSystem(world, sys.id)) break;
    }
  }
  // Un cuerpo que apunta a un sistema que ya no existe queda suelto.
  for (const b of world.bodies) {
    if (b.systemId !== undefined && !findSystem(world, b.systemId)) {
      b.systemId = undefined;
      b.companionL = undefined;
    }
  }
}
