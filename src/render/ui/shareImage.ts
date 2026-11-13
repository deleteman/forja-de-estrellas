// Compartir y guardar la imagen del QR según dónde corre el juego:
// - en la APK (Capacitor): la imagen se escribe en la caché de la app y se pasa a la hoja de
//   compartir de Android (@capacitor/share); guardar la deja en Documentos (@capacitor/filesystem);
// - en el navegador: `navigator.share` con el archivo (solo en páginas seguras, https) y guardar
//   con una descarga;
// - si no se puede compartir, el botón sigue ahí y al tocarlo dice por qué (`shareBlockedText`).
// Los plugins de Capacitor se cargan solo en la APK.
import { Capacitor } from '@capacitor/core';

/** Lo que hace falta saber para decidir cómo compartir (separado para poder probarlo). */
export interface ShareEnv {
  /** Dentro de la APK. */
  native: boolean;
  /** Página segura (https o localhost): sin ella el navegador no deja compartir. */
  secure: boolean;
  /** El navegador sabe compartir archivos (`navigator.canShare({ files })`). */
  canShareFiles: boolean;
}

export type ShareWay = 'native' | 'web' | 'none';

export function shareWay(env: ShareEnv): ShareWay {
  if (env.native) return 'native';
  return env.secure && env.canShareFiles ? 'web' : 'none';
}

/** Por qué no se puede compartir aquí (y qué hacer), o null si se puede. */
export function shareBlockedText(env: ShareEnv): string | null {
  if (shareWay(env) !== 'none') return null;
  if (!env.secure)
    return 'Para compartir, abre el juego desde la web segura (https) o guarda la imagen';
  return 'Este navegador no comparte imágenes: guarda la imagen y envíala desde la galería';
}

/** Lo de este dispositivo. `file` sirve para preguntar si sabe compartir ese archivo. */
export function currentShareEnv(file?: File): ShareEnv {
  const files = file ? [file] : [new File([''], 'qr.png', { type: 'image/png' })];
  return {
    native: Capacitor.isNativePlatform(),
    secure: window.isSecureContext,
    canShareFiles: typeof navigator.canShare === 'function' && navigator.canShare({ files }),
  };
}

export type ShareResult = 'shared' | 'cancelled' | 'failed' | 'blocked';

/** El contenido del archivo en base64 (sin la cabecera «data:...;base64,»). */
function toBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

const isCancel = (e: unknown) => /cancel|abort/i.test(String((e as Error)?.message ?? e));

/** Comparte la imagen por la hoja del móvil. */
export async function shareImage(file: File, title: string): Promise<ShareResult> {
  const way = shareWay(currentShareEnv(file));
  if (way === 'none') return 'blocked';
  try {
    if (way === 'native') {
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      const { Share } = await import('@capacitor/share');
      const { uri } = await Filesystem.writeFile({
        path: file.name,
        data: await toBase64(file),
        directory: Directory.Cache,
      });
      await Share.share({ title, files: [uri], dialogTitle: title });
    } else {
      await navigator.share({ files: [file], title });
    }
    return 'shared';
  } catch (e) {
    if ((e as Error)?.name === 'AbortError' || isCancel(e)) return 'cancelled';
    return 'failed';
  }
}

/** Guarda la imagen: en la APK, en Documentos; en el navegador, como descarga. */
export async function saveImage(file: File): Promise<'saved' | 'downloaded' | 'failed'> {
  if (Capacitor.isNativePlatform()) {
    try {
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      await Filesystem.writeFile({
        path: file.name,
        data: await toBase64(file),
        directory: Directory.Documents,
      });
      return 'saved';
    } catch {
      return 'failed';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
