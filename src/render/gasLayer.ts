// Dibuja el gas como niebla pixelada. El color va del azul grisáceo (hidrógeno puro) al violeta
// y al dorado según la metalicidad; el brillo, según la densidad. GasPixels calcula la imagen (una
// casilla por celda) y la comparten los dos renders: el Canvas la pone con putImageData y Pixi la
// sube como textura. Solo se rehacen las celdas que cambian.
import { metallicity, type GasGrid } from '../sim/gas';
import type { Camera } from './camera';
import { hexToRgb } from './starColors';

type RGB = [number, number, number];

/** Los tres colores de la niebla: hidrógeno puro, violeta y dorado. */
export interface GasStops {
  pure: RGB;
  violet: RGB;
  gold: RGB;
}

/** Los de siempre (Canvas). Pixi pasa los de su paleta. */
export const GAS_STOPS: GasStops = {
  pure: [70, 92, 150],
  violet: [150, 80, 190],
  gold: [240, 185, 80],
};

/** Colores de la niebla a partir de tres hex. */
export function gasStops(pure: string, violet: string, gold: string): GasStops {
  return { pure: hexToRgb(pure), violet: hexToRgb(violet), gold: hexToRgb(gold) };
}

/** Metalicidad a la que el gas ya se ve violeta del todo, y dorado del todo. */
const METAL_VIOLET = 0.01;
const METAL_GOLD = 0.04;

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Color del gas según su metalicidad (sin el brillo). */
export function gasColor(metal: number, stops: GasStops = GAS_STOPS): RGB {
  if (metal <= METAL_VIOLET) {
    return mix(stops.pure, stops.violet, Math.max(0, metal) / METAL_VIOLET);
  }
  const t = Math.min(1, (metal - METAL_VIOLET) / (METAL_GOLD - METAL_VIOLET));
  return mix(stops.violet, stops.gold, t);
}

/** Brillo (0..1) según la densidad: crece rápido al principio y se satura. */
export function gasIntensity(density: number): number {
  if (density <= 0.002) return 0;
  return Math.min(1, 1 - Math.exp(-density * 0.9)) * 0.95 + 0.05;
}

/** La imagen RGBA de la niebla, una casilla por celda, con caché por celda. */
export class GasPixels {
  readonly data: Uint8ClampedArray;
  private readonly noise: Float32Array;
  private readonly lastDensity: Float32Array;
  private readonly lastMetal: Float32Array;
  /** Celdas rehechas en la última actualización. */
  dirty = 0;

  constructor(
    readonly gas: GasGrid,
    private readonly stops: GasStops = GAS_STOPS,
  ) {
    const n = gas.cols * gas.rows;
    this.data = new Uint8ClampedArray(n * 4);
    // NaN: la primera vez todas las celdas cuentan como cambiadas.
    this.lastDensity = new Float32Array(n).fill(Number.NaN);
    this.lastMetal = new Float32Array(n).fill(Number.NaN);
    // Un poco de ruido fijo por celda para que la niebla no se vea plana.
    this.noise = new Float32Array(n);
    let s = 12345;
    for (let i = 0; i < n; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      this.noise[i] = 0.85 + (s / 0x7fffffff) * 0.3;
    }
  }

  /** Rehace las celdas cuyo gas ha cambiado. Devuelve cuántas. */
  update(): number {
    const { gas, data, noise, lastDensity, lastMetal } = this;
    let dirty = 0;
    for (let i = 0; i < gas.density.length; i++) {
      const d = gas.density[i]!;
      const metal = d > 0.002 ? metallicity(gas, i) : 0;
      // Float32 para comparar igual que lo que se guarda.
      if (Math.fround(d) === lastDensity[i] && Math.fround(metal) === lastMetal[i]) continue;
      lastDensity[i] = d;
      lastMetal[i] = metal;
      dirty++;
      const p = i * 4;
      const t = gasIntensity(d) * noise[i]!;
      if (t <= 0) {
        data[p] = data[p + 1] = data[p + 2] = data[p + 3] = 0;
        continue;
      }
      const [r, g, b] = gasColor(metal, this.stops);
      data[p] = r * t;
      data[p + 1] = g * t;
      data[p + 2] = b * t;
      data[p + 3] = 255 * Math.min(1, t * 1.2);
    }
    this.dirty = dirty;
    return dirty;
  }
}

/** La niebla en el Canvas 2D: la imagen en un lienzo pequeño, escalada sin suavizado. */
export class GasLayer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private readonly pixels: GasPixels;

  constructor(private readonly gas: GasGrid) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = gas.cols;
    this.canvas.height = gas.rows;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Sin Canvas 2D');
    this.ctx = ctx;
    this.image = ctx.createImageData(gas.cols, gas.rows);
    this.pixels = new GasPixels(gas);
  }

  draw(target: CanvasRenderingContext2D, camera: Camera): void {
    if (this.pixels.update() > 0) {
      this.image.data.set(this.pixels.data);
      this.ctx.putImageData(this.image, 0, 0);
    }
    const { gas } = this;
    const ppc = camera.cellPx;
    target.imageSmoothingEnabled = false;
    target.drawImage(
      this.canvas,
      Math.round(-camera.x * ppc),
      Math.round(-camera.y * ppc),
      Math.round(gas.cols * ppc),
      Math.round(gas.rows * ppc),
    );
  }
}
