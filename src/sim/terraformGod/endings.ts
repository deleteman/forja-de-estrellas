// Lo que acaba con una obra de terraformación y con su colonia (anexo 1 § 4): el mundo tirado a un
// agujero negro, empujado fuera del sistema o metido en un choque. Se lee del diario (terraform.ts,
// por `world.terraformSeq`), porque esos poderes llegan al terminar su animación. Cada final es una
// entrada de GOD_ENDINGS: qué evento lo trae y la causa con la que falla la obra.
import type { Rules } from '../../rules/config';
import { findCiv, leavePlanet, planetCivIds } from '../civ';
import type { SimEvent } from '../events';
import { endLife } from '../lifeState';
import { planetName, rememberPlanet, type Planet } from '../planets';
import { emit, findBody, type World } from '../state';

export interface GodEnding {
  /** Causa de `terraform_failed`. */
  cause: string;
  /** ¿Este evento le pasa al planeta `planetId`? */
  hits(e: SimEvent, planetId: number): boolean;
}

export const GOD_ENDINGS: readonly GodEnding[] = [
  {
    cause: 'swallowed',
    hits: (e, id) => e.type === 'planet_destroyed' && e.cause === 'black_hole' && e.id === id,
  },
  {
    cause: 'pushed',
    hits: (e, id) => e.type === 'planet_ejected' && e.cause === 'push' && e.id === id,
  },
  {
    cause: 'impact',
    hits: (e, id) => e.type === 'planet_impact' && (e.strikerId === id || e.targetId === id),
  },
];

export function endingFor(e: SimEvent, planetId: number): GodEnding | undefined {
  return GOD_ENDINGS.find((g) => g.hits(e, planetId));
}

/**
 * La colonia de `civId` en el planeta se pierde con la obra: su vida (si era la única
 * civilización) o su pueblo, y la base de una luna helada.
 */
export function loseColony(
  world: World,
  rules: Rules,
  p: Planet,
  civId: number,
  cause: string,
): void {
  const base = p.moon?.base;
  if (base?.civId === civId) {
    delete p.moon!.base;
    rememberPlanet(p, { year: world.year, kind: 'base_lost', who: findCiv(world, civId)?.name });
    const host = findBody(world, p.hostId);
    emit(world, {
      type: 'moon_base_lost',
      id: p.id,
      civId,
      name: planetName(p),
      x: host?.x,
      y: host?.y,
    });
  }
  if (!p.life || !planetCivIds(p).includes(civId)) return;
  if (planetCivIds(p).every((id) => id === civId)) endLife(world, rules, p, cause);
  else leavePlanet(world, p, civId);
}
