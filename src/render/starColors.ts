// Colores y nombres de cada tipo y fase de estrella (data/stars.json). Sin dibujo.
import starsJson from '../../data/stars.json';

export interface StarLook {
  label: string;
  color: string;
}

const TYPES = starsJson.types as Record<string, StarLook>;
const PHASES = starsJson.phases as Record<string, { label: string; color?: string }>;
export const NEBULA_PALETTE: readonly string[] = starsJson.nebulaPalette;

export function starLook(type: string): StarLook {
  return TYPES[type] ?? { label: type, color: '#ffffff' };
}

export function phaseLabel(phase: string): string {
  return PHASES[phase]?.label ?? phase;
}

export function phaseColor(phase: string, fallback: string): string {
  return PHASES[phase]?.color ?? fallback;
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const c = (x: number, y: number) =>
    Math.round(x + (y - x) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${c(ar, br)}${c(ag, bg)}${c(ab, bb)}`;
}
