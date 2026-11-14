// El gas en la partida guardada (desde la versión 15, fase 8): solo los trozos que existen, cada
// uno con sus capas no vacías en base64 (Float32 exactos, así se carga igual bit a bit). Antes de
// la 15 iba como una rejilla plana de cols × rows por capa; `flatToChunks` la convierte.
import { rules as baseRules } from '../rules/config';
import {
  cellKey,
  createGas,
  ensureChunk,
  markActive,
  rebuildDensity,
  setFlatLayer,
  type GasGrid,
} from '../sim/chunks';
import { COMPOSITION_LENGTH } from '../rules/groups';

/** Un trozo guardado: sus coordenadas de trozo y sus capas con algo (grupo → base64). */
export interface SavedChunk {
  ix: number;
  iy: number;
  layers: Record<string, string>;
}

export interface SavedGas {
  size: number;
  chunks: SavedChunk[];
}

export function floatsToBase64(arr: Float32Array): string {
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export function base64ToFloats(text: string, length: number): Float32Array {
  const bin = atob(text);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const out = new Float32Array(length);
  out.set(new Float32Array(bytes.buffer, 0, Math.min(length, bytes.length >> 2)));
  return out;
}

function hasAny(arr: Float32Array): boolean {
  for (let j = 0; j < arr.length; j++) if (arr[j] !== 0) return true;
  return false;
}

/** El gas para guardar: los trozos con algo (los vacíos no se guardan). */
export function encodeGas(gas: GasGrid): SavedGas {
  const chunks: SavedChunk[] = [];
  for (const c of gas.chunks.values()) {
    const layers: Record<string, string> = {};
    for (const g of gas.active) {
      const arr = c.groups[g]!;
      if (hasAny(arr)) layers[g] = floatsToBase64(arr);
    }
    if (Object.keys(layers).length > 0) chunks.push({ ix: c.ix, iy: c.iy, layers });
  }
  return { size: gas.size, chunks };
}

/**
 * Pone el gas guardado en `gas` (vacío, del mismo tamaño de trozo) y rehace la densidad. Los
 * trozos fuera del mapa o de otro tamaño se ignoran; devuelve false si el tamaño no cuadra.
 */
export function decodeGas(gas: GasGrid, saved: SavedGas): boolean {
  if (saved.size !== gas.size) return false;
  const n = gas.size * gas.size;
  for (const sc of saved.chunks) {
    if (!Number.isInteger(sc.ix) || !Number.isInteger(sc.iy)) continue;
    const x0 = sc.ix * gas.size;
    const y0 = sc.iy * gas.size;
    if (x0 + gas.size <= gas.minX || y0 + gas.size <= gas.minY) continue;
    if (x0 >= gas.maxX || y0 >= gas.maxY) continue;
    const c = ensureChunk(gas, sc.ix, sc.iy);
    for (const [key, text] of Object.entries(sc.layers)) {
      const g = Number(key);
      if (!Number.isInteger(g) || g < 0 || g >= COMPOSITION_LENGTH) continue;
      markActive(gas, g);
      c.groups[g]!.set(base64ToFloats(text, n));
    }
  }
  rebuildDensity(gas);
  return true;
}

/** Migración: las capas planas de cols × rows (versión ≤ 14) en trozos. */
export function flatToChunks(cols: number, rows: number, layers: Record<string, string>): SavedGas {
  const gas = createGas(cols, rows, baseRules.chunks);
  for (const [key, text] of Object.entries(layers)) {
    const g = Number(key);
    if (!Number.isInteger(g) || g < 0 || g >= COMPOSITION_LENGTH) continue;
    setFlatLayer(gas, g, base64ToFloats(text, cols * rows));
  }
  return encodeGas(gas);
}

/** Migración: semillas con índice y × cols + x (versión ≤ 14) a la clave global de celda. */
export function seedsFromIndex(seeds: Record<string, number[]>, cols: number): Record<number, number[]> {
  const out: Record<number, number[]> = {};
  for (const [key, zs] of Object.entries(seeds)) {
    const i = Number(key);
    out[cellKey(i % cols, Math.floor(i / cols))] = zs;
  }
  return out;
}
