// Poner vida en una casilla de la superficie (fase 5, sección 7 del GDD). Cada herramienta es una
// entrada de LIFE_PLACERS: Microbios (en el mar; es Sembrar vida con sus mismas condiciones),
// Animales (necesita microbios y los elementos de la vida compleja: la adelanta) y Tribu (necesita
// vida compleja y tierra: funda la civilización en esa casilla, con `civ_born`). Ninguna se salta
// los elementos. La casilla queda como punto de partida de la vida o capital del pueblo.
import type { Rules } from '../rules/config';
import { missingElements, stageAt, stageIndex } from '../rules/life';
import type { SurfaceMap } from '../rules/surface';
import { createCiv } from './civ';
import { seedCheck, seedLife, type SeedCheck } from './lifePowers';
import { planetName, rememberPlanet, type Planet } from './planets';
import { emit, findBody, type World } from './state';

/** Por qué no se pudo (o `ok`). */
export type PlaceOutcome =
  | 'ok'
  | 'needs_sea'
  | 'needs_land'
  | 'has_life'
  | 'needs_microbes'
  | 'needs_complex'
  | 'missing'
  | 'died'
  | 'no_star';

export interface PlaceResult {
  outcome: PlaceOutcome;
  /** Elementos que faltan (`missing`). */
  missing?: number[];
  /** Qué le faltó a la vida sembrada que murió (`died`). */
  unfit?: SeedCheck;
}

export interface LifePlacer {
  place(world: World, rules: Rules, p: Planet, map: SurfaceMap, tile: number): PlaceResult;
}

const isSea = (map: SurfaceMap, k: number) => map.rel[k]! < 0;

export const LIFE_PLACERS: Record<string, LifePlacer> = {
  /** Microbios: Sembrar vida desde esta casilla del mar. */
  microbes: {
    place(world, rules, p, map, tile) {
      if (p.life) return { outcome: 'has_life' };
      if (!isSea(map, tile)) return { outcome: 'needs_sea' };
      const check = seedCheck(world, rules, p) ?? undefined;
      const result = seedLife(world, rules, p);
      if (result === 'no_star') return { outcome: 'no_star' };
      if (result === 'died') return { outcome: 'died', unfit: check };
      p.life!.tile = tile;
      return { outcome: 'ok' };
    },
  },
  /** Animales: los microbios pasan a vida compleja, si tiene sus elementos. */
  animals: {
    place(world, rules, p, _map, tile) {
      const next = stageIndex('complex', rules);
      if (!p.life || p.life.stage < next - 1) return { outcome: 'needs_microbes' };
      if (p.life.stage >= next) return { outcome: 'has_life' };
      const missing = missingElements(stageAt(next, rules)?.requires, p.elements);
      if (missing.length > 0) return { outcome: 'missing', missing };
      const host = findBody(world, p.hostId);
      if (!host) return { outcome: 'no_star' };
      p.life.stage = next;
      p.life.stageYears = 0;
      p.life.tile ??= tile;
      const label = stageAt(next, rules)?.label;
      rememberPlanet(p, { year: world.year, kind: 'civ_stage', value: label, from: 'up' });
      emit(world, {
        type: 'civ_stage',
        civId: null,
        id: p.id,
        hostId: host.id,
        stage: stageAt(next, rules)?.id,
        stageIndex: next,
        label,
        name: planetName(p),
        cause: 'placed',
        unstuck: false,
        x: host.x,
        y: host.y,
      });
      return { outcome: 'ok' };
    },
  },
  /** Tribu: nace la civilización con su capital en esta casilla de tierra. */
  tribe: {
    place(world, rules, p, map, tile) {
      const civFrom = stageIndex(rules.life.civFrom, rules);
      if (p.life?.civId != null) return { outcome: 'has_life' };
      if (!p.life || p.life.stage < civFrom - 1) return { outcome: 'needs_complex' };
      if (isSea(map, tile)) return { outcome: 'needs_land' };
      const missing = missingElements(stageAt(civFrom, rules)?.requires, p.elements);
      if (missing.length > 0) return { outcome: 'missing', missing };
      const host = findBody(world, p.hostId);
      if (!host) return { outcome: 'no_star' };
      const civ = createCiv(world, rules, p, host);
      if (!civ) return { outcome: 'needs_complex' };
      p.life.peoples = [{ civId: civ.id, tile, since: world.year }];
      return { outcome: 'ok' };
    },
  },
};

/** Pone la vida `kind` en la casilla `tile` del planeta (con su mapa de superficie). */
export function placeLife(
  world: World,
  rules: Rules,
  p: Planet,
  map: SurfaceMap,
  kind: string,
  tile: number,
): PlaceResult {
  const placer = LIFE_PLACERS[kind];
  if (!placer || map.banded || tile < 0 || tile >= map.rel.length) return { outcome: 'no_star' };
  return placer.place(world, rules, p, map, tile);
}
