// Formato FE2 (más corto, pensado para el QR). Puro y síncrono: el escenario se empaqueta en bytes
// (el gas en un byte por bloque, en escala logarítmica; lo demás en JSON) y los bytes, ya
// comprimidos, se escriben en base44: solo cifras, mayúsculas y «$%*+-./:», que el QR guarda en
// su modo alfanumérico (5,5 bits por carácter). Sin el espacio, así se pueden limpiar los espacios
// de un texto pegado.
import { GAS_BLOCK, SCALE, blockGrid, type Scenario } from './scenario';

export const BASE44 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$%*+-./:';
const B = BASE44.length;

/** Base44: cada 2 bytes, 3 caracteres (44³ > 65.536); un byte suelto al final, 2. */
export function toBase44(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 2) {
    if (i + 1 < bytes.length) {
      const n = bytes[i]! * 256 + bytes[i + 1]!;
      out += BASE44[n % B]! + BASE44[Math.floor(n / B) % B]! + BASE44[Math.floor(n / (B * B))]!;
    } else {
      const n = bytes[i]!;
      out += BASE44[n % B]! + BASE44[Math.floor(n / B)]!;
    }
  }
  return out;
}

/** Al revés; null si hay un carácter que no es de base44 o un trozo que no cabe en sus bytes. */
export function fromBase44(text: string): Uint8Array<ArrayBuffer> | null {
  const digits: number[] = [];
  for (const ch of text) {
    const d = BASE44.indexOf(ch);
    if (d < 0) return null;
    digits.push(d);
  }
  if (digits.length % 3 === 1) return null;
  const out: number[] = [];
  for (let i = 0; i < digits.length; i += 3) {
    if (i + 2 < digits.length) {
      const n = digits[i]! + digits[i + 1]! * B + digits[i + 2]! * B * B;
      if (n > 0xffff) return null;
      out.push(n >> 8, n & 0xff);
    } else {
      const n = digits[i]! + digits[i + 1]! * B;
      if (n > 0xff) return null;
      out.push(n);
    }
  }
  return new Uint8Array(out);
}

/**
 * Densidad más pequeña que se distingue de cero (la que ya guardan los escenarios: 1 / SCALE) y la
 * más grande (escala logarítmica del gas: cada paso, un ~4,5 % más).
 */
export const GAS_MIN = 1 / SCALE;
export const GAS_MAX = 8;
const SPAN = Math.log(GAS_MAX / GAS_MIN);

/** Densidad → byte (0 = nada; 1..255). */
export function gasToByte(v: number): number {
  if (!(v > 0)) return 0;
  const q = 1 + Math.round((254 * Math.log(Math.max(v, GAS_MIN) / GAS_MIN)) / SPAN);
  return Math.min(255, Math.max(1, q));
}

export function byteToGas(q: number): number {
  return q === 0 ? 0 : GAS_MIN * Math.exp(((q - 1) * SPAN) / 254);
}

interface PackedHead {
  /** El escenario sin el gas. */
  s: Omit<Scenario, 'gas'>;
  /** Capas de gas que van detrás, en orden. */
  l: string[];
  /** Bloques del escenario que se juntan por lado en cada byte (1, 2, 4...). */
  m: number;
}

/** Bloques gruesos (de m × m bloques del escenario) por fila y columna. */
function coarseGrid(s: Pick<Scenario, 'cols' | 'rows'>, m: number) {
  const { bx, by } = blockGrid(s.cols, s.rows);
  return { bx, by, cx: Math.ceil(bx / m), cy: Math.ceil(by / m) };
}

/** Empaqueta: [2 bytes: largo del JSON][JSON][un byte por bloque grueso y capa]. */
export function packScenario(s: Scenario, m = 1): Uint8Array<ArrayBuffer> {
  const { gas, ...rest } = s;
  const layers = Object.keys(gas);
  const head: PackedHead = { s: rest, l: layers, m };
  const json = new TextEncoder().encode(JSON.stringify(head));
  const { bx, by, cx, cy } = coarseGrid(s, m);
  const out = new Uint8Array(2 + json.length + layers.length * cx * cy);
  out[0] = json.length >> 8;
  out[1] = json.length & 0xff;
  out.set(json, 2);
  let at = 2 + json.length;
  for (const key of layers) {
    const values = gas[key]!;
    for (let j = 0; j < cy; j++) {
      for (let i = 0; i < cx; i++) {
        let sum = 0;
        let n = 0;
        for (let y = j * m; y < Math.min(by, (j + 1) * m); y++) {
          for (let x = i * m; x < Math.min(bx, (i + 1) * m); x++) {
            sum += values[y * bx + x] ?? 0;
            n++;
          }
        }
        out[at++] = gasToByte(sum / Math.max(1, n) / SCALE);
      }
    }
  }
  return out;
}

/** Desempaqueta; null si los bytes no son un escenario empaquetado (lo demás lo mira quien llama). */
export function unpackScenario(bytes: Uint8Array): unknown {
  if (bytes.length < 2) return null;
  const len = (bytes[0]! << 8) | bytes[1]!;
  if (2 + len > bytes.length) return null;
  let head: PackedHead;
  try {
    head = JSON.parse(new TextDecoder().decode(bytes.subarray(2, 2 + len))) as PackedHead;
  } catch {
    return null;
  }
  const s = head?.s as Partial<Scenario> | undefined;
  const m = head?.m;
  if (!s || !Array.isArray(head.l) || !Number.isInteger(m) || m! < 1) return null;
  if (typeof s.cols !== 'number' || typeof s.rows !== 'number') return null;
  const { bx, by, cx, cy } = coarseGrid({ cols: s.cols, rows: s.rows }, m!);
  if (bytes.length !== 2 + len + head.l.length * cx * cy) return null;
  const gas: Record<string, number[]> = {};
  let at = 2 + len;
  for (const key of head.l) {
    const coarse = bytes.subarray(at, at + cx * cy);
    at += cx * cy;
    const values = new Array<number>(bx * by);
    for (let y = 0; y < by; y++) {
      for (let x = 0; x < bx; x++) {
        const q = coarse[Math.floor(y / m!) * cx + Math.floor(x / m!)]!;
        values[y * bx + x] = Math.round(byteToGas(q) * SCALE);
      }
    }
    gas[key] = values;
  }
  return { ...s, gas };
}

/** Bloques por lado que se prueban, de más fino a más grueso, hasta que el código cabe. */
export const GAS_GROUPING = [1, 2, 4, 8] as const;

/** Lado de bloque de gas en celdas para una agrupación (para decir cómo de fino va). */
export function cellsPerGasByte(m: number): number {
  return GAS_BLOCK * m;
}
