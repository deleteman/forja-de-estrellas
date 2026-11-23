// Pestaña «Nombres» del diario: lo que tiene nombre, por grupos, con su estado actual. Lo que ya
// no existe sale atenuado con el año en que desapareció; tocar lo que existe lleva a ello.
import type { Rules } from '../../rules/config';
import { NAMED_KINDS, namedExists, type NamedEntry, type NamedKind } from '../../journal/named';
import { displayName } from '../../sim/bodies';
import { civPlace, findCiv } from '../../sim/civ';
import { stuckReason } from '../ui/stuckText';
import { findPlanet } from '../../sim/planets';
import { findBody, type World } from '../../sim/state';
import { planetLook } from '../planetLook';
import { starKindLabel } from './systemView';

export const NAMED_GROUPS: Record<NamedKind, string> = {
  star: 'Estrellas y restos',
  planet: 'Planetas',
  civ: 'Civilizaciones',
};

/** Una fila de la lista: el título de un grupo o una entrada. */
export type NamedRow = { header: string } | { entry: NamedEntry };

/** Las entradas con el título de su grupo delante (solo los grupos que tienen algo). */
export function namedRows(entries: readonly NamedEntry[]): NamedRow[] {
  const rows: NamedRow[] = [];
  for (const kind of NAMED_KINDS) {
    const group = entries.filter((e) => e.kind === kind);
    if (group.length === 0) continue;
    rows.push({ header: NAMED_GROUPS[kind] });
    for (const entry of group) rows.push({ entry });
  }
  return rows;
}

/**
 * Adónde lleva tocar una entrada (del índice o del diario): un punto del mapa, una estrella en el
 * mapa con su ficha, la vista de un sistema o la ficha de un planeta en su sistema.
 */
export type NamedTarget =
  | { kind: 'point'; x: number; y: number }
  | { kind: 'star'; starId: number }
  | { kind: 'system'; starId: number }
  | { kind: 'planet'; planetId: number; hostId: number };

export function namedTarget(world: World, e: NamedEntry): NamedTarget | null {
  if (!namedExists(world, e.kind, e.id)) return null;
  switch (e.kind) {
    case 'star': {
      const b = findBody(world, e.id)!;
      return { kind: 'point', x: b.x, y: b.y };
    }
    case 'planet': {
      const p = findPlanet(world, e.id);
      if (p) return { kind: 'planet', planetId: p.id, hostId: p.hostId };
      const rogue = world.rogues.find((r) => r.planet.id === e.id)!;
      return { kind: 'point', x: rogue.x, y: rogue.y };
    }
    case 'civ': {
      // Su planeta (el natal, o el primero que le quede) con su ficha en la vista del sistema;
      // si no, la vista de uno de sus sistemas.
      const civ = findCiv(world, e.id)!;
      const { planet, host } = civPlace(world, civ);
      if (planet && host) return { kind: 'planet', planetId: planet.id, hostId: host.id };
      const system = civ.systems.find((id) => findBody(world, id));
      return system !== undefined ? { kind: 'system', starId: system } : null;
    }
  }
}

/** Por qué no avanza una civilización que sigue viva («falta cobre»), o null. */
export function namedStuck(world: World, e: NamedEntry): string | null {
  if (e.kind !== 'civ' || !namedExists(world, e.kind, e.id)) return null;
  const civ = findCiv(world, e.id);
  return civ ? stuckReason(civ) : null;
}

/** Estado actual en pocas palabras: «Gigante roja», «Oceánico, de Sol», «Espacial, 3 sistemas». */
export function namedStatus(world: World, rules: Rules, e: NamedEntry): string {
  if (!namedExists(world, e.kind, e.id)) return 'ya no existe';
  switch (e.kind) {
    case 'star':
      return starKindLabel(findBody(world, e.id)!);
    case 'planet': {
      const p = findPlanet(world, e.id);
      if (!p) return 'errante';
      const host = findBody(world, p.hostId);
      const look = planetLook(p.type).label;
      return host ? `${look}, de ${displayName(host)}` : look;
    }
    case 'civ': {
      const civ = findCiv(world, e.id)!;
      const stage = rules.life.stages[civ.stage]?.label ?? '';
      const n = civ.systems.length;
      const base = n > 1 ? `${stage}, ${n} sistemas` : stage;
      const stuck = stuckReason(civ);
      return stuck ? `${base} · atascada: ${stuck}` : base;
    }
  }
}
