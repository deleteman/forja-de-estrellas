// Leer un QR: con el lector del navegador (BarcodeDetector, en Chrome) si lo hay y, si no o si no
// lo encuentra, con la librería `jsqr` (iPhone, la APK). Sirve para los fotogramas de la cámara y
// para una foto de la galería. Solo se aceptan textos que parezcan un código del juego.

/** ¿Parece un código de Forja de Estrellas? (FE1-, FE2-...) */
export function looksLikeCode(text: string | null | undefined): text is string {
  return !!text && /FE\d+-/.test(text);
}

/** Lado máximo de la imagen que se analiza (las fotos del móvil son enormes). */
export const SCAN_MAX_SIDE = 1024;

/** Tamaño al que se reduce una imagen para leerla, sin agrandarla nunca. */
export function scanSize(w: number, h: number, max = SCAN_MAX_SIDE): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

interface NativeDetector {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue: string }>>;
}

let native: NativeDetector | null | undefined;

async function nativeDetector(): Promise<NativeDetector | null> {
  if (native !== undefined) return native;
  native = null;
  const Ctor = (globalThis as { BarcodeDetector?: new (o: object) => NativeDetector })
    .BarcodeDetector;
  if (!Ctor) return null;
  try {
    native = new Ctor({ formats: ['qr_code'] });
  } catch {
    native = null;
  }
  return native;
}

/** Busca un código en lo que hay dibujado en el lienzo. */
export async function scanCanvas(canvas: HTMLCanvasElement): Promise<string | null> {
  const detector = await nativeDetector();
  if (detector) {
    try {
      const found = (await detector.detect(canvas)).map((r) => r.rawValue).find(looksLikeCode);
      if (found) return found;
    } catch {
      // Si el lector del navegador falla, se prueba con jsqr.
    }
  }
  const { default: jsQR } = await import('jsqr');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const found = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
  return looksLikeCode(found?.data) ? found.data : null;
}

/** Dibuja una imagen (reducida) en el lienzo y busca un código. */
export async function scanImage(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  w: number,
  h: number,
): Promise<string | null> {
  const size = scanSize(w, h);
  canvas.width = size.w;
  canvas.height = size.h;
  canvas.getContext('2d', { willReadFrequently: true })!.drawImage(source, 0, 0, size.w, size.h);
  return scanCanvas(canvas);
}

/** Lee el QR de una foto (la imagen que llegó por WhatsApp): reducida y, si no sale, más grande. */
export async function scanFile(file: Blob): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    for (const max of [SCAN_MAX_SIDE, SCAN_MAX_SIDE * 2]) {
      const size = scanSize(bitmap.width, bitmap.height, max);
      canvas.width = size.w;
      canvas.height = size.h;
      canvas
        .getContext('2d', { willReadFrequently: true })!
        .drawImage(bitmap, 0, 0, size.w, size.h);
      const found = await scanCanvas(canvas);
      if (found) return found;
    }
    return null;
  } finally {
    bitmap.close();
  }
}
