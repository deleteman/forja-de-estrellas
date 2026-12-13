// El tiempo que se ve en la superficie (opcional de la fase 5): nubes que se mueven y estaciones
// en las que los casquetes de nieve y el mar helado crecen y menguan. Solo se ve: la vida usa la
// temperatura media del planeta, así que nada salta de una estación a otra. Funciones puras, con
// semilla, en tiempo real (como el día y la noche).
import type { SurfaceRules } from './config';
import { hashSeed, seededRandom } from './names';
import { SURFACE, latitude, tileTemp, valueNoise, type BiomeDef, type SurfaceMap } from './surface';

/** Fracción del cielo con nubes: más cuanta más agua tiene el planeta. */
export function cloudCover(water: number, s: SurfaceRules): number {
  const w = s.weather;
  return Math.max(0, Math.min(w.cloudMaxCover, water * w.cloudPerWater));
}

/**
 * Densidad 0..1 de nube en cada casilla, con su propio ruido (no el del relieve): rejillas con
 * menos filas que columnas por casilla, así que las nubes salen estiradas de este a oeste; un
 * remolino que tuerce las franjas; y bandas por latitud (más nubes en el ecuador y hacia 60°).
 */
export function cloudField(seed: number, planetId: number, s: SurfaceRules): Float32Array {
  const shape = s.weather.cloudShape;
  const rnd = seededRandom(hashSeed(seed, planetId, 0xc10d));
  const grid = (gw: number, gh: number) => Float32Array.from({ length: gw * gh }, () => rnd());
  const octaves = shape.octaves.map((o) => {
    const gw = Math.max(1, Math.round(o.cols));
    const gh = Math.max(2, Math.round(o.rows));
    return { gw, gh, w: o.weight, grid: grid(gw, gh) };
  });
  const warp = { gw: 6, gh: 6, grid: grid(6, 6) };
  const total = octaves.reduce((sum, o) => sum + o.w, 0) || 1;
  const out = new Float32Array(s.cols * s.rows);
  for (let j = 0; j < s.rows; j++) {
    const v = s.rows > 1 ? j / (s.rows - 1) : 0;
    // latitude va de 0 (ecuador) a 1 (polo). cos(6φ): 1 en el ecuador y a ±60°, −1 a ±30° y en los polos.
    const band = Math.cos(3 * Math.PI * latitude(j, s.rows));
    for (let i = 0; i < s.cols; i++) {
      const twist = (valueNoise(warp.grid, warp.gw, warp.gh, i / s.cols, v) - 0.5) * 2;
      const u = (i + twist * shape.warp) / s.cols;
      let h = 0;
      for (const o of octaves) h += o.w * valueNoise(o.grid, o.gw, o.gh, ((u % 1) + 1) % 1, v);
      out[j * s.cols + i] = (1 - shape.bands) * (h / total) + (shape.bands * (band + 1)) / 2;
    }
  }
  return out;
}

/** Densidad que deja `share` de las casillas por encima. */
function cutFor(sorted: Float32Array, share: number): number {
  const n = sorted.length;
  return sorted[Math.max(0, Math.min(n - 1, Math.floor((1 - share) * n)))]!;
}

/**
 * Dónde hay nubes en la rejilla de la superficie: 0 cielo limpio, 1 nube fina, 2 núcleo espeso
 * (`coreShare` de las nubes). Cubren `cover` del mapa y son siempre iguales para el mismo planeta.
 */
export function cloudMask(
  seed: number,
  planetId: number,
  s: SurfaceRules,
  cover: number,
): Uint8Array {
  const n = s.cols * s.rows;
  const out = new Uint8Array(n);
  if (cover <= 0) return out;
  const field = cloudField(seed, planetId, s);
  const { cut, core } = cloudCuts(field, cover, s);
  for (let k = 0; k < n; k++) {
    if (field[k]! > core) out[k] = 2;
    else if (field[k]! > cut) out[k] = 1;
  }
  return out;
}

/** Densidades a partir de las que hay nube fina (`cut`) y espesa (`core`) para una cobertura. */
function cloudCuts(field: Float32Array, cover: number, s: SurfaceRules) {
  const sorted = Float32Array.from(field).sort();
  return {
    cut: cutFor(sorted, cover),
    core: cutFor(sorted, cover * s.weather.cloudShape.coreShare),
  };
}

/**
 * Las mismas nubes que cloudMask, a `sub` texeles por casilla para verlas de cerca: el campo se
 * interpola entre los centros de las casillas (da la vuelta a lo ancho) y se corta con los mismos
 * umbrales. Salen bordes redondeados en zonas planas, sin ruido por texel. (cols·sub) × (rows·sub).
 */
export function cloudMaskFine(
  seed: number,
  planetId: number,
  s: SurfaceRules,
  cover: number,
  sub: number,
): Uint8Array {
  const { cols, rows } = s;
  const W = cols * sub;
  const H = rows * sub;
  const out = new Uint8Array(W * H);
  if (cover <= 0) return out;
  const field = cloudField(seed, planetId, s);
  const { cut, core } = cloudCuts(field, cover, s);
  // Por columna de texeles: las dos casillas de al lado y el peso de la derecha.
  const xi0 = new Int32Array(W);
  const xi1 = new Int32Array(W);
  const xt = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const fx = (x + 0.5) / sub - 0.5;
    const i = Math.floor(fx);
    xi0[x] = ((i % cols) + cols) % cols;
    xi1[x] = (((i + 1) % cols) + cols) % cols;
    xt[x] = fx - i;
  }
  for (let y = 0; y < H; y++) {
    const fy = Math.min(rows - 1, Math.max(0, (y + 0.5) / sub - 0.5));
    const j0 = Math.floor(fy);
    const j1 = Math.min(rows - 1, j0 + 1);
    const ty = fy - j0;
    const r0 = j0 * cols;
    const r1 = j1 * cols;
    for (let x = 0; x < W; x++) {
      const a = field[r0 + xi0[x]!]! + (field[r0 + xi1[x]!]! - field[r0 + xi0[x]!]!) * xt[x]!;
      const b = field[r1 + xi0[x]!]! + (field[r1 + xi1[x]!]! - field[r1 + xi0[x]!]!) * xt[x]!;
      const v = a + (b - a) * ty;
      out[y * W + x] = v > core ? 2 : v > cut ? 1 : 0;
    }
  }
  return out;
}

/** Cuántas casillas se han movido las nubes hacia el este en el momento `time`. */
export function cloudOffset(time: number, s: SurfaceRules): number {
  return time * s.weather.cloudSpeed;
}

/**
 * Kelvin que se enfría (negativo) o calienta cada hemisferio en el momento `time`: cuando en el
 * norte es invierno, en el sur es verano.
 */
export function seasonShiftK(time: number, north: boolean, s: SurfaceRules): number {
  const w = s.weather;
  const phase = Math.sin((2 * Math.PI * time) / Math.max(1e-6, w.seasonSeconds));
  return (north ? -1 : 1) * w.seasonK * phase;
}

/** Una casilla que se hiela en invierno: cuánto frío le hace falta y en qué hemisferio está. */
export interface SeasonalIce {
  k: number;
  needK: number;
  north: boolean;
  /** Se vuelve nieve (tierra) o mar helado. */
  sea: boolean;
}

/** El límite de temperatura (kelvin) por debajo del que sale un bioma. */
function coldLimit(id: string, biomes: readonly BiomeDef[]): number | null {
  return biomes.find((b) => b.id === id)?.tempK?.[1] ?? null;
}

/**
 * Las casillas que se hielan si el invierno las enfría lo bastante: las que ahora no son nieve ni
 * mar helado y están a menos de seasonK por encima de su límite.
 */
export function seasonalIce(
  map: SurfaceMap,
  s: SurfaceRules,
  biomes: readonly BiomeDef[] = SURFACE.biomes,
): SeasonalIce[] {
  if (map.banded) return [];
  const snowK = coldLimit('snow', biomes);
  const iceK = coldLimit('sea_ice', biomes);
  const snow = biomes.findIndex((b) => b.id === 'snow');
  const ice = biomes.findIndex((b) => b.id === 'sea_ice');
  const out: SeasonalIce[] = [];
  for (let k = 0; k < map.rel.length; k++) {
    if (map.biome[k] === snow || map.biome[k] === ice) continue;
    const sea = map.rel[k]! < 0;
    const limit = sea ? iceK : snowK;
    if (limit === null) continue;
    const j = Math.floor(k / map.cols);
    const need = tileTemp(map.tempK, latitude(j, map.rows), map.rel[k]!, s) - limit;
    if (need >= 0 && need < s.weather.seasonK) {
      out.push({ k, needK: need, north: j < map.rows / 2, sea });
    }
  }
  return out;
}

/** El momento del último salto de las estaciones (weather.seasonSteps por estación). */
export function seasonStepTime(time: number, s: SurfaceRules): number {
  const w = s.weather;
  const step = w.seasonSeconds / Math.max(1, w.seasonSteps);
  return Math.floor(time / step) * step;
}

/** Qué casillas están heladas por el invierno: 0 nada, 1 nieve (tierra), 2 mar helado. */
export const FROZEN = { none: 0, snow: 1, seaIce: 2 } as const;

/** Las casillas heladas ahora como máscara del tamaño del mapa (con el salto de las estaciones). */
export function frozenMask(
  list: readonly SeasonalIce[],
  n: number,
  time: number,
  s: SurfaceRules,
): Uint8Array {
  const mask = new Uint8Array(n);
  for (const t of iceNow(list, seasonStepTime(time, s), s)) {
    mask[t.k] = t.sea ? FROZEN.seaIce : FROZEN.snow;
  }
  return mask;
}

/** Las que están heladas ahora: el frío de su hemisferio llega a lo que necesitan. */
export function iceNow(list: readonly SeasonalIce[], time: number, s: SurfaceRules): SeasonalIce[] {
  const north = -seasonShiftK(time, true, s);
  const south = -seasonShiftK(time, false, s);
  return list.filter((t) => (t.north ? north : south) > t.needK);
}
