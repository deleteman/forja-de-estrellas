// Gravedad de Newton simplificada entre todas las parejas de cuerpos, y arrastre del gas.
import type { Rules } from '../rules/config';
import { gravityFactor } from '../rules/physics';
import type { Body } from './bodies';
import { moveFraction, type GasGrid } from './gas';

/** Aplica la atracción entre todas las parejas al alcance (con suavizado para evitar infinitos). */
export function applyGravity(bodies: Body[], rules: Rules): void {
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]!;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]!;
      // Dentro de un sistema múltiple giran sobre raíles: no se atraen entre ellas.
      if (a.systemId !== undefined && a.systemId === b.systemId) continue;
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
export function moveBodies(bodies: Body[], rules: Rules, cols: number, rows: number): void {
  const p = rules.physics;
  for (const b of bodies) {
    b.vx *= 1 - p.friction;
    b.vy *= 1 - p.friction;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > p.maxSpeed) {
      b.vx *= p.maxSpeed / speed;
      b.vy *= p.maxSpeed / speed;
    }
    b.x += b.vx;
    b.y += b.vy;
    if (b.x < 0) {
      b.x = 0;
      b.vx = Math.abs(b.vx) * p.edgeBounce;
    } else if (b.x > cols) {
      b.x = cols;
      b.vx = -Math.abs(b.vx) * p.edgeBounce;
    }
    if (b.y < 0) {
      b.y = 0;
      b.vy = Math.abs(b.vy) * p.edgeBounce;
    } else if (b.y > rows) {
      b.y = rows;
      b.vy = -Math.abs(b.vy) * p.edgeBounce;
    }
  }
}

const field = { fx: new Float32Array(0), fy: new Float32Array(0), touched: [] as number[] };

/**
 * El gas cercano cae despacio hacia los cuerpos. Se suma la atracción de todos los cuerpos en
 * cada celda y la celda pasa una fracción de su gas a la vecina en esa dirección (conserva masa).
 */
export function driftGas(gas: GasGrid, bodies: Body[], rules: Rules): void {
  const { drift, driftRadius, hazeDensity } = rules.gas;
  if (drift <= 0 || bodies.length === 0) return;
  const { cols, rows, density } = gas;
  const n = cols * rows;
  if (field.fx.length !== n) {
    field.fx = new Float32Array(n);
    field.fy = new Float32Array(n);
  }
  const { fx, fy, touched } = field;
  touched.length = 0;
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
        // El velo casi invisible no cae: si no, se juntaría junto a las estrellas y lo tragarían.
        if (density[i]! <= hazeDensity) continue;
        const dx = b.x - (cx + 0.5);
        const d2 = dx * dx + dy * dy;
        if (d2 < 1 || d2 > r2max) continue;
        // Dirección unitaria por intensidad strength / d².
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
    fx[i] = 0;
    fy[i] = 0;
    const mag = Math.sqrt(ax * ax + ay * ay);
    if (mag < 1e-6) continue;
    const cx = i % cols;
    const cy = (i - cx) / cols;
    const sx = Math.abs(ax) >= Math.abs(ay) * 0.5 ? Math.sign(ax) : 0;
    const sy = Math.abs(ay) >= Math.abs(ax) * 0.5 ? Math.sign(ay) : 0;
    const tx = cx + sx;
    const ty = cy + sy;
    if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) continue;
    moveFraction(gas, i, ty * cols + tx, Math.min(0.5, mag));
  }
}
