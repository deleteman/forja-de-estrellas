// Rejilla de píxeles del retrato (32 × 32): cada casilla es un color o null (transparente). Las
// piezas (cabeza, ojos, pelo, detalles) pintan aquí; no toca el DOM, así que se puede probar.

export const PORTRAIT_PX = 32;

export class PixelGrid {
  readonly data: Array<string | null>;
  constructor(
    readonly w = PORTRAIT_PX,
    readonly h = PORTRAIT_PX,
  ) {
    this.data = new Array<string | null>(w * h).fill(null);
  }
  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  set(x: number, y: number, color: string): void {
    const i = Math.round(x);
    const j = Math.round(y);
    if (this.inside(i, j)) this.data[j * this.w + i] = color;
  }
  get(x: number, y: number): string | null {
    return this.inside(x, y) ? this.data[y * this.w + x]! : null;
  }
  rect(x: number, y: number, w: number, h: number, color: string): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, color);
  }
}

/** Oscurece (t > 0) o aclara (t < 0) un color #rrggbb. */
export function shade(hex: string, t: number): string {
  const n = parseInt(hex.slice(1, 7), 16) || 0;
  const target = t >= 0 ? 0 : 255;
  const k = Math.min(1, Math.abs(t));
  const c = (v: number) => Math.round(v + (target - v) * k);
  const r = c((n >> 16) & 255);
  const g = c((n >> 8) & 255);
  const b = c(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Dónde quedó la cabeza: lo que necesitan los ojos, el pelo y los detalles para colocarse. */
export interface HeadBox {
  cx: number;
  top: number;
  bottom: number;
  /** Medio ancho de la cabeza en la fila y (0 fuera de ella). */
  halfAt(y: number): number;
  /** Fila de los ojos. */
  eyeY: number;
  skin: string;
}
