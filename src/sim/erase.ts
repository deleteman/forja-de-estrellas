// Borrar cuerpo (poder de Destruir): lo que pasa en la simulación al quitar una estrella, un
// agujero negro o un planeta. Nada desaparece «porque sí»:
// - Una estrella (o enana blanca, o de neutrones) se deshace en gas con su misma composición, sin
//   fabricar elementos nuevos: la masa del universo se conserva (`star_erased`).
// - Un agujero negro se evapora de golpe en un destello (radiación de Hawking acelerada); lo que
//   se tragó no vuelve (`black_hole_evaporated`).
// - Los planetas de una estrella borrada salen despedidos: ya no hay gravedad que los sujete.
// - Un planeta borrado se deshace (`planet_destroyed` con causa `erased`).
import type { Rules } from '../rules/config';
import { GROUP_COUNT } from '../rules/groups';
import { displayName, type Body } from './bodies';
import { addComposition, forEachInCircle } from './gas';
import { markSeeds } from './seeds';
import { destroyPlanet, ejectPlanet, planetsOf, removeBeltsOf, type Planet } from './planets';
import { emit, findBody, removeBody, type World } from './state';

/**
 * Composición del gas en que se deshace un cuerpo de `mass` soles: la del gas del que nació,
 * escalada a su masa. Sin composición guardada, gas primordial.
 */
export function dissolvedComposition(body: Body, rules: Rules): number[] {
  const amount = body.mass / rules.gas.gasToSolar;
  const comp = body.composition ?? [];
  let total = 0;
  for (let g = 0; g < GROUP_COUNT; g++) total += Math.max(0, comp[g] ?? 0);
  if (total <= 0) return rules.gas.primordial.map((f) => f * amount);
  // Las marcas (linaje, carbono, hierro) se escalan igual: siguen diciendo lo mismo del gas.
  return comp.map((v) => Math.max(0, v) * (amount / total));
}

/** Los planetas de la estrella salen despedidos del sistema. */
function freePlanets(world: World, star: Body): number {
  const planets = planetsOf(world, star.id);
  for (const p of planets) ejectPlanet(world, p, 'host_erased', star.x, star.y);
  removeBeltsOf(world, star.id);
  return planets.length;
}

/** Borra una estrella o un agujero negro con su efecto. */
export function eraseBody(world: World, rules: Rules, body: Body): void {
  if (!world.bodies.includes(body)) return;
  const planets = freePlanets(world, body);
  removeBody(world, body.id);
  if (body.phase === 'black_hole') {
    emit(world, {
      type: 'black_hole_evaporated',
      id: body.id,
      mass: body.mass,
      planets,
      name: displayName(body),
      x: body.x,
      y: body.y,
    });
    return;
  }
  const comp = dissolvedComposition(body, rules);
  const cells: Array<[number, number]> = [];
  let weight = 0;
  forEachInCircle(world.gas, body.x, body.y, rules.powers.eraseRadius, (i, w) => {
    cells.push([i, w]);
    weight += w;
  });
  markSeeds(world, body.seeded ?? [], body.x, body.y, rules.powers.eraseRadius);
  if (weight > 0) {
    for (const [i, w] of cells)
      addComposition(
        world.gas,
        i,
        comp.map((v) => (v * w) / weight),
      );
  }
  emit(world, {
    type: 'star_erased',
    id: body.id,
    mass: body.mass,
    starType: body.type,
    phase: body.phase,
    planets,
    name: displayName(body),
    x: body.x,
    y: body.y,
  });
}

/** Borra un planeta (y con él sus lunas y su vida). */
export function erasePlanet(world: World, p: Planet): void {
  const host = findBody(world, p.hostId);
  destroyPlanet(world, p, 'erased', host?.x, host?.y);
}
