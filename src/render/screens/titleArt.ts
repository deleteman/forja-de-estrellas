// Cuentas puras de la pantalla de título (maqueta B «La forja», docs/gdd/13-interfaz.md): dónde
// va cada cosa, los píxeles de la estrella granulada y de la nebulosa, las estrellas del fondo en
// capas y cuánto se mueve cada capa (parallax leve). No dibuja: titleScreen.ts lo pinta.
import { seededRandom } from '../../rules/names';
import type { Rect } from '../ui/widgets';

/** Ancho de la columna de botones y margen con el borde derecho. */
export const TITLE_COLUMN_W = 176;
export const TITLE_SIDE = 8;
/** Escala de la fuente 3 × 5 del título y su primera línea. */
export const TITLE_SCALE = 3;
export const TITLE_TOP = 6;
export const TITLE_LINES = ['Forja de', 'Estrellas'] as const;

export interface TitleLayout {
  star: { x: number; y: number; r: number };
  /** Centro horizontal del título y la altura de cada línea. */
  title: { cx: number; ys: number[] };
  column: { x: number; w: number };
}

/** Dónde van la estrella (a la izquierda), el título y la columna de botones (a la derecha). */
export function titleLayout(w: number, h: number, corner: Rect, glyphW: (t: string) => number): TitleLayout {
  const column = { x: w - TITLE_SIDE - TITLE_COLUMN_W, w: TITLE_COLUMN_W };
  const widest = Math.max(...TITLE_LINES.map(glyphW));
  // Centrado sobre la columna, pero sin llegar al botón de la versión.
  const cx = Math.min(column.x + column.w / 2, corner.x - 6 - widest / 2);
  const lineH = 5 * TITLE_SCALE + 4;
  const ys = TITLE_LINES.map((_, i) => TITLE_TOP + i * lineH);
  const area = column.x - TITLE_SIDE;
  const r = Math.floor(Math.min(area * 0.34, h * 0.3));
  return { star: { x: Math.round(area / 2), y: Math.round(h / 2), r }, title: { cx, ys }, column };
}

// --- Ruido de valor (2D) con semilla fija ---

function hash(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Ruido de valor en [0, 1). */
export function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(x - xi);
  const v = smooth(y - yi);
  const a = hash(xi, yi, seed);
  const b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed);
  const d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Tres octavas de ruido, en [0, 1). */
export function fbm(x: number, y: number, seed: number): number {
  return (
    valueNoise(x, y, seed) * 0.57 +
    valueNoise(x * 2, y * 2, seed + 1) * 0.29 +
    valueNoise(x * 4, y * 4, seed + 2) * 0.14
  );
}

// --- La estrella ---

/** Tonos de la estrella, del borde oscuro al centro casi blanco. */
export const STAR_TONES = [
  [200, 74, 20],
  [224, 102, 30],
  [242, 138, 42],
  [249, 168, 58],
  [252, 200, 96],
  [253, 228, 154],
  [255, 246, 216],
] as const;
/** Fotogramas por segundo de la granulación (hierve despacio; no hace falta más). */
export const STAR_FPS = 8;

/**
 * Tono (índice en STAR_TONES) del punto a distancia `d` del centro (0 a 1) con ruido `n` (0 a 1):
 * más claro en el centro, más oscuro hacia el borde, y la granulación lo mueve unos tonos.
 */
export function starTone(d: number, n: number): number {
  const b = (1 - d * d) * 0.8 + (n - 0.5) * 0.9 + 0.12;
  const i = Math.floor(b * STAR_TONES.length);
  return Math.max(0, Math.min(STAR_TONES.length - 1, i));
}

/** Píxeles RGBA de la estrella de radio r en el instante t (cuadrado de lado 2r). */
export function titleStarPixels(r: number, t: number): Uint8ClampedArray {
  const size = 2 * r;
  const out = new Uint8ClampedArray(size * size * 4);
  const f = 9 / r;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - r;
      const dy = y + 0.5 - r;
      const d = Math.sqrt(dx * dx + dy * dy) / r;
      if (d > 1) continue;
      const n =
        fbm(dx * f + t * 0.35, dy * f, 11) * 0.6 + fbm(dx * f * 1.8 - t * 0.25, dy * f * 1.8 + 7, 23) * 0.4;
      const tone = d > 1 - 1.5 / r ? 0 : starTone(d, n);
      const c = STAR_TONES[tone]!;
      const k = (y * size + x) * 4;
      out[k] = c[0];
      out[k + 1] = c[1];
      out[k + 2] = c[2];
      out[k + 3] = 255;
    }
  }
  return out;
}

// --- La nebulosa ---

const NEBULA_BASE = [7, 5, 10] as const;
const NEBULA_CLOUD = [96, 48, 22] as const;
const NEBULA_GLOW = [150, 76, 26] as const;
/** Tonos de la nube (posterizada, como pixel art). */
const NEBULA_STEPS = 6;

/**
 * Píxeles RGBA de la nebulosa de w × h con el resplandor de la estrella en (sx, sy) de radio r.
 * Se genera una vez por tamaño de pantalla.
 */
export function nebulaPixels(w: number, h: number, sx: number, sy: number, r: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 46, y / 46, 5);
      const cloud = Math.max(0, n - 0.45) / 0.55;
      const dist = Math.hypot(x - sx, y - sy) / (r * 2.4);
      const glow = Math.exp(-dist * dist) * (0.55 + 0.45 * n);
      const q = (v: number) => Math.round(Math.min(1, v) * NEBULA_STEPS) / NEBULA_STEPS;
      const c = q(cloud * 0.7);
      const g = q(glow);
      const k = (y * w + x) * 4;
      for (let i = 0; i < 3; i++) {
        const v = NEBULA_BASE[i]! + (NEBULA_CLOUD[i]! - NEBULA_BASE[i]!) * c + NEBULA_GLOW[i]! * g * 0.6;
        out[k + i] = Math.round(v);
      }
      out[k + 3] = 255;
    }
  }
  return out;
}

// --- Estrellas del fondo en capas y su movimiento ---

/** Campo que se repite, más grande que cualquier pantalla. */
export const FIELD_W = 720;
export const FIELD_H = 420;

export interface FieldStar {
  x: number;
  y: number;
  phase: number;
  speed: number;
  color: string;
  /** Estrella con cruz (solo en la capa de delante). */
  cross: boolean;
}

export interface StarLayer {
  /** 0 = tan lejos como la nebulosa; 1 = la capa que más se mueve. */
  depth: number;
  stars: FieldStar[];
}

const LAYERS = [
  { depth: 0.35, count: 220, colors: ['#7a7a9a', '#8a8aa8', '#6a7090'], cross: 0 },
  { depth: 0.65, count: 120, colors: ['#b8b8d8', '#e8c8a0', '#a0b0e0'], cross: 0 },
  { depth: 1, count: 45, colors: ['#ffffff', '#ffe0b0', '#c8d8ff'], cross: 0.12 },
] as const;
/** Profundidad de la nebulosa: se mueve menos que todas las estrellas. */
export const NEBULA_DEPTH = 0.2;

/** Las tres capas de estrellas, siempre iguales (semilla fija). */
export function starLayers(seed = 0x5ea7): StarLayer[] {
  const rnd = seededRandom(seed);
  return LAYERS.map((l) => ({
    depth: l.depth,
    stars: Array.from({ length: l.count }, () => ({
      x: rnd() * FIELD_W,
      y: rnd() * FIELD_H,
      phase: rnd() * Math.PI * 2,
      speed: 0.6 + rnd() * 1.6,
      color: l.colors[Math.floor(rnd() * l.colors.length)]!,
      cross: rnd() < l.cross,
    })),
  }));
}

/** Cuánto se balancea el fondo como mucho (px de la capa de delante) y en cuántos segundos. */
export const SWAY_PX = { x: 8, y: 4 };
export const SWAY_SECONDS = { x: 37, y: 53 };
/** Las estrellas además derivan despacio hacia la izquierda (px/s de la capa de delante). */
export const DRIFT_PX_PER_S = 1.5;

/** Balanceo del fondo en el instante t (segundos reales), para la capa de profundidad 1. */
export function titleSway(t: number): { x: number; y: number } {
  return {
    x: SWAY_PX.x * Math.sin((2 * Math.PI * t) / SWAY_SECONDS.x),
    y: SWAY_PX.y * Math.sin((2 * Math.PI * t) / SWAY_SECONDS.y + 1),
  };
}

/** Dónde cae en pantalla una estrella del campo (x, y) de una capa en el instante t. */
export function layerPoint(x: number, y: number, depth: number, t: number): { x: number; y: number } {
  const s = titleSway(t);
  const px = x - (s.x + DRIFT_PX_PER_S * t) * depth;
  const py = y - s.y * depth;
  return {
    x: Math.round(((px % FIELD_W) + FIELD_W) % FIELD_W),
    y: Math.round(((py % FIELD_H) + FIELD_H) % FIELD_H),
  };
}

/** Segundos hasta el siguiente fogonazo de la estrella del título. */
export const FLARE_EVERY = { min: 2.5, max: 7 };
export function nextFlareDelay(rnd: () => number): number {
  return FLARE_EVERY.min + rnd() * (FLARE_EVERY.max - FLARE_EVERY.min);
}
