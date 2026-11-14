// Estrellas múltiples: el estado (world.systems) y lo que se puede preguntar de él sin cambiar
// nada más que las posiciones. Las estrellas de un sistema giran sobre raíles alrededor de su
// centro de masas, como los planetas: el sistema entero se mueve como un solo cuerpo con la masa
// de todas, y así nunca se desmonta solo.
//
// Forma de un sistema: el nivel 0 tiene una o dos estrellas (la pareja central, que gira junta);
// cada nivel de fuera tiene una estrella que gira alrededor de todo lo de dentro, a al menos
// hierarchyFactor veces la separación del nivel anterior (así es estable, como Alfa Centauri).
import type { Rules } from '../rules/config';
import { mapBox } from './border';
import {
  circumbinaryLimits,
  fitCenter,
  isClosePair,
  mapRadiusCells,
  pairRadii,
  singleStarLimits,
  systemLabel,
  turnRate,
  type OrbitLimits,
} from '../rules/multiples';
import { luminosityForMass, luminosityForPhase } from '../rules/planets';
import type { Body } from './bodies';
import { findBody, type World } from './state';

export interface SystemMember {
  /** Id del cuerpo. */
  id: number;
  /** 0 = pareja central; 1, 2... = estrellas de fuera. */
  level: number;
  /** Separación en UA: de la pareja (nivel 0) o al centro (niveles de fuera). */
  sepAU: number;
  /** Ángulo actual en su órbita (radianes). */
  angle: number;
}

export interface StarSystem {
  id: number;
  /** Centro de masas en casillas y su velocidad (celdas por paso). */
  x: number;
  y: number;
  vx: number;
  vy: number;
  members: SystemMember[];
  bornYear: number;
  /** birth, capture o player. */
  origin: string;
  /** Años desde la última nova de la enana blanca de la pareja, y cuántas lleva. */
  novaYears: number;
  novas: number;
  /** Ya se anunció el paso de gas o la espiral de la pareja central (para no repetir). */
  transferring: boolean;
  inspiral: boolean;
  /** La que suelta el gas mientras dura el paso (para dibujar el puente de gas). */
  donorId?: number;
}

/** Para la ficha: «Estrella doble», «Sistema triple»... o null si va sola. */
export function systemText(world: World, body: Body): string | null {
  const sys = systemOf(world, body);
  return sys ? systemLabel(sys.members.length) : null;
}

export function systemOf(world: World, body: Body): StarSystem | undefined {
  if (body.systemId === undefined) return undefined;
  return world.systems.find((s) => s.id === body.systemId);
}

export function findSystem(world: World, id: number): StarSystem | undefined {
  return world.systems.find((s) => s.id === id);
}

export function memberOf(sys: StarSystem, id: number): SystemMember | undefined {
  return sys.members.find((m) => m.id === id);
}

export function coreOf(sys: StarSystem): SystemMember[] {
  return sys.members.filter((m) => m.level === 0);
}

/** Los cuerpos del sistema que siguen existiendo. */
export function systemBodies(world: World, sys: StarSystem): Body[] {
  return sys.members.map((m) => findBody(world, m.id)).filter((b): b is Body => !!b);
}

export function sameSystem(a: Body, b: Body): boolean {
  return a.systemId !== undefined && a.systemId === b.systemId;
}

/** ¿Es la pareja central cerrada (planetas alrededor de las dos)? */
export function hasCloseCore(sys: StarSystem, rules: Rules): boolean {
  const core = coreOf(sys);
  return core.length === 2 && isClosePair(core[0]!.sepAU, rules);
}

/** La más pesada de la pareja central (la que lleva los planetas de las dos). */
export function primaryOf(world: World, sys: StarSystem): Body | undefined {
  const core = coreOf(sys)
    .map((m) => findBody(world, m.id))
    .filter((b): b is Body => !!b);
  return core.sort((a, b) => b.mass - a.mass || a.id - b.id)[0];
}

/** La otra estrella de la pareja central. */
export function partnerOf(world: World, sys: StarSystem, id: number): Body | undefined {
  const other = coreOf(sys).find((m) => m.id !== id);
  return other ? findBody(world, other.id) : undefined;
}

/** Distancia en UA a la compañera más cercana (las del nivel 0 cuentan en el centro). */
export function nearestCompanionAU(sys: StarSystem, id: number): number {
  const me = memberOf(sys, id);
  if (!me) return Infinity;
  const radius = (m: SystemMember) => (m.level === 0 ? 0 : m.sepAU);
  let best = Infinity;
  for (const m of sys.members) {
    if (m.id === id) continue;
    const d = me.level === 0 && m.level === 0 ? me.sepAU : Math.abs(radius(me) - radius(m));
    best = Math.min(best, d);
  }
  return best;
}

/** Dónde pueden girar los planetas de esta estrella, y si giran alrededor de la pareja. */
export function orbitLimits(
  world: World,
  rules: Rules,
  star: Body,
): OrbitLimits & { circumbinary: boolean } {
  const sys = systemOf(world, star);
  const me = sys ? memberOf(sys, star.id) : undefined;
  if (!sys || !me) return { minAU: 0, maxAU: Infinity, circumbinary: false };
  if (me.level === 0 && hasCloseCore(sys, rules)) {
    // En una pareja cerrada los planetas son de la mayor y giran alrededor de las dos.
    if (primaryOf(world, sys)?.id !== star.id) return { minAU: 0, maxAU: 0, circumbinary: false };
    const next = sys.members.find((m) => m.level === 1)?.sepAU ?? Infinity;
    return { ...circumbinaryLimits(me.sepAU, next, rules), circumbinary: true };
  }
  return { ...singleStarLimits(nearestCompanionAU(sys, star.id), rules), circumbinary: false };
}

/** Brillo de la compañera que ilumina también a los planetas de la pareja cerrada. */
export function companionLight(world: World, rules: Rules, star: Body, base = false): number {
  const sys = systemOf(world, star);
  if (!sys || !hasCloseCore(sys, rules) || primaryOf(world, sys)?.id !== star.id) return 0;
  const other = partnerOf(world, sys, star.id);
  if (!other) return 0;
  return base
    ? luminosityForMass(other.mass, rules)
    : luminosityForPhase(other.phase, other.mass, rules, other.phaseYears);
}

/** Hasta dónde llegan (casillas desde el centro) las estrellas del sistema en el mapa. */
export function systemRadiusCells(world: World, rules: Rules, sys: StarSystem): number {
  const core = coreOf(sys);
  const a = core[0] ? findBody(world, core[0].id) : undefined;
  const b = core[1] ? findBody(world, core[1].id) : undefined;
  let radius = 0;
  if (a && b) {
    radius = Math.max(...pairRadii(mapRadiusCells(core[0]!.sepAU, 0, rules), a.mass, b.mass));
  }
  for (const m of sys.members) {
    if (m.level > 0) radius = Math.max(radius, mapRadiusCells(m.sepAU, m.level, rules));
  }
  return radius;
}

/**
 * El centro no deja que ninguna órbita se salga del mapa: rebota antes de que la estrella de
 * fuera cruce el borde (donde no se vería).
 */
function keepInside(world: World, rules: Rules, sys: StarSystem): void {
  const radius = systemRadiusCells(world, rules, sys);
  const bounce = rules.physics.edgeBounce;
  const box = mapBox(world.gas);
  const x = box.x0 + fitCenter(sys.x - box.x0, radius, box.x1 - box.x0);
  const y = box.y0 + fitCenter(sys.y - box.y0, radius, box.y1 - box.y0);
  if (x !== sys.x) sys.vx = Math.sign(x - sys.x) * Math.abs(sys.vx) * bounce;
  if (y !== sys.y) sys.vy = Math.sign(y - sys.y) * Math.abs(sys.vy) * bounce;
  sys.x = x;
  sys.y = y;
}

/** Pone cada estrella del sistema en su sitio sobre los raíles, con la velocidad del centro. */
export function placeMembers(world: World, rules: Rules, sys: StarSystem): void {
  const core = coreOf(sys);
  const a = core[0] ? findBody(world, core[0].id) : undefined;
  const b = core[1] ? findBody(world, core[1].id) : undefined;
  const put = (body: Body, r: number, angle: number) => {
    body.x = sys.x + Math.cos(angle) * r;
    body.y = sys.y + Math.sin(angle) * r;
    body.vx = sys.vx;
    body.vy = sys.vy;
  };
  if (a && b) {
    const sep = mapRadiusCells(core[0]!.sepAU, 0, rules);
    const [ra, rb] = pairRadii(sep, a.mass, b.mass);
    put(a, ra, core[0]!.angle);
    put(b, rb, core[0]!.angle + Math.PI);
  } else if (a ?? b) {
    put((a ?? b)!, 0, 0);
  }
  for (const m of sys.members) {
    if (m.level === 0) continue;
    const body = findBody(world, m.id);
    if (body) put(body, mapRadiusCells(m.sepAU, m.level, rules), m.angle);
  }
  for (const body of systemBodies(world, sys)) body.companionL = companionLight(world, rules, body);
}

/**
 * Tras mover los cuerpos un paso: el centro toma la velocidad media (por masa) de sus estrellas,
 * que ya lleva los tirones de fuera; avanza, las estrellas giran y se recolocan.
 */
export function moveSystems(world: World, rules: Rules, seconds: number): void {
  for (const sys of world.systems) {
    const bodies = systemBodies(world, sys);
    const mass = bodies.reduce((s, b) => s + b.mass, 0);
    if (mass > 0) {
      sys.vx = bodies.reduce((s, b) => s + b.vx * b.mass, 0) / mass;
      sys.vy = bodies.reduce((s, b) => s + b.vy * b.mass, 0) / mass;
    }
    sys.x += sys.vx;
    sys.y += sys.vy;
    keepInside(world, rules, sys);
    for (const m of sys.members) m.angle += turnRate(m.level, rules) * seconds;
    // La pareja central gira junta: las dos llevan el ángulo de la primera.
    const core = coreOf(sys);
    if (core.length === 2) core[1]!.angle = core[0]!.angle;
    placeMembers(world, rules, sys);
  }
}
