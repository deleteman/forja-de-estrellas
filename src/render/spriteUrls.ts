// Las imágenes a color de art/ que se dibujan tal cual (sin teñir): edificios y objetos de los
// pueblos y, más adelante, personajes. Los datos las nombran por su ruta («art/edificios/humanos/choza.png»)
// y aquí se pasa a la URL que da Vite. Cargarlas es cosa de cada Painter.
import type { ColorSwap } from './painter';

const URLS = import.meta.glob(
  [
    '../../art/edificios/**/*.png',
    '../../art/personajes/**/*.png',
    '../../art/terreno/pueblo/objetos/*.png',
  ],
  { eager: true, query: '?url', import: 'default' },
) as Record<string, string>;

/** La URL de una imagen de art/ por su ruta desde la raíz del proyecto (null si no existe). */
export function spriteUrl(path: string): string | null {
  return URLS[`../../${path}`] ?? null;
}

/** Lo que se dibuja de una imagen: el lienzo o la imagen y su tamaño. */
export interface SpriteSource {
  source: HTMLImageElement | HTMLCanvasElement;
  w: number;
  h: number;
}

/** Imágenes de art/ ya pedidas (se cargan la primera vez que alguien las dibuja). */
const IMAGES = new Map<string, HTMLImageElement | null>();

/** La imagen si ya está cargada; si no, la pide y devuelve null. */
export function loadedImage(path: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let img = IMAGES.get(path);
  if (img === undefined) {
    const url = spriteUrl(path);
    img = url ? new Image() : null;
    if (img && url) img.src = url;
    IMAGES.set(path, img);
  }
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

/**
 * Lo que se dibuja de una ruta de art/ (null mientras carga o si no existe); con `swap`, una copia
 * con esos colores cambiados (la piel y el pelo de cada persona), hecha una vez.
 */
export function spriteSource(path: string, swap?: ColorSwap): SpriteSource | null {
  const img = loadedImage(path);
  if (!img) return null;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!swap || swap.pairs.length === 0) return { source: img, w, h };
  const key = `${path}|${swap.key}`;
  let canvas = SWAPPED.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, w, h);
    swapRgba(data.data, swap.pairs);
    g.putImageData(data, 0, 0);
    SWAPPED.set(key, canvas);
  }
  return { source: canvas, w, h };
}

/** Copias con colores cambiados, por ruta y `swap.key`. */
const SWAPPED = new Map<string, HTMLCanvasElement>();

/** Un color #rrggbb como número 0xrrggbb (null si no lo es). */
function hexNumber(hex: string): number | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  return m ? parseInt(m[1]!, 16) : null;
}

/** Cambia en unos píxeles RGBA cada color exacto `from` por `to` (sin tocar la transparencia). */
export function swapRgba(
  data: Uint8ClampedArray,
  pairs: ReadonlyArray<readonly [string, string]>,
): void {
  const map = new Map<number, number>();
  for (const [from, to] of pairs) {
    const a = hexNumber(from);
    const b = hexNumber(to);
    if (a !== null && b !== null && !map.has(a)) map.set(a, b);
  }
  if (map.size === 0) return;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const to = map.get((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!);
    if (to === undefined) continue;
    data[i] = (to >> 16) & 0xff;
    data[i + 1] = (to >> 8) & 0xff;
    data[i + 2] = to & 0xff;
  }
}
