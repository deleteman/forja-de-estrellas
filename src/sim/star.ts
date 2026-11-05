// Máquina de estados de las estrellas. Las transiciones de cada tipo viven en sim/fates/;
// aquí están las acciones comunes (cambiar de fase, morir) y el bucle que las aplica.
//
//   main_sequence → red_giant → nebula → white_dwarf          (tipo Sol y blanca)
//   main_sequence → iron_flash → supernova → neutron_star     (gigante azul)
//   main_sequence → iron_flash → supernova → black_hole       (hipergigante < 40 soles)
//   main_sequence → black_hole                                (colapso directo, ≥ 40 soles)
//   brown_dwarf (se apaga)        red_dwarf (no muere en una partida)
import type { Rules } from '../rules/config';
import { lifetimeMy, remnantMass, starTypeForMass } from '../rules/stars';
import { displayName, isLiving, type Body, type Phase } from './bodies';
import { eject } from './ejecta';
import { blastSystem } from './planets';
import { FATES, REMNANT_FATES } from './fates/registry';
import { touchEphemeral } from './lateElements';
import type { FateContext } from './fates/types';
import { emit, removeBody, type World } from './state';

export function lifetimeYears(star: Body, rules: Rules): number {
  return lifetimeMy(star.mass, rules) * 1e6;
}

/** Cambia de fase y lo apunta en el diario (`star_phase`). */
export function enterPhase(
  world: World,
  star: Body,
  phase: Phase,
  extra: Record<string, unknown> = {},
): void {
  star.phase = phase;
  star.phaseYears = 0;
  star.phaseSeconds = 0;
  emit(world, {
    type: 'star_phase',
    id: star.id,
    phase,
    mass: star.mass,
    starType: star.type,
    name: displayName(star),
    x: star.x,
    y: star.y,
    ...extra,
  });
}

/**
 * Recalcula el tipo de una estrella viva tras cambiar su masa (alimentarla, fusionarla...).
 * Una enana marrón que pasa de la masa de ignición se enciende, y al revés.
 */
export function retype(star: Body, rules: Rules): void {
  if (!isLiving(star)) return;
  star.type = starTypeForMass(star.mass, rules.stars.bands);
  if (star.phase === 'brown_dwarf' && star.type !== 'brown_dwarf') star.phase = 'main_sequence';
  else if (star.phase !== 'brown_dwarf' && star.type === 'brown_dwarf') star.phase = 'brown_dwarf';
}

/** La estrella muere: suelta su gas enriquecido y se convierte en su cadáver. */
export function die(
  ctx: FateContext,
  star: Body,
  factoryId: string,
  remnant: Phase,
  eventType: string,
): void {
  const { world, rules } = ctx;
  const original = star.mass;
  const core = remnantMass(original, rules);
  emit(world, {
    type: 'star_died',
    id: star.id,
    cause: eventType,
    mass: original,
    starType: star.type,
    name: displayName(star),
    x: star.x,
    y: star.y,
  });
  eject(world, rules, {
    factory: factoryId,
    x: star.x,
    y: star.y,
    mass: original - core,
    composition: star.composition,
    generation: star.generation,
    names: [displayName(star)],
    seeded: star.seeded,
  });
  star.mass = core;
  // La explosión arrasa su propio sistema (el colapso directo y la nebulosa, no).
  if (eventType === 'supernova') blastSystem(world, rules, star);
  if (eventType !== 'direct_collapse') {
    emit(world, {
      type: eventType,
      id: star.id,
      mass: original,
      remnant,
      name: displayName(star),
      x: star.x,
      y: star.y,
    });
  }
  if (remnant !== 'nebula') enterPhase(world, star, remnant, { cause: 'collapse' });
  else enterPhase(world, star, 'nebula');
}

/** Supernova de tipo Ia: la enana blanca explota entera y no deja nada. */
export function explodeIa(world: World, rules: Rules, star: Body, cause: string): void {
  removeBody(world, star.id);
  eject(world, rules, {
    factory: 'supernova_ia',
    x: star.x,
    y: star.y,
    mass: star.mass,
    composition: star.composition,
    generation: star.generation,
    names: [displayName(star)],
    seeded: star.seeded,
  });
  emit(world, {
    type: 'supernova_ia',
    id: star.id,
    cause,
    mass: star.mass,
    name: displayName(star),
    x: star.x,
    y: star.y,
  });
}

/** Avanza la edad de todos los cuerpos y aplica su destino. */
export function updateStars(world: World, rules: Rules, years: number, seconds: number): void {
  const ctx: FateContext = { world, rules, years, seconds };
  for (const star of [...world.bodies]) {
    if (!world.bodies.includes(star)) continue;
    star.age += years;
    star.phaseYears += years;
    star.phaseSeconds += seconds;
    const fate = isLiving(star) ? FATES[star.type] : REMNANT_FATES[star.phase];
    fate?.update(star, ctx);
  }
}

/**
 * Tocar una estrella: si está fundiendo hierro, cuenta para «Corazón de hierro»; si es una gigante
 * roja con un elemento efímero parpadeando, se lo queda el jugador.
 */
export function touchBody(world: World, rules: Rules, star: Body): void {
  if (star.phase === 'iron_flash') {
    emit(world, { type: 'iron_touched', id: star.id, mass: star.mass, x: star.x, y: star.y });
  }
  touchEphemeral(world, rules, star);
}
