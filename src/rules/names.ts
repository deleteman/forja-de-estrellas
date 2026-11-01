// Nombres y banderas de las civilizaciones (sección 7 del GDD). Las sílabas son del diseñador
// (data/names.json); aquí solo se combinan, con un azar propio que sale de una semilla, para no
// mover el generador del mundo (así nombrar no cambia lo que pasa después en la partida).
import namesJson from '../../data/names.json';

export interface NameParts {
  start: string[];
  middle: string[];
  end: string[];
}

/** Sílabas de civilizaciones y planetas, y la paleta de colores de banderas y fronteras. */
export const NAMES = namesJson as { palette: string[]; civ: NameParts; planet: NameParts };

/** Mezcla varios números en una semilla (FNV-1a sobre sus bits). */
export function hashSeed(...values: number[]): number {
  let h = 0x811c9dc5;
  for (const v of values) {
    let x = Math.floor(v) | 0;
    for (let i = 0; i < 4; i++) {
      h ^= x & 0xff;
      h = Math.imul(h, 0x01000193);
      x >>>= 8;
    }
  }
  return h >>> 0;
}

/** Generador pequeño con semilla (mulberry32) que devuelve números en [0, 1). */
export function seededRandom(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(list: readonly T[], rnd: () => number): T {
  return list[Math.floor(rnd() * list.length) % list.length]!;
}

/** Un nombre: inicio + (a veces) sílaba del medio + final, con mayúscula. */
export function makeName(parts: NameParts, rnd: () => number): string {
  const middle = parts.middle.length > 0 && rnd() < 0.5 ? pick(parts.middle, rnd) : '';
  const raw = `${pick(parts.start, rnd)}${middle}${pick(parts.end, rnd)}`.toLowerCase();
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/** Dibujos posibles de la bandera (8 × 8); los dibuja render/flags.ts. */
export const FLAG_PATTERNS = 8;

/** Bandera: un dibujo y dos colores de la paleta (índices), distintos entre sí. */
export interface Flag {
  pattern: number;
  colors: [number, number];
}

export function makeFlag(rnd: () => number, paletteSize: number, first: number): Flag {
  const a = ((first % paletteSize) + paletteSize) % paletteSize;
  let b = Math.floor(rnd() * (paletteSize - 1));
  if (b >= a) b++;
  return { pattern: Math.floor(rnd() * FLAG_PATTERNS), colors: [a, b] };
}
