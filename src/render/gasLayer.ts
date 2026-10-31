// Dibuja el gas como niebla pixelada. El color va del azul grisáceo (hidrógeno puro) al violeta
// y al dorado según la metalicidad; el brillo, según la densidad.
import { metallicity, type GasGrid } from '../sim/gas';
import type { Camera } from './camera';

type RGB = [number, number, number];

const PURE: RGB = [70, 92, 150];
const VIOLET: RGB = [150, 80, 190];
const GOLD: RGB = [240, 185, 80];

/** Metalicidad a la que el gas ya se ve violeta del todo, y dorado del todo. */
const METAL_VIOLET = 0.01;
const METAL_GOLD = 0.04;

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Color del gas según su metalicidad (sin el brillo). */
export function gasColor(metal: number): RGB {
  if (metal <= METAL_VIOLET) return mix(PURE, VIOLET, Math.max(0, metal) / METAL_VIOLET);
  return mix(VIOLET, GOLD, Math.min(1, (metal - METAL_VIOLET) / (METAL_GOLD - METAL_VIOLET)));
}

/** Brillo (0..1) según la densidad: crece rápido al principio y se satura. */
export function gasIntensity(density: number): number {
  if (density <= 0.002) return 0;
  return Math.min(1, 1 - Math.exp(-density * 0.9)) * 0.95 + 0.05;
}

export class GasLayer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private readonly noise: Float32Array;

  constructor(private readonly gas: GasGrid) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = gas.cols;
    this.canvas.height = gas.rows;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Sin Canvas 2D');
    this.ctx = ctx;
    this.image = ctx.createImageData(gas.cols, gas.rows);
    // Un poco de ruido fijo por celda para que la niebla no se vea plana.
    this.noise = new Float32Array(gas.cols * gas.rows);
    let s = 12345;
    for (let i = 0; i < this.noise.length; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      this.noise[i] = 0.85 + (s / 0x7fffffff) * 0.3;
    }
  }

  draw(target: CanvasRenderingContext2D, camera: Camera): void {
    const { gas, image, noise } = this;
    const data = image.data;
    for (let i = 0; i < gas.density.length; i++) {
      const d = gas.density[i]!;
      const p = i * 4;
      const t = gasIntensity(d) * noise[i]!;
      if (t <= 0) {
        data[p] = data[p + 1] = data[p + 2] = data[p + 3] = 0;
        continue;
      }
      const [r, g, b] = gasColor(metallicity(gas, i));
      data[p] = r * t;
      data[p + 1] = g * t;
      data[p + 2] = b * t;
      data[p + 3] = 255 * Math.min(1, t * 1.2);
    }
    this.ctx.putImageData(image, 0, 0);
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
