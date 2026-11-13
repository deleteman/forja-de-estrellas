// QR de los códigos de escenario (librería `qrcode`): el código FE2- va en modo alfanumérico,
// con corrección M (aguanta una foto un poco borrosa o comprimida por WhatsApp). La librería se
// carga al hacer el primer QR, no al abrir el juego.
import type { QRCodeSegment } from 'qrcode';

export const QR_ERROR_LEVEL = 'M' as const;
/** Módulos de margen blanco alrededor (los lectores lo necesitan). */
export const QR_MARGIN = 4;

/** El código como segmento alfanumérico (más corto en el QR que como texto). */
export function qrSegments(code: string): QRCodeSegment[] {
  return [{ data: code, mode: 'alphanumeric' }];
}

/** Versión del QR (1 a 40: tamaño) que sale para un código. */
export async function qrVersion(code: string): Promise<number> {
  const QRCode = await import('qrcode');
  return QRCode.create(qrSegments(code), { errorCorrectionLevel: QR_ERROR_LEVEL }).version;
}

/**
 * Dibuja el QR en un lienzo: el QR en blanco y negro (lo que mejor leen las cámaras) y debajo el
 * nombre del juego y el título, para que se entienda la imagen al recibirla.
 */
export async function drawQr(canvas: HTMLCanvasElement, code: string, title: string) {
  const QRCode = await import('qrcode');
  const qr = document.createElement('canvas');
  await QRCode.toCanvas(qr, qrSegments(code), {
    errorCorrectionLevel: QR_ERROR_LEVEL,
    margin: QR_MARGIN,
    width: 480,
    color: { dark: '#000000', light: '#ffffff' },
  });
  const label = 56;
  canvas.width = qr.width;
  canvas.height = qr.height + label;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(qr, 0, 0);
  ctx.fillStyle = '#0a0c1c';
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(title, canvas.width / 2, qr.height + 18, canvas.width - 24);
  ctx.font = '15px sans-serif';
  ctx.fillText('Forja de Estrellas · ábrelo en «Abrir código»', canvas.width / 2, qr.height + 42);
}

/** El lienzo como imagen PNG (para compartirla o guardarla). */
export function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

/** Nombre de archivo de la imagen: «forja-mi-universo.png». */
export function qrFileName(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `forja-${slug || 'escenario'}.png`;
}
