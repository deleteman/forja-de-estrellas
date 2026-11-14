// La gravedad de cada estrella se traga poco a poco el gas que tiene encima (el que driftGas le
// acerca), así que con el tiempo sus alrededores se quedan vacíos. Cuánto traga cada fase está en
// rules.json (`gas.accretion.perStep`); el agujero negro traga por su cuenta (fates/remnants.ts).
// A una enana blanca el gas tragado la calienta (le quita años de enfriamiento) y se acumula como
// combustible de nova (fates/remnants.ts lo quema). Nada aquí dibuja.
import type { Rules } from '../rules/config';
import { retype } from './star';
import type { Body } from './bodies';
import { densityAt, forEachInCircle, takeFraction } from './gas';
import { absorbSeeds } from './seeds';
import { emit, type World } from './state';

/** Fracción del gas de su zona que traga en cada paso una estrella en esa fase (0 si nada). */
export function accretionRate(phase: string, rules: Rules): number {
  return rules.gas.accretion.perStep[phase] ?? 0;
}

/**
 * Lo que le hace a una enana blanca recibir `solar` soles de gas (tragado, comprimido encima o
 * robado a su pareja): se calienta y, si `fuel`, junta combustible para la próxima nova.
 */
export function feedWhiteDwarf(star: Body, solar: number, rules: Rules, fuel = true): void {
  if (star.phase !== 'white_dwarf' || solar <= 0) return;
  const heat = solar * rules.remnants.whiteDwarfCooling.heatMyPerSolar * 1e6;
  star.phaseYears = Math.max(0, star.phaseYears - heat);
  if (fuel) star.novaFuel = (star.novaFuel ?? 0) + solar;
}

/**
 * Una estrella traga el gas de su zona en este paso, solo lo que pasa de hazeDensity (el velo casi
 * invisible del mapa no la alimenta). Devuelve los soles tragados.
 */
export function accrete(world: World, rules: Rules, star: Body): number {
  const rate = accretionRate(star.phase, rules);
  if (rate <= 0) return 0;
  const { gas } = world;
  const floor = rules.gas.hazeDensity;
  let eaten = 0;
  forEachInCircle(gas, star.x, star.y, rules.gas.accretion.radius, (i, weight) => {
    const d = densityAt(gas, i);
    if (d <= floor) return;
    eaten += takeFraction(gas, i, (rate * weight * (d - floor)) / d, star.composition);
  });
  if (eaten <= 0) return 0;
  absorbSeeds(world, star, star.x, star.y, rules.gas.accretion.radius);
  const solar = eaten * rules.gas.gasToSolar;
  const fromType = star.type;
  const fromMass = star.mass;
  star.mass += solar;
  if (star.phase === 'white_dwarf') feedWhiteDwarf(star, solar, rules);
  else retype(star, rules);
  // Solo se apunta si engordar le cambia el tipo (si no, serían miles de entradas).
  if (star.type !== fromType) {
    emit(world, {
      type: 'star_grew',
      id: star.id,
      mass: star.mass,
      starType: star.type,
      fromMass,
      fromType,
      accretion: true,
      x: star.x,
      y: star.y,
    });
  }
  return solar;
}

/** Cada paso: todas las estrellas tragan el gas que tienen encima. */
export function updateAccretion(
  world: World,
  rules: Rules,
  bodies: readonly Body[] = world.bodies,
): void {
  for (const star of bodies) accrete(world, rules, star);
}
