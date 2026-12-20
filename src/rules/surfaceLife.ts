// La vida vista en la superficie (sección 7 del GDD): microbios que tiñen el mar, pastos y bosques
// que cubren la tierra fértil y, desde Tribus, ciudades con fronteras. Funciones puras: todo sale
// de la semilla del planeta y de cuánto tiempo lleva cada cosa, así que un planeta que nadie mira
// no gasta nada y al entrar se «pone al día» solo. No se guarda nada de esto.
//
// Cómo se extiende: cada casilla tiene un coste al azar (con semilla) y la vida llega antes a las
// casillas con el camino más barato desde donde empezó (Dijkstra). Una fracción de 0 a 1 dice
// cuántas casillas, en ese orden, tiene ya.
import surfaceJson from '../../data/surface.json';
import type { SurfaceLifeRules, SurfaceRules } from './config';
import { NAMES, hashSeed, makeName, seededRandom, type NameParts } from './names';
import {
  SURFACE,
  biomeFits,
  latitude,
  neighbors,
  tileDistance,
  tileTemp,
  type BiomeDef,
  type SurfaceMap,
} from './surface';

export { neighbors, tileDistance } from './surface';
import { byRiver, rivers } from './rivers';

/** Cómo se ven las ciudades de cada etapa (data/surface.json, `stages`). */
export interface StageLook {
  /** Color de sus luces de noche. */
  light: string;
  /** 1: chozas; 2: pueblo o ciudad; 3: ciudad grande. */
  size: number;
  smoke?: boolean;
  satellites?: boolean;
  ships?: boolean;
  /** Campos de cultivo alrededor, caminos entre sus ciudades, puertos y luces en los caminos. */
  fields?: boolean;
  roads?: boolean;
  ports?: boolean;
  roadLights?: boolean;
  /** Ciudad bajo una cúpula de cristal (el dibujo de la Galáctica sin tiles). */
  dome?: boolean;
  /** Color de la baliza que late encima de cada ciudad (la Galáctica). */
  beacon?: string;
}

export interface SurfaceLifeLook {
  microbeTint: string;
  /** Cuánto tiñen los microbios el mar y una frontera su territorio (0..1). */
  tintShare: number;
  territoryShare: number;
  /** Tras una guerra nuclear: tono de la tierra radiactiva, cuánto, y brillo de los cráteres. */
  falloutTint: string;
  falloutShare: number;
  craterGlow: string;
  /** Tras una supernova o un rayo gamma: tono marrón de la superficie arrasada y cuánto. */
  scorchTint: string;
  scorchShare: number;
  /** Lo que da vida al mapa: brillo del mar, peces, manadas, árboles, campos, caminos, ciudad. */
  shimmer: string;
  fish: string;
  herd: string;
  /** Nubes (vista de superficie, rules/weather.ts) y ríos (rules/rivers.ts). */
  cloud: string;
  river: string;
  /** Aves, ballenas con su chorro de agua y la llama de las naves que despegan. */
  bird: string;
  whale: string;
  spout: string;
  rocketFlame: string;
  treeDark: string;
  treeLight: string;
  field: string;
  fieldDark: string;
  road: string;
  urban: string;
  urbanDark: string;
  port: string;
  boat: string;
  /** La espuma de la estela del barco (rules.json `surface.life.boat.wake`). */
  wake: string;
  roadLight: string;
  /** Volcán: roca, grietas de lava, su brillo y el humo. */
  volcanoRock: string;
  volcanoLava: string;
  volcanoGlow: string;
  smoke: string;
  /** Ciudades: tienda de las tribus, edificios, ventanas y bandera de la capital. */
  tent: string;
  building: string;
  buildingDark: string;
  window: string;
  flag: string;
}

const data = surfaceJson as unknown as {
  life: SurfaceLifeLook;
  stages: Record<string, StageLook>;
};
export const LIFE_LOOK = data.life;
export const STAGE_LOOKS = data.stages;

/**
 * El aspecto de las ciudades de la etapa `index` (de rules.life.stages): el suyo o, si surface.json
 * aún no lo tiene (una etapa nueva, como la Galáctica), el de la etapa anterior más alta que sí.
 */
export function stageLookAt(stages: readonly { id: string }[], index: number): StageLook | null {
  for (let i = Math.min(index, stages.length - 1); i >= 0; i--) {
    const look = STAGE_LOOKS[stages[i]!.id];
    if (look) return look;
  }
  return null;
}

/** Un pueblo de una civilización en el planeta: su capital (null: donde empezó la vida). */
export interface PeopleInput {
  civId: number;
  tile: number | null;
  /** Ciudades que tiene ahora. */
  cities: number;
  /**
   * Vive en cúpulas (life.abilities.surviveClimate): si no hay tierra fértil, funda en cualquier
   * tierra y, sin tierra, sobre el agua. Así se ven las colonias de los planetas hostiles.
   */
  domed?: boolean;
}

export interface LifeLayerInput {
  seed: number;
  planetId: number;
  /** Fracción del mar con microbios y de la tierra fértil con vida compleja (0..1). */
  microbes: number;
  complex: number;
  peoples: PeopleInput[];
  /** Casilla donde empezó la vida (puesta a mano); sin ella, una del mar al azar con semilla. */
  origin?: number;
  /** Zonas donde no se funda ninguna ciudad (una plaga las vació). */
  blocked?: ReadonlyArray<{ tile: number; radius: number }>;
}

export interface City {
  tile: number;
  civId: number;
  capital: boolean;
}

export interface LifeLayer {
  /** 1 donde los microbios tiñen el mar. */
  microbes: Uint8Array;
  /** Bioma que ha crecido en la casilla (pasto, bosque) o -1. */
  growth: Int16Array;
  cities: City[];
  /** Civilización dueña de cada casilla de tierra (0: de nadie). */
  owner: Int32Array;
  /** 1 en las casillas de río (rules/rivers.ts; sin él, no hay ríos). */
  rivers?: Uint8Array;
}

/** Montículo binario mínimo para el camino más barato. */
class MinHeap {
  private keys: number[] = [];
  private vals: number[] = [];
  get size(): number {
    return this.keys.length;
  }
  push(key: number, val: number): void {
    const k = this.keys;
    const v = this.vals;
    k.push(key);
    v.push(val);
    let i = k.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p]! <= k[i]!) break;
      [k[p], k[i]] = [k[i]!, k[p]!];
      [v[p], v[i]] = [v[i]!, v[p]!];
      i = p;
    }
  }
  pop(): [number, number] {
    const k = this.keys;
    const v = this.vals;
    const top: [number, number] = [k[0]!, v[0]!];
    const lk = k.pop()!;
    const lv = v.pop()!;
    if (k.length > 0) {
      k[0] = lk;
      v[0] = lv;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < k.length && k[l]! < k[m]!) m = l;
        if (r < k.length && k[r]! < k[m]!) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i]!, k[m]!];
        [v[m], v[i]] = [v[i]!, v[m]!];
        i = m;
      }
    }
    return top;
  }
}

/**
 * Coste del camino más barato desde las casillas de salida hasta cada casilla. `cost(k)` es lo que
 * cuesta entrar en k (Infinity: no se puede). Devuelve también el orden de llegada.
 */
export function spread(
  map: Pick<SurfaceMap, 'cols' | 'rows'>,
  sources: readonly number[],
  cost: (k: number) => number,
  maxCost = Infinity,
): { dist: Float64Array; order: number[] } {
  const n = map.cols * map.rows;
  const dist = new Float64Array(n).fill(Infinity);
  const order: number[] = [];
  const heap = new MinHeap();
  for (const s of sources) {
    if (s < 0 || s >= n || dist[s] === 0) continue;
    dist[s] = 0;
    heap.push(0, s);
  }
  while (heap.size > 0) {
    const [d, k] = heap.pop();
    if (d > dist[k]!) continue;
    order.push(k);
    for (const nb of neighbors(k, map.cols, map.rows)) {
      const c = cost(nb);
      if (!Number.isFinite(c)) continue;
      const nd = d + c;
      if (nd < dist[nb]! && nd <= maxCost) {
        dist[nb] = nd;
        heap.push(nd, nb);
      }
    }
  }
  return { dist, order };
}

/** Costes al azar de cada casilla (0,5 a 1,5), siempre los mismos para el planeta. */
export function tileWeights(seed: number, planetId: number, n: number): Float32Array {
  const rnd = seededRandom(hashSeed(seed, planetId, 0x11fe));
  return Float32Array.from({ length: n }, () => 0.5 + rnd());
}

/** ¿Pueden crecer pasto o bosque en la casilla? */
export function isFertile(map: SurfaceMap, k: number, biomes: readonly BiomeDef[]): boolean {
  if (map.banded || map.rel[k]! < 0) return false;
  const b = biomes[map.biome[k]!];
  return !!(b?.fertile || b?.grows);
}

/** El bioma que crece en una casilla fértil: el primero de los que crecen que encaja. */
export function growthBiome(
  map: SurfaceMap,
  k: number,
  s: SurfaceRules,
  biomes: readonly BiomeDef[],
): number {
  const own = biomes[map.biome[k]!];
  if (own?.grows) return map.biome[k]!;
  // El clima decide otra cosa (la tundra deshelada da pasto; con calor, el bosque da pasto).
  const forced = map.grow?.[k] ?? -1;
  if (forced >= 0) return forced;
  const rel = map.rel[k]!;
  const facts = {
    sea: false,
    rel,
    tempK: tileTemp(map.tempK, latitude(Math.floor(k / map.cols), map.rows), rel, s),
    type: map.type,
    water: map.water,
  };
  for (let i = 0; i < biomes.length; i++) {
    const b = biomes[i]!;
    if (b.grows && biomeFits(b, facts)) return i;
  }
  return -1;
}

/** Las primeras `count` casillas del orden que cumplen `ok`. */
function firstOf(order: readonly number[], count: number, ok: (k: number) => boolean): number[] {
  const out: number[] = [];
  for (const k of order) {
    if (out.length >= count) break;
    if (ok(k)) out.push(k);
  }
  return out;
}

/**
 * La capa de vida entera: mar teñido, tierra verde, ciudades de cada pueblo (por turnos, para
 * que se repartan el sitio) y de quién es cada casilla.
 */
export function lifeLayer(
  map: SurfaceMap,
  input: LifeLayerInput,
  s: SurfaceRules,
  biomes: readonly BiomeDef[] = SURFACE.biomes,
): LifeLayer {
  const n = map.cols * map.rows;
  const L: SurfaceLifeRules = s.life;
  const microbes = new Uint8Array(n);
  const growth = new Int16Array(n).fill(-1);
  const owner = new Int32Array(n);
  const empty = { microbes, growth, cities: [], owner, rivers: new Uint8Array(n) };
  if (map.banded) return empty;

  const w = tileWeights(input.seed, input.planetId, n);
  // Los ríos: las ciudades prefieren su orilla.
  const river = rivers(map, input.seed, input.planetId, s);
  const bank = (k: number) => byRiver(river, k, map.cols, map.rows);
  const rnd = seededRandom(hashSeed(input.seed, input.planetId, 0xc17e));
  const isSea = (k: number) => map.rel[k]! < 0;
  const seaTiles: number[] = [];
  const landTiles: number[] = [];
  for (let k = 0; k < n; k++) (isSea(k) ? seaTiles : landTiles).push(k);
  // La vida empieza en un punto del mar (o de tierra, si no hay mar).
  const pool = seaTiles.length > 0 ? seaTiles : landTiles;
  const picked = pool[Math.floor(rnd() * pool.length) % Math.max(1, pool.length)] ?? 0;
  const origin =
    input.origin !== undefined && input.origin >= 0 && input.origin < n ? input.origin : picked;

  const fromOrigin = spread(map, [origin], (k) => (isSea(k) ? w[k]! : w[k]! * L.seaCost));
  if (input.microbes > 0) {
    const count = Math.round(Math.min(1, input.microbes) * seaTiles.length);
    for (const k of firstOf(fromOrigin.order, count, isSea)) microbes[k] = 1;
  }
  // La tierra se cubre desde la costa más cercana al origen, saltando al resto por el mar. Las
  // montañas cuestan mountainCost veces más: una cordillera frena a la vida y separa fronteras.
  const mountain = (k: number) => map.rel[k]! >= s.levels.mountainFrom;
  const landCost = (k: number) => (mountain(k) ? w[k]! * L.mountainCost : w[k]!);
  const fertile = (k: number) => isFertile(map, k, biomes) && growthBiome(map, k, s, biomes) >= 0;
  const fromLand = spread(map, [origin], (k) => (isSea(k) ? w[k]! * L.seaCost : landCost(k)));
  if (input.complex > 0) {
    const total = landTiles.filter(fertile).length;
    const count = Math.round(Math.min(1, input.complex) * total);
    for (const k of firstOf(fromLand.order, count, fertile))
      growth[k] = growthBiome(map, k, s, biomes);
  }

  // Nadie funda en una zona vaciada por una plaga.
  const blocked = input.blocked ?? [];
  const open = (k: number) => blocked.every((z) => tileDistance(z.tile, k, map.cols) > z.radius);
  // Ni ciudades ni campos en la montaña (con cúpulas, sí, si no queda otra).
  const habitable = (k: number) => isFertile(map, k, biomes) && open(k) && !mountain(k);
  // Con cúpulas vale cualquier tierra; si el planeta no tiene, también el agua.
  const domedOk = (k: number) => (!isSea(k) || landTiles.length === 0) && open(k);
  const sitable = (pp: PeopleInput, k: number) => habitable(k) || (!!pp.domed && domedOk(k));
  const cities: City[] = [];
  const free = (k: number) => !cities.some((c) => c.tile === k);
  // Varios pueblos: cada capital sin casilla se intenta poner lejos de las que ya hay.
  const apart = (k: number) =>
    cities.every((c) => tileDistance(c.tile, k, map.cols) >= L.capitalSpacing);
  const queues = input.peoples.map((pp) => {
    // Una capital puesta a mano (Tribu en una casilla) vale en cualquier tierra.
    const capital =
      pp.tile !== null &&
      pp.tile >= 0 &&
      pp.tile < n &&
      open(pp.tile) &&
      (sitable(pp, pp.tile) || !isSea(pp.tile))
        ? pp.tile
        : (firstOf(fromLand.order, 1, (k) => habitable(k) && free(k) && apart(k))[0] ??
          firstOf(fromLand.order, 1, (k) => habitable(k) && free(k))[0] ??
          firstOf(fromLand.order, 1, (k) => sitable(pp, k) && free(k))[0]);
    if (capital === undefined || pp.cities <= 0) return null;
    cities.push({ tile: capital, civId: pp.civId, capital: true });
    const order = spread(map, [capital], (k) =>
      isSea(k) ? w[k]! * L.citySeaCost : landCost(k),
    ).order;
    return { pp, order, at: 0, made: 1 };
  });
  // Por turnos: cada pueblo funda su siguiente ciudad libre, lejos de las demás.
  for (let more = true; more;) {
    more = false;
    for (const q of queues) {
      if (!q || q.made >= q.pp.cities) continue;
      const fits = (k: number) =>
        sitable(q.pp, k) && !cities.some((c) => tileDistance(c.tile, k, map.cols) < L.citySpacing);
      while (q.at < q.order.length) {
        const k = q.order[q.at++]!;
        if (!fits(k)) continue;
        // Si a pocas casillas más de camino hay una orilla de río libre, la ciudad va allí (y
        // esta casilla sigue libre para la siguiente).
        let site = k;
        if (!bank(k)) {
          const end = Math.min(q.order.length, q.at + s.rivers.bankPull);
          for (let a = q.at; a < end; a++) {
            const b = q.order[a]!;
            if (bank(b) && fits(b)) {
              site = b;
              q.at--;
              break;
            }
          }
        }
        cities.push({ tile: site, civId: q.pp.civId, capital: false });
        q.made++;
        more = true;
        break;
      }
    }
  }

  // Fronteras: cada casilla de tierra es de la ciudad más cercana (con los mismos costes al azar,
  // para que no salgan rombos), hasta unas borderTiles casillas.
  const reach = spread(
    map,
    cities.map((c) => c.tile),
    (k) => (isSea(k) ? Infinity : landCost(k)),
    L.borderTiles,
  );
  for (const c of cities) owner[c.tile] = c.civId;
  for (const k of reach.order) {
    if (owner[k]) continue;
    let best = 0;
    for (const nb of neighbors(k, map.cols, map.rows)) {
      if (owner[nb] && reach.dist[nb]! < reach.dist[k]!) best = owner[nb]!;
    }
    owner[k] = best;
  }
  return { microbes, growth, cities, owner, rivers: river.tiles };
}

/** Ciudades de una etapa de civilización (rel: etapas desde Tribus), creciendo con su tiempo. */
export function citiesFor(rel: number, progress: number, s: SurfaceRules): number {
  const list = s.life.citiesPerStage;
  if (rel < 0 || list.length === 0) return 0;
  const now = list[Math.min(rel, list.length - 1)]!;
  const before = rel === 0 ? 1 : list[Math.min(rel - 1, list.length - 1)]!;
  const t = Math.max(0, Math.min(1, progress));
  return Math.max(1, Math.round(before + (now - before) * t));
}

/** ¿Es frontera? Una casilla con dueño junto a tierra de otro dueño (o de nadie). */
export function isBorder(layer: LifeLayer, map: SurfaceMap, k: number): boolean {
  const o = layer.owner[k]!;
  if (!o) return false;
  for (const nb of neighbors(k, map.cols, map.rows)) {
    if (map.rel[nb]! >= 0 && layer.owner[nb] !== o) return true;
  }
  return false;
}

/**
 * Nombre de una ciudad: siempre el mismo para la misma casilla del mismo planeta. Usa las sílabas
 * `city` de data/names.json si el diseñador las ha escrito, y si no, las de los planetas.
 */
export function cityName(seed: number, planetId: number, tile: number): string {
  const parts = (NAMES as { city?: NameParts }).city ?? NAMES.planet;
  return makeName(parts, seededRandom(hashSeed(seed, planetId, tile, 0xc1)));
}
