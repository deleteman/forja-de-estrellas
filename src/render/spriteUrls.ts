// Las imágenes a color de art/ que se dibujan tal cual (sin teñir): edificios y objetos de los
// pueblos y, más adelante, personajes. Los datos las nombran por su ruta («art/edificios/humanos/choza.png»)
// y aquí se pasa a la URL que da Vite. Cargarlas es cosa de cada Painter.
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

/** Lo que se dibuja de una ruta de art/ (null mientras carga o si no existe). */
export function spriteSource(path: string): SpriteSource | null {
  const img = loadedImage(path);
  return img ? { source: img, w: img.naturalWidth, h: img.naturalHeight } : null;
}
