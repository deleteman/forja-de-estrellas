// Las civilizaciones se defienden de las catástrofes que pasan solas (anexo 1 § 5), según su etapa
// (`life.abilities`): una Electrónica ve venir el supervolcán `supervolcano.warnMy` M años antes y
// evacúa la zona; una Espacial desvía los asteroides del cinturón que van a su planeta natal y una
// Interestelar los de todos sus planetas. Cada defensa es una entrada de DEFENSES; nadie puede
// con el bombardeo temprano. Lo que pasa se publica como `civ_defended` y entra en la historia.
import type { Rules } from '../../rules/config';
import { hasAbility, type Ability } from '../../rules/civs';
import type { Body } from '../bodies';
import { findCiv, planetCivIds, type Civ } from '../civ';
import { planetName, rememberPlanet, type Planet } from '../planets';
import { emit, type World } from '../state';

/** Las catástrofes de las que alguien se puede defender. */
export type Guarded = 'supervolcano' | 'belt_impact';

export interface Defense {
  id: string;
  guards: Guarded;
  ability: Ability;
  /** ¿Cubre a este planeta la civilización `civ` que vive en él? */
  covers(civ: Civ, p: Planet): boolean;
}

export const DEFENSES: readonly Defense[] = [
  { id: 'evacuate', guards: 'supervolcano', ability: 'predictEruption', covers: () => true },
  {
    id: 'deflect_home',
    guards: 'belt_impact',
    ability: 'deflectHome',
    covers: (civ, p) => civ.homeId === p.id,
  },
  { id: 'deflect_all', guards: 'belt_impact', ability: 'deflectAll', covers: () => true },
];

/** Quién defiende el planeta de `guards` y con qué (la civilización de etapa más alta), o null. */
export function defenderOf(
  world: World,
  rules: Rules,
  p: Planet,
  guards: Guarded,
): { civ: Civ; defense: Defense } | null {
  let best: { civ: Civ; defense: Defense } | null = null;
  for (const id of planetCivIds(p)) {
    const civ = findCiv(world, id);
    if (!civ || (best && best.civ.stage >= civ.stage)) continue;
    const defense = DEFENSES.find(
      (d) => d.guards === guards && hasAbility(civ.stage, d.ability, rules) && d.covers(civ, p),
    );
    if (defense) best = { civ, defense };
  }
  return best;
}

/** Apunta y publica una defensa (`civ_defended`), con lo que traiga cada caso en `extra`. */
export function recordDefense(
  world: World,
  p: Planet,
  host: Body,
  civ: Civ,
  defense: Defense,
  extra: Record<string, unknown> = {},
): void {
  rememberPlanet(p, { year: world.year, kind: 'defended', value: defense.guards, who: civ.name });
  emit(world, {
    type: 'civ_defended',
    kind: defense.guards,
    defense: defense.id,
    civId: civ.id,
    civ: civ.name,
    id: p.id,
    hostId: p.hostId,
    planet: planetName(p),
    x: host.x,
    y: host.y,
    ...extra,
  });
}
