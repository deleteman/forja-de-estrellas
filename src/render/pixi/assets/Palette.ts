// Paleta del render nuevo (data/palette.json): 32 colores con nombre y los roles que los usan. El
// render pide colores por rol («star.red», «water.deep»), nunca por hex; este es el único archivo
// de src/render/pixi que sabe de números de color. Los colores de los demás archivos de data/ (los
// del diseñador) se ajustan al de la paleta más cercano al cargarlos, sin tocar esos archivos.
// No importa pixi.js: se prueba en Node.
import paletteJson from '../../../../data/palette.json';

export interface PaletteData {
  name: string;
  source?: string;
  colors: Record<string, string>;
  roles: Record<string, string>;
}

/** Tinte neutro de Pixi (blanco): la textura se ve con sus propios colores. No es de la paleta. */
export const NO_TINT = 0xffffff;

/** Cuántos colores tiene la paleta. */
export const PALETTE_SIZE = 32;

const HEX = /^#[0-9a-f]{6}$/i;

/** Problemas de una paleta (vacío si está bien): 32 colores, hex válidos, roles que existen. */
export function validatePalette(data: PaletteData): string[] {
  const errors: string[] = [];
  const names = Object.keys(data.colors ?? {});
  if (names.length !== PALETTE_SIZE) {
    errors.push(`la paleta tiene ${names.length} colores, no ${PALETTE_SIZE}`);
  }
  const seen = new Map<string, string>();
  for (const name of names) {
    const hex = data.colors[name]!;
    if (!HEX.test(hex)) {
      errors.push(`«${name}» no es un hex #rrggbb: ${hex}`);
      continue;
    }
    const key = hex.toLowerCase();
    const other = seen.get(key);
    if (other) errors.push(`«${name}» repite el color de «${other}» (${hex})`);
    else seen.set(key, name);
  }
  for (const [role, color] of Object.entries(data.roles ?? {})) {
    if (!(color in data.colors)) errors.push(`el rol «${role}» usa «${color}», que no existe`);
  }
  return errors;
}

/** Hex #rrggbb → número 0xrrggbb. */
export function hexToNumber(hex: string): number {
  if (!HEX.test(hex)) throw new Error(`Color no válido: ${hex}`);
  return parseInt(hex.slice(1), 16);
}

function channels(n: number): [number, number, number] {
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

/**
 * Distancia entre dos colores al cuadrado, con el peso «redmean» (más fiel al ojo que la RGB plana:
 * el verde pesa más y el rojo y el azul cambian de peso según lo rojo que sea el par).
 */
export function colorDistance(a: number, b: number): number {
  const [r1, g1, b1] = channels(a);
  const [r2, g2, b2] = channels(b);
  const rm = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
}

export class Palette {
  readonly name: string;
  private readonly byName = new Map<string, number>();
  private readonly roles = new Map<string, string>();
  private readonly snapCache = new Map<string, string>();

  constructor(data: PaletteData) {
    const errors = validatePalette(data);
    if (errors.length) throw new Error(`Paleta no válida: ${errors.join('; ')}`);
    this.name = data.name;
    for (const [name, hex] of Object.entries(data.colors)) this.byName.set(name, hexToNumber(hex));
    for (const [role, color] of Object.entries(data.roles)) this.roles.set(role, color);
  }

  /** Nombres de los 32 colores. */
  get colorNames(): string[] {
    return [...this.byName.keys()];
  }

  /** Los 32 colores como números, en el orden del archivo (para el filtro de paleta). */
  get values(): number[] {
    return [...this.byName.values()];
  }

  hasRole(role: string): boolean {
    return this.roles.has(role);
  }

  /** Color de un rol como número (lo que pide Pixi). Un rol desconocido es un error. */
  color(role: string): number {
    const name = this.roles.get(role);
    if (name === undefined) throw new Error(`La paleta no tiene el rol «${role}»`);
    return this.byName.get(name)!;
  }

  /** Nombre del color más cercano a un hex cualquiera (los colores de los otros data/). */
  nearestName(hex: string): string {
    const cached = this.snapCache.get(hex);
    if (cached) return cached;
    const target = hexToNumber(hex);
    let best = '';
    let bestD = Infinity;
    for (const [name, value] of this.byName) {
      const d = colorDistance(target, value);
      if (d < bestD) {
        bestD = d;
        best = name;
      }
    }
    this.snapCache.set(hex, best);
    return best;
  }

  /** Un hex cualquiera ajustado a la paleta, como hex (para lo que se pinta en un lienzo). */
  snapHex(hex: string): string {
    return `#${this.snap(hex).toString(16).padStart(6, '0')}`;
  }

  /** Hex de un rol (para lo que se pinta en un lienzo, como el gas). */
  roleHex(role: string): string {
    return `#${this.color(role).toString(16).padStart(6, '0')}`;
  }

  /** Un hex de los datos del diseñador ajustado a la paleta, como número. */
  snap(hex: string): number {
    return this.byName.get(this.nearestName(hex))!;
  }
}

/**
 * Qué entradas acaban en el mismo color de la paleta al ajustarlas: grupos de dos o más ids que
 * antes se distinguían y ahora no. Sirve para avisar al diseñador.
 */
export function paletteCollisions(
  palette: Palette,
  entries: Readonly<Record<string, string>>,
): string[][] {
  const groups = new Map<string, string[]>();
  for (const [id, hex] of Object.entries(entries)) {
    const name = palette.nearestName(hex);
    const list = groups.get(name) ?? [];
    list.push(id);
    groups.set(name, list);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}

export const PALETTE = new Palette(paletteJson as PaletteData);
