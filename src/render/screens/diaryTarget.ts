// Adónde lleva tocar una entrada del diario: a lo más concreto que nombre y que todavía exista.
// Primero el planeta (vista de sistema con su ficha), luego el sistema, la civilización (su
// planeta natal), la estrella (mapa con su ficha) y, si no queda nada, el punto del mapa.
import { findCiv } from '../../sim/civ';
import type { SimEvent } from '../../sim/events';
import { findPlanet } from '../../sim/planets';
import { findBody, type World } from '../../sim/state';
import type { NamedTarget } from './namedList';

/** Qué es el `id` de cada tipo de evento (en el resto no se usa para navegar). */
const ID_IS: Record<string, 'planet' | 'star' | 'civ'> = {
  planet_destroyed: 'planet',
  planet_ejected: 'planet',
  planet_captured: 'planet',
  planet_named: 'planet',
  rogue_lost: 'planet',
  moon_formed: 'planet',
  moon_probed: 'planet',
  moon_base_lost: 'planet',
  moon_freed: 'planet',
  moon_thawed: 'planet',
  moon_crater: 'planet',
  life_started: 'planet',
  life_ended: 'planet',
  life_survived: 'planet',
  civ_stage: 'planet',
  planet_steered: 'planet',
  civ_exodus: 'planet',
  meteor_impact: 'planet',
  surface_plague: 'planet',
  drought: 'planet',
  climate_changed: 'planet',
  bombardment_started: 'planet',
  bombardment_ended: 'planet',
  supervolcano: 'planet',
  belt_impact: 'planet',
  flash_melt: 'planet',
  civ_defended: 'planet',
  star_born: 'star',
  star_named: 'star',
  body_lost: 'star',
  nebula: 'star',
  supernova: 'star',
  supernova_ia: 'star',
  nova: 'star',
  runaway_star: 'star',
  disk_formed: 'star',
  system_formed: 'star',
  system_grew: 'star',
  tidal_disruption: 'star',
  civ_born: 'civ',
  civ_died: 'civ',
  civ_named: 'civ',
};

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function idOf(e: SimEvent, kind: 'planet' | 'star' | 'civ'): number | null {
  return ID_IS[e.type] === kind ? num(e.id) : null;
}

function planetTarget(world: World, id: number | null): NamedTarget | null {
  if (id === null) return null;
  const p = findPlanet(world, id);
  if (p && findBody(world, p.hostId)) return { kind: 'planet', planetId: p.id, hostId: p.hostId };
  const rogue = world.rogues.find((r) => r.planet.id === id);
  return rogue ? { kind: 'point', x: rogue.x, y: rogue.y } : null;
}

export function diaryTarget(world: World, e: SimEvent): NamedTarget | null {
  // El `id` de los de ID_IS es lo más concreto (una luna, aunque `planetId` sea su planeta).
  const planet = planetTarget(world, idOf(e, 'planet') ?? num(e.planetId) ?? num(e.targetId));
  if (planet) return planet;

  const starId = num(e.starId) ?? num(e.hostId);
  if (starId !== null && findBody(world, starId)) return { kind: 'system', starId };

  const civIds = Array.isArray(e.ids) ? e.ids : [];
  const civ = findCiv(world, num(e.civId) ?? idOf(e, 'civ') ?? num(civIds[0]));
  if (civ) {
    const home = planetTarget(world, civ.homeId);
    if (home) return home;
    const system = civ.systems.find((id) => findBody(world, id));
    if (system !== undefined) return { kind: 'system', starId: system };
  }

  const star = idOf(e, 'star');
  const body = star !== null ? findBody(world, star) : undefined;
  if (body) return { kind: 'star', starId: body.id };

  const x = num(e.x);
  const y = num(e.y);
  return x !== null && y !== null ? { kind: 'point', x, y } : null;
}
