// Códigos FE1- (sección 12 del GDD): escenario → JSON → deflate → base64url, con el prefijo de la
// versión del formato. La lectura nunca lanza: un código roto devuelve el motivo.
import type { Rules } from '../rules/config';
import { scenarioProblem, type Scenario } from './scenario';

export const CODE_PREFIX = 'FE1-';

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

/** El código de un escenario. */
export async function encodeScenario(s: Scenario): Promise<string> {
  if (!canCompress()) throw new Error('Este navegador no puede crear códigos');
  const json = new TextEncoder().encode(JSON.stringify(s));
  return CODE_PREFIX + toBase64Url(await pipe(json, new CompressionStream('deflate-raw')));
}

/**
 * Lee un código (con espacios o saltos de línea alrededor, como llega de WhatsApp). Nunca lanza:
 * si algo falla, dice por qué.
 */
export async function decodeScenario(code: string, base: Rules): Promise<DecodeResult> {
  const text = code.replace(/\s+/g, '');
  if (!text.startsWith('FE') || !text.includes('-')) {
    return { ok: false, reason: 'Eso no parece un código de Forja de Estrellas' };
  }
  if (!text.startsWith(CODE_PREFIX)) {
    return { ok: false, reason: 'El código es de una versión más nueva del juego' };
  }
  if (!canCompress()) return { ok: false, reason: 'Este navegador no puede abrir códigos' };
  let raw: unknown;
  try {
    const bytes = await pipe(
      fromBase64Url(text.slice(CODE_PREFIX.length)),
      new DecompressionStream('deflate-raw'),
    );
    raw = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return { ok: false, reason: 'El código está incompleto o roto' };
  }
  const problem = scenarioProblem(raw, base);
  return problem ? { ok: false, reason: problem } : { ok: true, scenario: raw as Scenario };
}
