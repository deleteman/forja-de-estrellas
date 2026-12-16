// Lo que hace que la vida se lea de un vistazo en la superficie (fase 5, «vida más visible»):
// ciudades que ocupan más casillas según su etapa, campos de cultivo, caminos entre las ciudades
// de una civilización, puertos, bancos de peces y manadas. Funciones puras: todo sale de la capa
// de vida, la semilla y el tiempo, así que nada se guarda. Los números en rules.json
// (`surface.life`) y el aspecto de cada etapa en data/surface.json (`stages`).
import type { SurfaceLifeRules } from './config';
import { hashSeed } from './names';
import { SURFACE, type BiomeDef, type SurfaceMap } from './surface';
import { isFertile, neighbors, tileDistance, type LifeLayer, type StageLook } from './surfaceLife';

/** La etapa de una civilización vista en la superficie: cuántas desde Tribus y su aspecto. */
export interface DecorStage {
  rel: number;
  look: StageLook | null;
}

export interface Port {
  /** Casilla de mar junto a la ciudad, y la civilización. */
  tile: number;
  civId: number;
}

export interface SurfaceDecor {
  /** Civilización de cada casilla de ciudad (0: no es ciudad). */
  urban: Int32Array;
  /** 1 donde hay campos de cultivo o un camino. */
  fields: Uint8Array;
  roads: Uint8Array;
  ports: Port[];
  /** Casillas centrales de los bancos de peces y de las manadas. */
  fish: number[];
  herds: number[];
  /** Bandadas sobre el bosque y ballenas en mar abierto (lejos de la costa, en el profundo). */
  birds: number[];
  whales: number[];
  /**
   * Manadas en la tierra que no es pasto (desierto, nieve, roca, bosque...; fase 11, hito 7): con
   * su propio azar, así las de `herds` siguen donde estaban.
   */
  wild: number[];
}

/** Columna y fila de una casilla. */
const colRow = (k: number, cols: number): [number, number] => [k % cols, Math.floor(k / cols)];

/** Casillas a `r` o menos (en cuadrado; da la vuelta en horizontal, no en vertical). */
function around(k: number, r: number, cols: number, rows: number): number[] {
  const [i, j] = colRow(k, cols);
  const out: number[] = [];
  for (let dj = -r; dj <= r; dj++) {
    const y = j + dj;
    if (y < 0 || y >= rows) continue;
    for (let di = -r; di <= r; di++) out.push(y * cols + ((((i + di) % cols) + cols) % cols));
  }
  return out;
}

/**
 * Casillas de una mancha irregular de radio `r` alrededor de k: redonda, con el borde mordido al
 * azar (con semilla), para que ni las ciudades ni sus campos salgan cuadrados.
 */
export function blobTiles(
  k: number,
  r: number,
  cols: number,
  rows: number,
  rough: (tile: number) => number,
): number[] {
  const [ci, cj] = colRow(k, cols);
  return around(k, r, cols, rows).filter((t) => {
    if (t === k) return true;
    const [i, j] = colRow(t, cols);
    let di = Math.abs(i - ci);
    if (di > cols / 2) di = cols - di;
    const d = Math.hypot(di, j - cj);
    // Las de al lado siempre; más lejos, el borde entra o sale según la casilla.
    return d <= 1 || d <= r * (0.55 + 0.6 * rough(t)) + 0.4;
  });
}

/** Casillas de un camino recto entre a y b (por el lado más corto, dando la vuelta si conviene). */
export function roadTiles(a: number, b: number, cols: number): number[] {
  const [ai, aj] = colRow(a, cols);
  const [bi, bj] = colRow(b, cols);
  let di = bi - ai;
  if (di > cols / 2) di -= cols;
  if (di < -cols / 2) di += cols;
  const dj = bj - aj;
  const n = Math.max(Math.abs(di), Math.abs(dj));
  const out: number[] = [];
  for (let s = 0; s <= n; s++) {
    const t = n === 0 ? 0 : s / n;
    const i = (((ai + Math.round(di * t)) % cols) + cols) % cols;
    out.push((aj + Math.round(dj * t)) * cols + i);
  }
  return out;
}

/**
 * El camino entre a y b que menos montañas cruza: el recto o uno de los dos en L (por cada
 * esquina). Así los caminos rodean las cordilleras sin buscar rutas caras.
 */
export function roadPath(
  a: number,
  b: number,
  cols: number,
  isPeak: (k: number) => boolean,
): number[] {
  const corner1 = Math.floor(a / cols) * cols + (b % cols);
  const corner2 = Math.floor(b / cols) * cols + (a % cols);
  const options = [
    roadTiles(a, b, cols),
    [...roadTiles(a, corner1, cols), ...roadTiles(corner1, b, cols).slice(1)],
    [...roadTiles(a, corner2, cols), ...roadTiles(corner2, b, cols).slice(1)],
  ];
  const peaks = (path: number[]) => path.filter(isPeak).length;
  // Gana el que menos montañas cruza; si empatan, el más corto (el recto).
  return options.reduce((best, o) =>
    peaks(o) < peaks(best) || (peaks(o) === peaks(best) && o.length < best.length) ? o : best,
  );
}

/** Valor entre 0 y 1 fijo para cada casilla (para elegir sin mover el azar del mundo). */
export function tileHash(seed: number, planetId: number, k: number, salt: number): number {
  return (hashSeed(seed, planetId, k, salt) >>> 0) / 4294967296;
}

/** Hasta `count` casillas de `candidates` separadas `spacing` o más, en un orden fijo con semilla. */
function scatter(
  candidates: number[],
  count: number,
  spacing: number,
  cols: number,
  order: (k: number) => number,
): number[] {
  const sorted = [...candidates].sort((a, b) => order(a) - order(b));
  const out: number[] = [];
  for (const k of sorted) {
    if (out.length >= count) break;
    if (out.some((o) => tileDistance(o, k, cols) < spacing)) continue;
    out.push(k);
  }
  return out;
}

/**
 * Todo lo que se añade a la capa de vida. `stageOf` da la etapa de cada civilización y `complex`
 * dice si hay vida compleja (peces y manadas).
 */
export function surfaceDecor(
  map: SurfaceMap,
  layer: LifeLayer,
  stageOf: (civId: number) => DecorStage | null,
  seed: number,
  planetId: number,
  L: SurfaceLifeRules,
  complex: boolean,
  biomes: readonly BiomeDef[] = SURFACE.biomes,
  levels?: { deepBelow: number; mountainFrom: number },
  riverReach = 0,
): SurfaceDecor {
  const { cols, rows } = map;
  const n = cols * rows;
  const urban = new Int32Array(n);
  const fields = new Uint8Array(n);
  const roads = new Uint8Array(n);
  const ports: Port[] = [];
  const isSea = (k: number) => map.rel[k]! < 0;
  const river = layer.rivers;
  // Con los niveles del relieve: el mar profundo no tiene peces ni puertos y los caminos rodean
  // las montañas.
  const isDeep = (k: number) => !!levels && map.rel[k]! < levels.deepBelow;
  const isPeak = (k: number) => !!levels && map.rel[k]! >= levels.mountainFrom;
  const shallow = (k: number) => isSea(k) && !isDeep(k);
  const empty: SurfaceDecor = {
    urban,
    fields,
    roads,
    ports,
    fish: [],
    herds: [],
    birds: [],
    whales: [],
    wild: [],
  };
  if (map.banded) return empty;

  const rough = (salt: number) => (k: number) => tileHash(seed, planetId, k, salt);
  const radiusOf = (civId: number) => {
    const rel = stageOf(civId)?.rel ?? 0;
    return L.cityRadius[Math.min(Math.max(0, rel), L.cityRadius.length - 1)] ?? 0;
  };
  // Ciudades: el centro y las casillas de tierra a su radio (que no sean ya de otra ciudad).
  const footprint = new Map<number, number[]>();
  layer.cities.forEach((c, index) => {
    const r = radiusOf(c.civId);
    const tiles = blobTiles(c.tile, r, cols, rows, rough(0xc17)).filter(
      (k) => k === c.tile || (!isSea(k) && !urban[k]),
    );
    for (const k of tiles) urban[k] = c.civId;
    footprint.set(index, tiles);
  });
  layer.cities.forEach((c, index) => {
    const look = stageOf(c.civId)?.look;
    const tiles = footprint.get(index)!;
    // Campos alrededor, solo en tierra que da cosecha; a la orilla de un río llegan más lejos.
    if (look?.fields) {
      const crop = (k: number) =>
        !urban[k] && !isSea(k) && (isFertile(map, k, biomes) || layer.growth[k]! >= 0);
      const r = radiusOf(c.civId) + L.fieldRadius;
      for (const k of blobTiles(c.tile, r, cols, rows, rough(0xf1e1d))) if (crop(k)) fields[k] = 1;
      if (river && riverReach > 0) {
        for (const k of around(c.tile, r + riverReach, cols, rows)) {
          if (crop(k) && !river[k] && neighbors(k, cols, rows).some((nb) => river[nb])) {
            fields[k] = 1;
          }
        }
      }
    }
    // Puerto: la primera casilla de mar junto a la ciudad.
    if (look?.ports) {
      const sea = tiles.flatMap((k) => neighbors(k, cols, rows)).find(shallow);
      if (sea !== undefined) ports.push({ tile: sea, civId: c.civId });
    }
  });
  // Caminos: cada ciudad se une a la más cercana de las anteriores de su civilización.
  const byCiv = new Map<number, number[]>();
  for (const c of layer.cities) {
    if (!stageOf(c.civId)?.look?.roads) continue;
    const list = byCiv.get(c.civId) ?? [];
    if (list.length > 0) {
      const near = list.reduce((a, b) =>
        tileDistance(a, c.tile, cols) <= tileDistance(b, c.tile, cols) ? a : b,
      );
      for (const k of roadPath(near, c.tile, cols, isPeak)) {
        if (!isSea(k) && !urban[k]) roads[k] = 1; // cruza los ríos por un puente
      }
    }
    list.push(c.tile);
    byCiv.set(c.civId, list);
  }
  for (let k = 0; k < n; k++) if (roads[k]) fields[k] = 0;

  // Sin vida compleja no hay peces ni manadas (lo demás ya está en `empty`).
  if (!complex) return empty;
  const order = (salt: number) => (k: number) => tileHash(seed, planetId, k, salt);
  // Peces: en el mar junto a la costa. Manadas: en el pasto que ha crecido (no en el bosque).
  const coast = [];
  for (let k = 0; k < n; k++) {
    if (shallow(k) && neighbors(k, cols, rows).some((nb) => !isSea(nb))) coast.push(k);
  }
  const grass = biomes.findIndex((b) => b.id === 'grass');
  const pasture = [];
  for (let k = 0; k < n; k++) {
    if (layer.growth[k] === grass && !urban[k] && !fields[k] && !roads[k]) pasture.push(k);
  }
  // Aves sobre el bosque (crecido o pintado); ballenas en el mar profundo sin tierra cerca.
  const forest = biomes.findIndex((b) => b.id === 'forest');
  const woods = [];
  const open = [];
  for (let k = 0; k < n; k++) {
    if (urban[k]) continue;
    if (layer.growth[k] === forest || (map.biome[k] === forest && !isSea(k))) woods.push(k);
    if (isDeep(k) && around(k, 2, cols, rows).every(isSea)) open.push(k);
  }
  // Manadas salvajes: el resto de la tierra con vida que no es de nadie (sin los biomas raros).
  const wildLand = [];
  for (let k = 0; k < n; k++) {
    if (isSea(k) || urban[k] || fields[k] || roads[k] || layer.growth[k] === grass) continue;
    const b = biomes[map.biome[k]!];
    if (layer.growth[k] === forest || (b && !b.types && b.natural !== false)) wildLand.push(k);
  }
  return {
    urban,
    fields,
    roads,
    ports,
    wild: scatter(wildLand, L.wildHerds, L.decorSpacing, cols, order(0x31d)),
    fish: scatter(coast, L.fishSchools, L.decorSpacing, cols, order(0xf15)),
    herds: scatter(pasture, L.herds, L.decorSpacing, cols, order(0x4e2d)),
    birds: scatter(woods, L.birdFlocks, L.decorSpacing, cols, order(0xb1d)),
    whales: scatter(open, L.whalePods, L.decorSpacing, cols, order(0x3a1e)),
  };
}

/**
 * Peces de un banco en el momento `time`: unos puntitos (desplazamiento en casillas desde el
 * centro) que dan vueltas juntos. Mismo banco y mismo tiempo, mismo sitio.
 */
export function fishDots(center: number, time: number, count = 3): Array<[number, number]> {
  const phase = (center % 97) * 0.37;
  const a = time * 0.8 + phase;
  const out: Array<[number, number]> = [];
  for (let i = 0; i < count; i++) {
    const b = a + i * 0.5;
    out.push([Math.cos(b) * 0.9, Math.sin(b) * 0.5]);
  }
  return out;
}

/** Animales de una manada: pastan despacio alrededor de su sitio, cada uno un poco aparte. */
export function herdDots(center: number, time: number, count = 4): Array<[number, number]> {
  const phase = (center % 89) * 0.53;
  const wx = Math.sin(time * 0.15 + phase) * 1.2;
  const wy = Math.cos(time * 0.11 + phase) * 0.6;
  const out: Array<[number, number]> = [];
  for (let i = 0; i < count; i++) {
    out.push([wx + ((i % 2) - 0.5) * 0.6, wy + (Math.floor(i / 2) - 0.5) * 0.5]);
  }
  return out;
}

/**
 * Una bandada en el momento `time`: aves en V que dan vueltas sobre el bosque, batiendo las alas
 * (cada una sube y baja un poco a su ritmo).
 */
export function birdDots(center: number, time: number, count = 5): Array<[number, number]> {
  const phase = (center % 83) * 0.41;
  const a = time * 0.35 + phase;
  const cx = Math.cos(a) * 2.2;
  const cy = Math.sin(a) * 1.1;
  // La V mira hacia donde vuela (la tangente del círculo).
  const dir = a + Math.PI / 2;
  const fx = Math.cos(dir);
  const fy = Math.sin(dir) * 0.5;
  const out: Array<[number, number]> = [];
  for (let i = 0; i < count; i++) {
    const rank = Math.ceil(i / 2);
    const side = i === 0 ? 0 : i % 2 === 0 ? 1 : -1;
    const flap = Math.sin(time * 9 + i) * 0.12;
    out.push([
      cx - fx * rank * 0.5 - fy * side * rank * 0.5,
      cy - fy * rank * 0.5 + fx * side * rank * 0.25 + flap,
    ]);
  }
  return out;
}

/** Cada cuánto (segundos) sale una ballena a respirar y cuánto se ve. */
const WHALE_CYCLE = 6;
const WHALE_UP = 2.2;

/**
 * Ballenas en el momento `time`: nadan despacio y solo se ven cuando salen a respirar; entonces
 * echan un chorro (`spout`: el desplazamiento del chorro, o null si aún no).
 */
export function whaleAt(
  center: number,
  time: number,
): { body: Array<[number, number]>; spout: [number, number] | null } | null {
  const phase = ((center * 2654435761) >>> 0) / 4294967296;
  const t = (time + phase * WHALE_CYCLE) % WHALE_CYCLE;
  if (t > WHALE_UP) return null;
  const a = time * 0.05 + phase * 6;
  const x = Math.cos(a) * 1.5;
  const y = Math.sin(a) * 0.8;
  const spout: [number, number] | null = t > 0.4 && t < 1.4 ? [x, y - 0.6 - (t - 0.4) * 0.3] : null;
  return {
    body: [
      [x, y],
      [x + 0.35, y],
    ],
    spout,
  };
}

/** ¿Brilla ahora este trocito de mar con microbios? Cada casilla a su ritmo, una fracción a la vez. */
export function shimmerOn(k: number, time: number, share: number): boolean {
  const phase = ((k * 2654435761) >>> 0) / 4294967296;
  return (time * 0.5 + phase) % 1 < share;
}
