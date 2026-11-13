// Códigos de escenario (sección 12 del GDD), con el prefijo de la versión del formato:
// - FE2- (el de ahora, para el QR): escenario empaquetado (packed.ts) → deflate → base44.
// - FE1- (el de antes, solo se lee): JSON → deflate → base64url.
// La lectura nunca lanza: un código roto devuelve el motivo.
import type { Rules } from '../rules/config';
import { GAS_GROUPING, fromBase44, packScenario, toBase44, unpackScenario } from './packed';
import { scenarioProblem, type Scenario } from './scenario';

export const CODE_PREFIX = 'FE2-';
export const OLD_PREFIX = 'FE1-';
/**
 * Caracteres que caben en un QR que se lee bien con la cámara desde otra pantalla o una foto
 * (versión 25 con corrección M, modo alfanumérico). Si no cabe, el gas se agrupa más.
 */
export const QR_MAX_CHARS = 1250;

export type DecodeResult = { ok: true; scenario: Scenario } | { ok: false; reason: string };

/** ¿Puede este navegador comprimir y descomprimir? (CompressionStream: Safari 16.4+, Chrome 80+). */
export function canCompress(): boolean {
  return typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
}

async function pipe(
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * El código de un escenario: el gas tan fino como quepa en un QR legible (QR_MAX_CHARS); si ni
 * con el gas más grueso cabe, el más corto que salga.
 */
export async function encodeScenario(s: Scenario): Promise<string> {
  if (!canCompress()) throw new Error('Este navegador no puede crear códigos');
  let code = '';
  for (const m of GAS_GROUPING) {
    const bytes = await pipe(packScenario(s, m), new CompressionStream('deflate-raw'));
    code = CODE_PREFIX + toBase44(bytes);
    if (code.length <= QR_MAX_CHARS) break;
  }
  return code;
}

/** El código en el formato de antes (FE1-; lo usan las pruebas de compatibilidad). */
export async function encodeOldScenario(s: Scenario): Promise<string> {
  if (!canCompress()) throw new Error('Este navegador no puede crear códigos');
  const json = new TextEncoder().encode(JSON.stringify(s));
  return OLD_PREFIX + toBase64Url(await pipe(json, new CompressionStream('deflate-raw')));
}

/**
 * Lee un código (con espacios, saltos de línea o el texto del mensaje alrededor, como llega de
 * WhatsApp). Nunca lanza:
 * si algo falla, dice por qué.
 */
export async function decodeScenario(code: string, base: Rules): Promise<DecodeResult> {
  const clean = code.replace(/\s+/g, '');
  // Si llega el mensaje entero («Título · Forja de Estrellas» y el código), se busca el código.
  const at = clean.search(/FE\d+-/);
  const text = at > 0 ? clean.slice(at) : clean;
  if (!text.startsWith('FE') || !text.includes('-')) {
    return { ok: false, reason: 'Eso no parece un código de Forja de Estrellas' };
  }
  if (text.startsWith(CODE_PREFIX)) return decodePacked(text.slice(CODE_PREFIX.length), base);
  if (!text.startsWith(OLD_PREFIX)) {
    return { ok: false, reason: 'El código es de una versión más nueva del juego' };
  }
  const body = text.slice(OLD_PREFIX.length);
  // Un código solo tiene letras, números, «-» y «_»: los puntos son de un texto recortado.
  if (/[.…]/.test(body)) {
    return { ok: false, reason: 'El código llegó cortado (tiene «...» en medio): cópialo entero' };
  }
  if (!/^[A-Za-z0-9_-]*$/.test(body)) {
    return { ok: false, reason: 'El código está roto: tiene letras que no son de un código' };
  }
  if (!canCompress()) return { ok: false, reason: 'Este navegador no puede abrir códigos' };
  let raw: unknown;
  try {
    const bytes = await pipe(fromBase64Url(body), new DecompressionStream('deflate-raw'));
    raw = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return { ok: false, reason: 'El código está incompleto o roto' };
  }
  const problem = scenarioProblem(raw, base);
  return problem ? { ok: false, reason: problem } : { ok: true, scenario: raw as Scenario };
}

async function decodePacked(body: string, base: Rules): Promise<DecodeResult> {
  if (body.includes('…')) {
    return { ok: false, reason: 'El código llegó cortado (tiene «…» en medio): cópialo entero' };
  }
  const bytes = fromBase44(body);
  if (!bytes)
    return { ok: false, reason: 'El código está roto: tiene letras que no son de un código' };
  if (!canCompress()) return { ok: false, reason: 'Este navegador no puede abrir códigos' };
  let raw: unknown;
  try {
    raw = unpackScenario(await pipe(bytes, new DecompressionStream('deflate-raw')));
  } catch {
    raw = null;
  }
  if (raw === null) return { ok: false, reason: 'El código está incompleto o roto' };
  const problem = scenarioProblem(raw, base);
  return problem ? { ok: false, reason: problem } : { ok: true, scenario: raw as Scenario };
}
