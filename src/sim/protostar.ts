// Comprimir: el gas bajo el dedo se junta en una protoestrella. Al soltar, si tiene masa
// suficiente se enciende (o se queda en enana marrón); si no, el gas vuelve a su celda.
// Comprimir encima de una estrella ya existente la alimenta en vez de crear otra.
import type { Rules } from '../rules/config';
import { ignitionMass } from '../rules/stars';
import { feedWhiteDwarf } from './accretion';
import { displayName, type Body } from './bodies';
import { formBirthSystem, splitProtostar } from './multiples';
import { startDisk } from './planets';
import {
  addComposition,
  cellKey,
  emptyComposition,
  forEachInCircle,
  takeFraction,
  type Composition,
} from './gas';
import { retype } from './star';
import { absorbSeeds, markSeeds, mergeSeeds, seedsIn } from './seeds';
import { addStar, emit, type World } from './state';

export interface Protostar {
  x: number;
  y: number;
  /** Masa en soles. */
  mass: number;
  /** Gas recogido (en densidad, 8 grupos). */
  composition: Composition;
  /** Elementos sembrados a mano en el gas recogido. */
  seeded?: number[];
}

export function createProtostar(x: number, y: number): Protostar {
  return { x, y, mass: 0, composition: emptyComposition() };
}

/**
 * Junta en la protoestrella una fracción del gas del círculo de compressRadius alrededor de (x, y).
 * La protoestrella sigue al dedo. Devuelve los soles recogidos.
 */
export function gatherGas(
  world: World,
  rules: Rules,
  proto: Protostar,
  x: number,
  y: number,
  fraction: number,
): number {
  proto.x = x;
  proto.y = y;
  proto.seeded = mergeSeeds(proto.seeded, seedsIn(world, x, y, rules.gas.compressRadius));
  let taken = 0;
  forEachInCircle(world.gas, x, y, rules.gas.compressRadius, (i, weight) => {
    taken += takeFraction(world.gas, i, fraction * weight, proto.composition);
  });
  const solar = taken * rules.gas.gasToSolar;
  proto.mass += solar;
  return solar;
}

/** Fracción a recoger en dtSeconds con el ritmo exponencial de compressRate. */
export function compressFraction(rules: Rules, dtSeconds: number): number {
  return 1 - Math.exp(-rules.gas.compressRate * Math.max(0, dtSeconds));
}

/**
 * Comprimir encima de una estrella que ya existe la alimenta: el gas del círculo alrededor de
 * (x, y) pasa a su masa y su tipo se recalcula al momento. Devuelve los soles añadidos.
 */
export function feedStar(
  world: World,
  rules: Rules,
  star: Body,
  x: number,
  y: number,
  fraction: number,
): number {
  absorbSeeds(world, star, x, y, rules.gas.compressRadius);
  let taken = 0;
  forEachInCircle(world.gas, x, y, rules.gas.compressRadius, (i, weight) => {
    taken += takeFraction(world.gas, i, fraction * weight, star.composition);
  });
  const solar = taken * rules.gas.gasToSolar;
  star.mass += solar;
  // Alimentarla deprisa la calienta y la engorda sin novas (así se llega a la Ia).
  feedWhiteDwarf(star, solar, rules, false);
  retype(star, rules);
  return solar;
}

/** Al terminar de alimentar una estrella, apunta en el diario cuánto creció (`star_grew`). */
export function finishFeeding(world: World, star: Body, fromMass: number, fromType: string): void {
  if (star.mass <= fromMass) return;
  emit(world, {
    type: 'star_grew',
    id: star.id,
    mass: star.mass,
    starType: star.type,
    fromMass,
    fromType,
    x: star.x,
    y: star.y,
  });
}

export type ProtostarOutcome = 'star' | 'brown_dwarf' | 'dispersed';

/** Qué saldrá de una protoestrella con esta masa. */
export function protostarOutcome(mass: number, rules: Rules): ProtostarOutcome {
  if (mass >= ignitionMass(rules)) return 'star';
  if (mass >= rules.stars.brownDwarfMinMass) return 'brown_dwarf';
  return 'dispersed';
}

/**
 * Resuelve la protoestrella al soltar el dedo. Crea la estrella (o enana marrón) con toda la masa
 * recogida y emite `star_born`; si no llega al mínimo, devuelve el gas a la celda del centro.
 */
export function releaseProtostar(world: World, rules: Rules, proto: Protostar): Body | null {
  const outcome = protostarOutcome(proto.mass, rules);
  if (outcome === 'dispersed') {
    const g = world.gas;
    const cx = Math.min(g.maxX - 1, Math.max(g.minX, Math.floor(proto.x)));
    const cy = Math.min(g.maxY - 1, Math.max(g.minY, Math.floor(proto.y)));
    addComposition(world.gas, cellKey(cx, cy), proto.composition);
    proto.mass = 0;
    proto.composition = emptyComposition();
    markSeeds(world, proto.seeded ?? [], cx + 0.5, cy + 0.5, 0.5);
    proto.seeded = undefined;
    return null;
  }
  const star = addStar(
    world,
    { mass: proto.mass, x: proto.x, y: proto.y, composition: proto.composition },
    rules,
  );
  // A veces la nube se parte y nacen dos o más estrellas que giran juntas.
  const family = splitProtostar(world, rules, star);
  for (const s of family) {
    if (proto.seeded?.length) s.seeded = [...proto.seeded];
    emit(world, {
      type: 'star_born',
      id: s.id,
      mass: s.mass,
      // `type` ya es el tipo de evento, así que el tipo de estrella va en `starType`.
      starType: s.type,
      generation: s.generation,
      name: displayName(s),
      x: s.x,
      y: s.y,
    });
  }
  formBirthSystem(world, rules, family);
  for (const s of family) startDisk(world, rules, s);
  proto.mass = 0;
  proto.composition = emptyComposition();
  proto.seeded = undefined;
  return star;
}
