// Qué grupos de animales tiene un planeta (fase 11, hito 7): los puntos de lejos (manadas del pasto
// y del resto de la tierra, peces, aves y ballenas de surfaceDecor) con la especie que toca a su
// bioma y a la etapa de la vida del planeta, sus depredadores cerca y, junto a cada pueblo que ya
// domestica (life.abilities.domesticate), un rebaño. Puro y con semilla: misma escena, mismos grupos.
import type { FaunaRules } from '../../rules/config';
import {
  domesticates,
  groupSize,
  predatorFor,
  speciesFor,
  type GroupKind,
  type Medium,
} from '../../rules/fauna';
import { hashSeed } from '../../rules/names';
import type { BiomeDef } from '../../rules/surface';
import type { FaunaGroup } from './wildlife';

export interface GroupsInput {
  cols: number;
  rows: number;
  /** Bioma de cada casilla (índice en `biomes`) y lo que ha crecido encima (-1 nada). */
  biome: ArrayLike<number>;
  growth: ArrayLike<number>;
  biomes: readonly BiomeDef[];
  /** Puntos de lejos (rules/surfaceDecor.ts). */
  decor: {
    herds: readonly number[];
    wild: readonly number[];
    fish: readonly number[];
    birds: readonly number[];
    whales: readonly number[];
    urban: ArrayLike<number>;
    roads: ArrayLike<number>;
  };
  /** Pueblos con su etapa (índice en life.stages) y su radio en casillas. */
  towns: ReadonlyArray<{ tile: number; stage: number; radius: number }>;
  /** Etapa de la vida del planeta (índice en life.stages). */
  stage: number;
  stageIds: readonly string[];
  abilities: { domesticate: string };
  fauna: Pick<FaunaRules, 'predatorChance' | 'predatorOffset'>;
  seed: number;
  planetId: number;
  walkable(k: number, on: Medium): boolean;
}

const SALT: Record<GroupKind | 'tame', number> = {
  herd: 0x4e2,
  school: 0xf15,
  flock: 0xb1d,
  pod: 0x3a1,
  tame: 0x7a3,
};

/** El bioma que se ve en la casilla k: lo que ha crecido o, si nada, el del suelo. */
function biomeAt(input: GroupsInput, k: number): string {
  const g = input.growth[k] ?? -1;
  return input.biomes[g >= 0 ? g : (input.biome[k] ?? -1)]?.id ?? '';
}

/** Casilla a `d` casillas de k en la dirección `angle` (da la vuelta a lo ancho; null fuera). */
function offset(input: GroupsInput, k: number, angle: number, d: number): number | null {
  const { cols, rows } = input;
  const i = (k % cols) + Math.round(Math.cos(angle) * d);
  const j = Math.floor(k / cols) + Math.round(Math.sin(angle) * d);
  if (j < 0 || j >= rows) return null;
  return j * cols + (((i % cols) + cols) % cols);
}

/** Un grupo en la casilla k con su especie y, si le toca, sus depredadores; null si nada vive ahí. */
function groupAt(input: GroupsInput, kind: GroupKind, k: number, tame: boolean): FaunaGroup | null {
  const rnd = (salt: number) =>
    hashSeed(input.seed, input.planetId, k, tame ? SALT.tame : SALT[kind], salt) / 4294967296;
  const where = {
    kind,
    biome: biomeAt(input, k),
    stage: input.stage,
    stageIds: input.stageIds,
    tame,
  };
  const species = speciesFor(where, rnd(1));
  if (!species) return null;
  const group: FaunaGroup = {
    key: `${tame ? 'tame' : kind}:${k}`,
    kind,
    tile: k,
    species,
    size: groupSize(species, rnd(2)),
    predator: null,
    predators: 0,
    lair: k,
    tame,
  };
  if (tame || rnd(3) >= input.fauna.predatorChance) return group;
  const predator = predatorFor(species, where, rnd(4));
  if (!predator) return group;
  // Esperan a un lado, a predatorOffset casillas, donde puedan estar.
  const angle = rnd(5) * Math.PI * 2;
  for (let d = Math.round(input.fauna.predatorOffset); d >= 0; d--) {
    const lair = offset(input, k, angle, d);
    if (lair !== null && input.walkable(lair, predator.on)) {
      group.lair = lair;
      break;
    }
  }
  group.predator = predator;
  group.predators = groupSize(predator, rnd(6));
  return group;
}

/** El rebaño de un pueblo: en tierra libre justo fuera de él, en una dirección con semilla. */
function tameNear(input: GroupsInput, town: { tile: number; radius: number }): number | null {
  const { decor } = input;
  const start = hashSeed(input.seed, input.planetId, town.tile, SALT.tame) / 4294967296;
  for (let d = town.radius + 1; d <= town.radius + 2; d++) {
    for (let n = 0; n < 8; n++) {
      const k = offset(input, town.tile, (start + n / 8) * Math.PI * 2, d);
      if (k === null || decor.urban[k] || decor.roads[k]) continue;
      if (input.walkable(k, 'land')) return k;
    }
  }
  return null;
}

/** Todos los grupos de animales de un planeta. */
export function faunaGroups(input: GroupsInput): FaunaGroup[] {
  const out: FaunaGroup[] = [];
  const add = (kind: GroupKind, tiles: readonly number[]) => {
    for (const k of tiles) {
      const g = groupAt(input, kind, k, false);
      if (g) out.push(g);
    }
  };
  add('herd', input.decor.herds);
  add('herd', input.decor.wild);
  add('school', input.decor.fish);
  add('flock', input.decor.birds);
  add('pod', input.decor.whales);
  const seen = new Set(out.map((g) => g.key));
  for (const town of input.towns) {
    if (!domesticates(town.stage, input.stageIds, input.abilities)) continue;
    const k = tameNear(input, town);
    if (k === null) continue;
    const g = groupAt(input, 'herd', k, true);
    if (g && !seen.has(g.key)) {
      seen.add(g.key);
      out.push(g);
    }
  }
  return out;
}
