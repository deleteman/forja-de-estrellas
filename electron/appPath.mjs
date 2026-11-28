// Traduce una dirección app://forja/... al archivo de dist/ que la sirve. Pura, sin Electron,
// para poder probarla. Nunca devuelve algo fuera de `root` (nada de «../»).
import path from 'node:path';

/** Esquema y host con los que se carga el juego en la versión de escritorio. */
export const APP_SCHEME = 'app';
export const APP_HOST = 'forja';
export const APP_URL = `${APP_SCHEME}://${APP_HOST}/index.html`;

/** Archivo de `root` para `url`, o null si la dirección no es del juego o sale de `root`. */
export function resolveAppPath(root, url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== `${APP_SCHEME}:` || parsed.host !== APP_HOST) return null;
  let rel;
  try {
    rel = decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }
  if (rel === '/' || rel === '') rel = '/index.html';
  const base = path.resolve(root);
  const file = path.resolve(base, '.' + rel);
  if (file !== base && !file.startsWith(base + path.sep)) return null;
  return file;
}
