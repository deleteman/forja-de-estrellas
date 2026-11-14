// Dibuja el gas como niebla pixelada. El color va del azul grisáceo (hidrógeno puro) al violeta
// y al dorado según la metalicidad; el brillo, según la densidad. GasTiles calcula la imagen de
// cada trozo de gas (una casilla por celda, una tesela de size × size) y la comparten los dos
// renders: el Canvas la pone con putImageData en un lienzo por tesela y Pixi la sube como textura.
// Solo se rehacen las celdas que cambian y solo en los trozos que se ven. De lejos (un trozo de
// menos de FAR_CHUNK_PX píxeles) cada trozo es un cuadrado de su color medio (`farTiles`).
import { chunkRange, type Chunk } from '../sim/chunks';
import { chunkMetallicity, type GasGrid } from '../sim/gas';
import type { Camera } from './camera';
import { VIEW_H, VIEW_W } from './screen';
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

/** Un trozo más pequeño que esto en pantalla se dibuja como un solo cuadrado de su color medio. */
export const FAR_CHUNK_PX = 8;
/** Trozos lejanos cuyo color medio se rehace en cada fotograma (el resto espera su turno). */
const FAR_PER_FRAME = 24;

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

/** Ruido fijo de una celda (0,85..1,15) para que la niebla no se vea plana; vale en negativo. */
export function cellNoise(x: number, y: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return 0.85 + ((h >>> 0) / 0xffffffff) * 0.3;
}

/** La imagen de un trozo de gas. */
export interface GasTile {
  chunk: Chunk;
  /** RGBA de size × size. */
  data: Uint8ClampedArray;
  /** Sube en cada cambio de la imagen (quien la dibuja la vuelve a subir si cambió). */
  version: number;
  /** Color medio, para verlo de lejos (null hasta calcularlo). */
  far: { rgb: RGB; alpha: number } | null;
  /** Lo que tenía cada celda la última vez (NaN: aún sin pintar). */
  lastDensity: Float32Array;
  lastMetal: Float32Array;
  noise: Float32Array;
}

/** Recuadro de celdas que se ve con la cámara. */
export function viewCells(camera: Camera): { x0: number; y0: number; x1: number; y1: number } {
  const [x0, y0] = camera.toWorld(0, 0);
  const [x1, y1] = camera.toWorld(VIEW_W, VIEW_H);
  return { x0, y0, x1, y1 };
}

/** Las teselas de la niebla, una por trozo de gas, con caché por celda. */
export class GasTiles {
  readonly tiles = new Map<number, GasTile>();
  /** Celdas rehechas en la última actualización. */
  dirty = 0;
  /** Teselas que se ven tras la última actualización (de cerca). */
  visible: GasTile[] = [];
  /** Teselas que ya no tienen trozo: quien las dibuja libera lo suyo. */
  removed: GasTile[] = [];
  private farTurn = 0;

  constructor(
    readonly gas: GasGrid,
    private readonly stops: GasStops = GAS_STOPS,
  ) {}

  private tileOf(c: Chunk): GasTile {
    let t = this.tiles.get(c.key);
    if (t && t.chunk === c) return t;
    const s = this.gas.size;
    const n = s * s;
    const noise = new Float32Array(n);
    for (let j = 0; j < n; j++) noise[j] = cellNoise(c.x0 + (j % s), c.y0 + Math.floor(j / s));
    t = {
      chunk: c,
      data: new Uint8ClampedArray(n * 4),
      version: 0,
      far: null,
      lastDensity: new Float32Array(n).fill(Number.NaN),
      lastMetal: new Float32Array(n).fill(Number.NaN),
      noise,
    };
    this.tiles.set(c.key, t);
    return t;
  }

  /** Quita las teselas cuyo trozo ya no existe (se apuntan en `removed`). */
  private prune(): void {
    this.removed = [];
    for (const [key, t] of this.tiles) {
      if (this.gas.chunks.get(key) === t.chunk) continue;
      this.tiles.delete(key);
      this.removed.push(t);
    }
  }

  /**
   * De cerca: rehace las celdas que han cambiado en los trozos del recuadro (en celdas) y deja
   * en `visible` sus teselas. Sin recuadro, todos los trozos. Devuelve las celdas rehechas.
   */
  update(view?: { x0: number; y0: number; x1: number; y1: number }): number {
    this.prune();
    const gas = this.gas;
    const r = view && chunkRange(gas, view.x0, view.y0, view.x1, view.y1);
    let dirty = 0;
    this.visible = [];
    for (const c of gas.chunks.values()) {
      if (r && (c.ix < r.ix0 || c.ix > r.ix1 || c.iy < r.iy0 || c.iy > r.iy1)) continue;
      const t = this.tileOf(c);
      const d = this.paintTile(t);
      if (d > 0) {
        t.version++;
        t.far = null;
      }
      dirty += d;
      this.visible.push(t);
    }
    this.dirty = dirty;
    return dirty;
  }

  /**
   * De lejos: el color medio de cada trozo del recuadro. Solo se rehacen FAR_PER_FRAME por
   * fotograma (y los que aún no lo tienen), así alejarse con cientos de trozos no cuesta de más.
   */
  farTiles(view: { x0: number; y0: number; x1: number; y1: number }): GasTile[] {
    this.prune();
    const gas = this.gas;
    const r = chunkRange(gas, view.x0, view.y0, view.x1, view.y1);
    const out: GasTile[] = [];
    let k = 0;
    let redone = 0;
    for (const c of gas.chunks.values()) {
      k++;
      if (c.ix < r.ix0 || c.ix > r.ix1 || c.iy < r.iy0 || c.iy > r.iy1) continue;
      const t = this.tileOf(c);
      const turn = (k + this.farTurn) % Math.max(1, Math.ceil(gas.chunks.size / FAR_PER_FRAME));
      if (!t.far || (turn === 0 && redone < FAR_PER_FRAME)) {
        t.far = this.average(c);
        redone++;
      }
      if (t.far.alpha > 0) out.push(t);
    }
    this.farTurn++;
    this.dirty = 0;
    return out;
  }

  private average(c: Chunk): { rgb: RGB; alpha: number } {
    let d = 0;
    let light = 0;
    for (let j = 0; j < c.density.length; j++) {
      const v = c.density[j]!;
      if (v <= 0) continue;
      d += v;
      light += v - c.groups[0]![j]! - c.groups[1]![j]!;
    }
    const n = c.density.length;
    const metal = d > 0 ? Math.max(0, light / d) : 0;
    // Lo que brilla de media: la densidad media, pero sin que una nube pequeña desaparezca.
    const t = gasIntensity(Math.max(d / n, d > 0 ? 0.01 : 0));
    return { rgb: gasColor(metal, this.stops), alpha: Math.min(1, t * 1.2) };
  }

  /** Pinta las celdas cambiadas de una tesela. Devuelve cuántas. */
  private paintTile(t: GasTile): number {
    const c = t.chunk;
    const { data, noise, lastDensity, lastMetal } = t;
    let dirty = 0;
    for (let j = 0; j < c.density.length; j++) {
      const d = c.density[j]!;
      const metal = d > 0.002 ? chunkMetallicity(c, j) : 0;
      // Float32 para comparar igual que lo que se guarda.
      if (Math.fround(d) === lastDensity[j] && Math.fround(metal) === lastMetal[j]) continue;
      lastDensity[j] = d;
      lastMetal[j] = metal;
      dirty++;
      const p = j * 4;
      const v = gasIntensity(d) * noise[j]!;
      if (v <= 0) {
        data[p] = data[p + 1] = data[p + 2] = data[p + 3] = 0;
        continue;
      }
      // Lo que se ve es el color × brillo con opacidad a: se guarda sin premultiplicar (color × v / a)
      // porque el Canvas y Pixi multiplican por a al dibujar. Antes se multiplicaba dos veces y el
      // gas fino salía más oscuro que el espacio (manchas negras).
      const a = Math.min(1, v * 1.2);
      const [r, g, b] = gasColor(metal, this.stops);
      data[p] = (r * v) / a;
      data[p + 1] = (g * v) / a;
      data[p + 2] = (b * v) / a;
      data[p + 3] = 255 * a;
    }
    return dirty;
  }
}

/** ¿Se dibuja de lejos (un color por trozo)? */
export function gasIsFar(gas: GasGrid, camera: Camera): boolean {
  return gas.size * camera.cellPx < FAR_CHUNK_PX;
}

/** Color CSS de un trozo visto de lejos. */
export function farColor(rgb: RGB): string {
  const h = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
  return `#${h(rgb[0])}${h(rgb[1])}${h(rgb[2])}`;
}

/** La niebla en el Canvas 2D: un lienzo pequeño por tesela, escalado sin suavizado. */
export class GasLayer {
  private readonly tiles: GasTiles;
  private readonly canvases = new WeakMap<GasTile, { canvas: HTMLCanvasElement; version: number }>();

  constructor(private readonly gas: GasGrid) {
    this.tiles = new GasTiles(gas);
  }

  draw(target: CanvasRenderingContext2D, camera: Camera): void {
    const { gas } = this;
    const s = gas.size;
    const view = viewCells(camera);
    const ppc = camera.cellPx;
    if (gasIsFar(gas, camera)) {
      for (const t of this.tiles.farTiles(view)) {
        const [sx, sy] = camera.toScreen(t.chunk.x0, t.chunk.y0);
        target.globalAlpha = t.far!.alpha;
        target.fillStyle = farColor(t.far!.rgb);
        target.fillRect(Math.floor(sx), Math.floor(sy), Math.ceil(s * ppc), Math.ceil(s * ppc));
      }
      target.globalAlpha = 1;
      return;
    }
    this.tiles.update(view);
    target.imageSmoothingEnabled = false;
    for (const t of this.tiles.visible) {
      const c = this.canvasOf(t);
      // Bordes redondeados igual a los dos lados: las teselas vecinas no dejan rendija.
      const x0 = Math.round((t.chunk.x0 - camera.x) * ppc);
      const y0 = Math.round((t.chunk.y0 - camera.y) * ppc);
      const x1 = Math.round((t.chunk.x0 + s - camera.x) * ppc);
      const y1 = Math.round((t.chunk.y0 + s - camera.y) * ppc);
      target.drawImage(c, x0, y0, x1 - x0, y1 - y0);
    }
  }

  private canvasOf(t: GasTile): HTMLCanvasElement {
    let e = this.canvases.get(t);
    if (!e) {
      const canvas = document.createElement('canvas');
      canvas.width = this.gas.size;
      canvas.height = this.gas.size;
      e = { canvas, version: -1 };
      this.canvases.set(t, e);
    }
    if (e.version !== t.version) {
      const g = e.canvas.getContext('2d');
      if (g) {
        const img = g.createImageData(this.gas.size, this.gas.size);
        img.data.set(t.data);
        g.putImageData(img, 0, 0);
      }
      e.version = t.version;
    }
    return e.canvas;
  }
}
