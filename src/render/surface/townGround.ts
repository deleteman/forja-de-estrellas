// El suelo de un pueblo de cerca (fase 11, hito 2), horneado una vez por plano en una imagen a la
// misma densidad de píxel que los sprites (spritePxPerTile / sub texeles por subcelda): hierba con
// matas, tierra, empedrado o baldosas según la etapa, caminos, plaza o fogata con sus piedras, calles
// con bordillo y raya, bordes deshechos entre una cosa y otra y la sombra al pie de cada edificio y
// objeto. Puro (da los RGBA); quien dibuja lo sube como imagen. Colores en data/buildings.json
// (`grounds`); cada dibujo de suelo es una entrada de GROUND_PATTERNS.
import {
  BUILDINGS,
  KIND,
  type GroundGrid,
  type SettlementPlan,
} from '../../rules/settlementLayout';

export interface GroundLook {
  pattern: string;
  colors: [string, string, string];
}

export interface StageGround {
  ground: GroundLook;
  path: GroundLook;
  plaza: GroundLook;
  street?: { colors: [string, string, string]; curb: string; mark: string | null };
  stones?: [string, string];
}

interface GroundsData {
  shadow: { color: string; alpha: number };
  [stage: string]: StageGround | { color: string; alpha: number } | string;
}

const GROUNDS = (BUILDINGS as unknown as { grounds: GroundsData }).grounds;

/** El suelo de una etapa (el de la última que lo tenga, si esa no). */
export function stageGround(stage: string, stageIds: readonly string[]): StageGround {
  for (let i = stageIds.indexOf(stage); i >= 0; i--) {
    const g = GROUNDS[stageIds[i]!];
    if (g && typeof g === 'object' && 'ground' in g) return g;
  }
  return GROUNDS.tribes as StageGround;
}

/** Azar rápido por texel (entero → 0..1), con semilla. */
function noise(x: number, y: number, s: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Ruido suave (manchas de `size` texeles). */
function smooth(x: number, y: number, size: number, s: number): number {
  const fx = x / size;
  const fy = y / size;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const a = noise(ix, iy, s);
  const b = noise(ix + 1, iy, s);
  const c = noise(ix, iy + 1, s);
  const d = noise(ix + 1, iy + 1, s);
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}

/** Un dibujo de suelo: el tono (0 oscuro, 1 medio, 2 claro) de cada texel. */
export type GroundPattern = (x: number, y: number, seed: number) => 0 | 1 | 2;

const tone = (v: number): 0 | 1 | 2 => (v < 0.3 ? 0 : v < 0.72 ? 1 : 2);

export const GROUND_PATTERNS: Record<string, GroundPattern> = {
  // Tierra pisada: manchas y alguna piedrecita.
  dirt: (x, y, s) => {
    if (noise(x, y, s + 7) < 0.035) return 0;
    return tone(smooth(x, y, 5, s) * 0.75 + noise(x, y, s) * 0.25);
  },
  // Empedrado: piedras de 4 × 3 en hileras desplazadas, con la junta oscura y el canto claro.
  cobble: (x, y, s) => {
    const row = Math.floor(y / 3);
    const off = (((row % 2) + 2) % 2) * 2;
    const lx = (((x + off) % 4) + 4) % 4;
    const ly = ((y % 3) + 3) % 3;
    if (lx === 0 || ly === 0) return 0;
    if (lx === 1 && ly === 1) return 2;
    return noise(Math.floor((x + off) / 4), row, s) < 0.5 ? 1 : 2;
  },
  // Baldosas de 6 × 6 con junta, alguna más clara.
  tiles: (x, y, s) => {
    const lx = ((x % 6) + 6) % 6;
    const ly = ((y % 6) + 6) % 6;
    if (lx === 0 || ly === 0) return 0;
    return noise(Math.floor(x / 6), Math.floor(y / 6), s) < 0.25 ? 2 : 1;
  },
  // Hierba: manchas suaves y matas (dos texeles oscuros en vertical).
  grass: (x, y, s) => {
    if (noise(x, y, s + 3) < 0.05 || noise(x, y - 1, s + 3) < 0.05) return 0;
    return tone(smooth(x, y, 6, s + 11) * 0.8 + noise(x, y, s + 5) * 0.2);
  },
};

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Tres tonos de la hierba a partir del color del bioma. */
function grassTones(hex: string): Array<[number, number, number]> {
  const [r, g, b] = rgb(hex);
  const mix = (t: number, to: number) =>
    [r, g, b].map((c) => Math.round(c + (to - c) * t)) as [number, number, number];
  return [mix(0.22, 0), [r, g, b], mix(0.12, 255)];
}

/** La imagen del suelo: w × h texeles RGBA (fila a fila). */
export interface GroundImage {
  w: number;
  h: number;
  rgba: Uint8ClampedArray;
}

/** ¿Se deshace el borde entre estas dos cosas? (no con calles ni edificios). */
const SOFT = new Set<number>([KIND.nature, KIND.ground, KIND.path, KIND.plaza]);

/**
 * Hornea el suelo del plano. `natureAt(di, dj)` es el color del bioma de la casilla a (di, dj) de la
 * central; `t`, texeles por subcelda.
 */
export function bakeGround(
  plan: SettlementPlan,
  look: StageGround,
  natureAt: (di: number, dj: number) => string,
  t: number,
  seed: number,
): GroundImage | null {
  const g: GroundGrid | null = plan.ground;
  if (!g) return null;
  const w = g.w * t;
  const h = g.h * t;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const S = plan.sub;
  const tones = (l: GroundLook) => l.colors.map(rgb);
  const palettes: Record<number, Array<[number, number, number]>> = {
    [KIND.ground]: tones(look.ground),
    [KIND.building]: tones(look.ground),
    [KIND.path]: tones(look.path),
    [KIND.plaza]: tones(look.plaza),
  };
  const patterns: Record<number, GroundPattern> = {
    [KIND.ground]: GROUND_PATTERNS[look.ground.pattern] ?? GROUND_PATTERNS.dirt!,
    [KIND.building]: GROUND_PATTERNS[look.ground.pattern] ?? GROUND_PATTERNS.dirt!,
    [KIND.path]: GROUND_PATTERNS[look.path.pattern] ?? GROUND_PATTERNS.dirt!,
    [KIND.plaza]: GROUND_PATTERNS[look.plaza.pattern] ?? GROUND_PATTERNS.dirt!,
    [KIND.street]: GROUND_PATTERNS.dirt!,
  };
  const street = look.street ? look.street.colors.map(rgb) : palettes[KIND.ground]!;
  const curb = rgb(look.street?.curb ?? look.ground.colors[2]);
  const mark = look.street?.mark ? rgb(look.street.mark) : null;
  const grassCache = new Map<string, Array<[number, number, number]>>();
  const grass = (sx: number, sy: number) => {
    const di = Math.floor(sx / S);
    const dj = Math.floor(sy / S);
    const key = `${di},${dj}`;
    let tonesOf = grassCache.get(key);
    if (!tonesOf) grassCache.set(key, (tonesOf = grassTones(natureAt(di, dj))));
    return tonesOf;
  };
  const kindAt = (cx: number, cy: number) =>
    cx < 0 || cy < 0 || cx >= g.w || cy >= g.h ? KIND.out : g.kind[cy * g.w + cx]!;
  const put = (i: number, c: readonly number[]) => {
    rgba[i * 4] = c[0]!;
    rgba[i * 4 + 1] = c[1]!;
    rgba[i * 4 + 2] = c[2]!;
    rgba[i * 4 + 3] = 255;
  };

  for (let cy = 0; cy < g.h; cy++) {
    for (let cx = 0; cx < g.w; cx++) {
      const own = kindAt(cx, cy);
      if (own === KIND.out) continue;
      // Las cuatro vecinas, una vez por subcelda (no por texel).
      const nl = kindAt(cx - 1, cy);
      const nr = kindAt(cx + 1, cy);
      const nu = kindAt(cx, cy - 1);
      const nd = kindAt(cx, cy + 1);
      const soft = SOFT.has(own);
      const blend = (other: number, d: number, salt: number, gx: number, gy: number) =>
        other !== own && SOFT.has(other) && noise(gx, gy, seed + 31 + salt) < (2 - d) / 3;
      for (let ly = 0; ly < t; ly++) {
        for (let lx = 0; lx < t; lx++) {
          const tx = cx * t + lx;
          const ty = cy * t + ly;
          // El global del texel, para que los dibujos sigan de una subcelda a otra.
          const gx = (g.x + cx) * t + lx;
          const gy = (g.y + cy) * t + ly;
          let k: number = own;
          // Borde deshecho: cerca del lado de una vecina distinta, a veces se ve la vecina.
          if (soft) {
            if (lx < 2 && blend(nl, lx, 0, gx, gy)) k = nl;
            else if (lx >= t - 2 && blend(nr, t - 1 - lx, 1, gx, gy)) k = nr;
            else if (ly < 2 && blend(nu, ly, 2, gx, gy)) k = nu;
            else if (ly >= t - 2 && blend(nd, t - 1 - ly, 3, gx, gy)) k = nd;
          }
          const i = ty * w + tx;
          if (k === KIND.nature) {
            put(i, grass(g.x + cx, g.y + cy)[GROUND_PATTERNS.grass!(gx, gy, seed)]!);
          } else if (k === KIND.street) {
            const left = nl === KIND.street;
            const right = nr === KIND.street;
            const up = nu === KIND.street;
            const down = nd === KIND.street;
            const edge =
              (!left && lx === 0) ||
              (!right && lx === t - 1) ||
              (!up && ly === 0) ||
              (!down && ly === t - 1);
            const mid = Math.floor(t / 2);
            const dash = ((gx + gy) & 3) < 2;
            const lane =
              mark !== null &&
              dash &&
              ((left && right && !up && !down && ly === mid) ||
                (up && down && !left && !right && lx === mid));
            put(i, edge ? curb : lane ? mark! : street[patterns[KIND.street]!(gx, gy, seed + 2)]!);
          } else {
            put(i, palettes[k]![patterns[k]!(gx, gy, seed + k)]!);
          }
        }
      }
    }
  }
  // La fogata: un anillo de piedras alrededor de la ceniza.
  if (look.stones) {
    const stones = look.stones.map(rgb);
    for (const f of plan.features) {
      if (f.kind !== 'fire') continue;
      const x0 = (f.x - g.x) * t;
      const y0 = (f.y - g.y) * t;
      const fw = f.w * t;
      const fh = f.h * t;
      for (let y = 0; y < fh; y++) {
        for (let x = 0; x < fw; x++) {
          const ring = x < 2 || y < 2 || x >= fw - 2 || y >= fh - 2;
          if (!ring || (x + y) % 3 === 0) continue;
          put((y0 + y) * w + x0 + x, stones[noise(x0 + x, y0 + y, seed) < 0.5 ? 0 : 1]!);
        }
      }
    }
  }
  // Sombras al pie: una elipse oscura bajo la base de cada edificio y objeto.
  const shadow = GROUNDS.shadow;
  const [sr, sg, sb] = rgb(shadow.color);
  const darken = (cxT: number, cyT: number, rx: number, ry: number) => {
    for (let y = Math.floor(cyT - ry); y <= Math.ceil(cyT + ry); y++) {
      for (let x = Math.floor(cxT - rx); x <= Math.ceil(cxT + rx); x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const e = ((x + 0.5 - cxT) / rx) ** 2 + ((y + 0.5 - cyT) / ry) ** 2;
        const i = (y * w + x) * 4;
        if (e > 1 || rgba[i + 3] === 0) continue;
        const a = shadow.alpha;
        rgba[i] = Math.round(rgba[i]! * (1 - a) + sr * a);
        rgba[i + 1] = Math.round(rgba[i + 1]! * (1 - a) + sg * a);
        rgba[i + 2] = Math.round(rgba[i + 2]! * (1 - a) + sb * a);
      }
    }
  };
  for (const b of plan.buildings) {
    darken(
      (b.x - g.x + b.w / 2) * t + 1,
      (b.y - g.y + b.h) * t - 1,
      (b.w * t) / 2 + 1,
      Math.max(2, t / 2),
    );
  }
  for (const p of plan.props) {
    darken((p.x - g.x + p.w / 2) * t + 0.5, (p.y - g.y + p.h) * t - 0.5, (p.w * t) / 2, 1.5);
  }
  return { w, h, rgba };
}
