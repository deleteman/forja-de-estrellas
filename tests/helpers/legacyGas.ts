// La rejilla de gas única de antes de la fase 8 (difusión y deriva copiadas tal cual), para
// comprobar que el gas por trozos da lo mismo bit a bit cuando todos los trozos existen.
import type { Rules } from '../../src/rules/config';
import { COMPOSITION_LENGTH, isMarker } from '../../src/rules/groups';
import type { Body } from '../../src/sim/bodies';

export interface LegacyGas {
  cols: number;
  rows: number;
  density: Float32Array;
  groups: Float32Array[];
  active: number[];
}

export function legacyGas(cols: number, rows: number): LegacyGas {
  const n = cols * rows;
  return {
    cols,
    rows,
    density: new Float32Array(n),
    groups: Array.from({ length: COMPOSITION_LENGTH }, () => new Float32Array(n)),
    active: [],
  };
}

export function legacyDiffuse(gas: LegacyGas, rate: number): void {
  if (rate <= 0) return;
  const r = Math.min(rate, 0.2);
  const { cols, rows } = gas;
  const n = cols * rows;
  const next = new Float32Array(n);
  gas.density.fill(0);
  for (const g of gas.active) {
    const src = gas.groups[g]!;
    for (let y = 0; y < rows; y++) {
      const row = y * cols;
      for (let x = 0; x < cols; x++) {
        const i = row + x;
        const v = src[i]!;
        let out = 0;
        let inflow = 0;
        if (x > 0) {
          out += r;
          inflow += src[i - 1]!;
        }
        if (x < cols - 1) {
          out += r;
          inflow += src[i + 1]!;
        }
        if (y > 0) {
          out += r;
          inflow += src[i - cols]!;
        }
        if (y < rows - 1) {
          out += r;
          inflow += src[i + cols]!;
        }
        next[i] = v * (1 - out) + inflow * r;
      }
    }
    src.set(next);
    if (isMarker(g)) continue;
    for (let i = 0; i < n; i++) gas.density[i]! += src[i]!;
  }
}

function legacyMove(gas: LegacyGas, from: number, to: number, fraction: number): void {
  const f = Math.min(1, Math.max(0, fraction));
  if (f === 0 || from === to || gas.density[from]! <= 0) return;
  let moved = 0;
  for (const g of gas.active) {
    const arr = gas.groups[g]!;
    const part = arr[from]! * f;
    if (part === 0) continue;
    arr[from] = arr[from]! - part;
    arr[to] = arr[to]! + part;
    if (!isMarker(g)) moved += part;
  }
  gas.density[from] = gas.density[from]! - moved;
  gas.density[to] = gas.density[to]! + moved;
}

export function legacyDrift(gas: LegacyGas, bodies: Body[], rules: Rules): void {
  const { drift, driftRadius, hazeDensity } = rules.gas;
  if (drift <= 0 || bodies.length === 0) return;
  const { cols, rows, density } = gas;
  const n = cols * rows;
  const fx = new Float32Array(n);
  const fy = new Float32Array(n);
  const touched: number[] = [];
  const r2max = driftRadius * driftRadius;
  for (const b of bodies) {
    const strength = drift * b.mass * rules.laws.gravity;
    const x0 = Math.max(0, Math.floor(b.x - driftRadius));
    const x1 = Math.min(cols - 1, Math.floor(b.x + driftRadius));
    const y0 = Math.max(0, Math.floor(b.y - driftRadius));
    const y1 = Math.min(rows - 1, Math.floor(b.y + driftRadius));
    for (let cy = y0; cy <= y1; cy++) {
      const dy = b.y - (cy + 0.5);
      for (let cx = x0; cx <= x1; cx++) {
        const i = cy * cols + cx;
        if (density[i]! <= hazeDensity) continue;
        const dx = b.x - (cx + 0.5);
        const d2 = dx * dx + dy * dy;
        if (d2 < 1 || d2 > r2max) continue;
        const k = strength / (d2 * Math.sqrt(d2));
        if (fx[i] === 0 && fy[i] === 0) touched.push(i);
        fx[i]! += dx * k;
        fy[i]! += dy * k;
      }
    }
  }
  for (const i of touched) {
    const ax = fx[i]!;
    const ay = fy[i]!;
    const mag = Math.sqrt(ax * ax + ay * ay);
    if (mag < 1e-6) continue;
    const cx = i % cols;
    const cy = (i - cx) / cols;
    const sx = Math.abs(ax) >= Math.abs(ay) * 0.5 ? Math.sign(ax) : 0;
    const sy = Math.abs(ay) >= Math.abs(ax) * 0.5 ? Math.sign(ay) : 0;
    const tx = cx + sx;
    const ty = cy + sy;
    if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) continue;
    legacyMove(gas, i, ty * cols + tx, Math.min(0.5, mag));
  }
}
