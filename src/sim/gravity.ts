// Gravedad de Newton simplificada entre las parejas de cuerpos al alcance (rejilla espacial), y
// arrastre del gas.
import type { Rules } from '../rules/config';
import { gravityFactor, gravityLimit, gravityMass } from '../rules/physics';
import type { Body } from './bodies';
import { chunkAt, ensureChunk, type Chunk } from './chunks';
import { moveBetween, type GasGrid } from './gas';
import { hardBorder, softBorder } from './border';
import { nearPairs } from './spatialGrid';

/**
 * Aplica la atracción entre todas las parejas al alcance (con suavizado para evitar infinitos).
 * Las parejas salen de la rejilla espacial en el mismo orden que el doble bucle de siempre.
 */
export function applyGravity(bodies: Body[], rules: Rules): void {
  // El supermasivo atrae aparte (sim/galaxy.ts): aquí no hace pareja con nadie.
  const reach = bodies.map((b) => (b.supermassive ? 0 : gravityLimit(b.mass, rules)));
  const partners = nearPairs(bodies, reach);
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]!;
    for (const j of partners[i]!) {
      const b = bodies[j]!;
      // Dentro de un sistema múltiple giran sobre raíles: no se atraen entre ellas.
      if (a.systemId !== undefined && a.systemId === b.systemId) continue;
      if (a.supermassive || b.supermassive) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      // El alcance lo pone el más pesado: un agujero negro atrae desde más lejos.
      const inv = gravityFactor(dx, dy, rules, Math.max(a.mass, b.mass));
      if (inv === 0) continue;
      // a = G·m / r², en la dirección del otro cuerpo.
      a.vx += dx * inv * b.mass;
      a.vy += dy * inv * b.mass;
      b.vx -= dx * inv * a.mass;
      b.vy -= dy * inv * a.mass;
    }
  }
}

/** Mueve los cuerpos, con rozamiento, velocidad máxima y rebote suave en los bordes. */
export function moveBodies(
  bodies: Body[],
  rules: Rules,
  gas: GasGrid,
  /** Ligados a un supermasivo (sim/galaxy.ts): sin rozamiento, así su órbita no decae. */
  frictionless?: ReadonlySet<Body>,
): void {
  const p = rules.physics;
  for (const b of bodies) {
    if (!frictionless?.has(b)) {
      b.vx *= 1 - p.friction;
      b.vy *= 1 - p.friction;
    }
    softBorder(b, gas, rules);
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > p.maxSpeed) {
      b.vx *= p.maxSpeed / speed;
      b.vy *= p.maxSpeed / speed;
    }
    b.x += b.vx;
    b.y += b.vy;
    hardBorder(b, gas, rules);
  }
}

const touchedChunks: Chunk[] = [];
const touchedCells: number[] = [];

/** El campo de la deriva del trozo (búferes de trabajo, a cero entre pasos). */
function fieldOf(c: Chunk): { fx: Float32Array; fy: Float32Array } {
  if (!c.fx || c.fx.length !== c.density.length) {
    c.fx = new Float32Array(c.density.length);
    c.fy = new Float32Array(c.density.length);
  }
  return c as { fx: Float32Array; fy: Float32Array };
}

/**
 * El gas cercano cae despacio hacia los cuerpos. Se suma la atracción de todos los cuerpos en
 * cada celda y la celda pasa una fracción de su gas a la vecina en esa dirección (conserva masa).
 */
export function driftGas(gas: GasGrid, bodies: Body[], rules: Rules): void {
  const { drift, driftRadius, hazeDensity } = rules.gas;
  if (drift <= 0 || bodies.length === 0) return;
  const { size } = gas;
  touchedChunks.length = 0;
  touchedCells.length = 0;
  const r2max = driftRadius * driftRadius;

  for (const b of bodies) {
    const strength = drift * gravityMass(b, rules) * rules.laws.gravity;
    // Las celdas válidas del gas (en el infinito, no solo la zona del principio).
    const x0 = Math.max(gas.minX, Math.floor(b.x - driftRadius));
    const x1 = Math.min(gas.maxX - 1, Math.floor(b.x + driftRadius));
    const y0 = Math.max(gas.minY, Math.floor(b.y - driftRadius));
    const y1 = Math.min(gas.maxY - 1, Math.floor(b.y + driftRadius));
    for (let cy = y0; cy <= y1; cy++) {
      const dy = b.y - (cy + 0.5);
      const iy = Math.floor(cy / size);
      // El trozo se busca una vez por tramo de fila.
      let ix = Number.NaN;
      let c: Chunk | undefined;
      let fx: Float32Array | undefined;
      let fy: Float32Array | undefined;
      for (let cx = x0; cx <= x1; cx++) {
        const cix = Math.floor(cx / size);
        if (cix !== ix) {
          ix = cix;
          c = chunkAt(gas, ix, iy);
          if (c) ({ fx, fy } = fieldOf(c));
        }
        if (!c) continue;
        const j = (cy - c.y0) * size + (cx - c.x0);
        // El velo casi invisible no cae: si no, se juntaría junto a las estrellas y lo tragarían.
        if (c.density[j]! <= hazeDensity) continue;
        const dx = b.x - (cx + 0.5);
        const d2 = dx * dx + dy * dy;
        if (d2 < 1 || d2 > r2max) continue;
        // Dirección unitaria por intensidad strength / d².
        const k = strength / (d2 * Math.sqrt(d2));
        if (fx![j] === 0 && fy![j] === 0) {
          touchedChunks.push(c);
          touchedCells.push(j);
        }
        fx![j]! += dx * k;
        fy![j]! += dy * k;
      }
    }
  }

  for (let t = 0; t < touchedChunks.length; t++) {
    const c = touchedChunks[t]!;
    const j = touchedCells[t]!;
    const f = fieldOf(c);
    const ax = f.fx[j]!;
    const ay = f.fy[j]!;
    f.fx[j] = 0;
    f.fy[j] = 0;
    const mag = Math.sqrt(ax * ax + ay * ay);
    if (mag < 1e-6) continue;
    const lx = j % size;
    const cx = c.x0 + lx;
    const cy = c.y0 + (j - lx) / size;
    const sx = Math.abs(ax) >= Math.abs(ay) * 0.5 ? Math.sign(ax) : 0;
    const sy = Math.abs(ay) >= Math.abs(ax) * 0.5 ? Math.sign(ay) : 0;
    const tx = cx + sx;
    const ty = cy + sy;
    if (tx < gas.minX || ty < gas.minY || tx >= gas.maxX || ty >= gas.maxY) continue;
    const to = ensureChunk(gas, Math.floor(tx / size), Math.floor(ty / size));
    moveBetween(gas, c, j, to, (ty - to.y0) * size + (tx - to.x0), Math.min(0.5, mag));
  }
}
