// Las imágenes a color de art/ que se dibujan tal cual (sin teñir): edificios de los pueblos y,
// más adelante, personajes. Los datos las nombran por su ruta («art/edificios/humanos/choza.png»)
// y aquí se pasa a la URL que da Vite. Cargarlas es cosa de cada Painter.
const URLS = import.meta.glob(['../../art/edificios/**/*.png', '../../art/personajes/**/*.png'], {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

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

/** Dibujos píxel a píxel con nombre («pixels:árbol»), hechos lienzo la primera vez que se piden. */
const PIXEL_DEFS = new Map<string, { rows: readonly string[]; colors: Record<string, string> }>();
/** Los dibujos píxel a píxel ya hechos lienzo (no se olvidan). */
const PIXELS = new Map<string, SpriteSource>();
/** Imágenes hechas por código (el suelo de cada pueblo), las más recientes al final. */
const MADE = new Map<string, SpriteSource>();
/** Las hechas por código que se guardan a la vez (si se pasa, se olvidan las más viejas). */
export const MADE_MAX = 48;
const forgetters: Array<(path: string) => void> = [];

/** Quien guarde algo de una imagen (Pixi, su textura) se entera de cuándo se olvida. */
export function onForget(fn: (path: string) => void): void {
  forgetters.push(fn);
}

function canvasOf(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Registra un dibujo píxel a píxel ('.' transparente) con el color de cada letra. */
export function registerPixels(
  path: string,
  rows: readonly string[],
  colors: Record<string, string>,
): void {
  if (!PIXEL_DEFS.has(path)) PIXEL_DEFS.set(path, { rows, colors });
}

/** Guarda una imagen RGBA hecha por código con su nombre; false si no hay lienzos (Node). */
export function registerImage(
  path: string,
  w: number,
  h: number,
  rgba: Uint8ClampedArray,
): boolean {
  const canvas = canvasOf(w, h);
  const g = canvas?.getContext('2d');
  if (!canvas || !g) return false;
  const data = g.createImageData(w, h);
  data.data.set(rgba);
  g.putImageData(data, 0, 0);
  MADE.delete(path);
  MADE.set(path, { source: canvas, w, h });
  while (MADE.size > MADE_MAX) {
    const old = MADE.keys().next().value as string;
    MADE.delete(old);
    for (const fn of forgetters) fn(old);
  }
  return true;
}

/** ¿Sigue guardada esa imagen hecha por código? */
export function hasImage(path: string): boolean {
  return MADE.has(path);
}

/** Lo que se dibuja de una ruta: de art/, un dibujo píxel a píxel o una hecha por código. */
export function spriteSource(path: string): SpriteSource | null {
  const made = MADE.get(path) ?? PIXELS.get(path);
  if (made) return made;
  const pix = PIXEL_DEFS.get(path);
  if (pix) {
    const w = pix.rows[0]?.length ?? 0;
    const h = pix.rows.length;
    const canvas = canvasOf(w, h);
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return null;
    pix.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const c = pix.colors[row[x]!];
        if (!c) continue;
        g.fillStyle = c;
        g.fillRect(x, y, 1, 1);
      }
    });
    const src = { source: canvas, w, h };
    // Los dibujos de los objetos son pocos y se usan siempre: van aparte y no se olvidan.
    PIXELS.set(path, src);
    return src;
  }
  const img = loadedImage(path);
  return img ? { source: img, w: img.naturalWidth, h: img.naturalHeight } : null;
}
