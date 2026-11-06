// Estrellas múltiples en el mapa: una línea tenue entre la pareja central, la órbita punteada de
// cada estrella de fuera y, mientras se pasan gas, un puente de gas de la donante a la otra.
import type { Rules } from '../rules/config';
import { mapRadiusCells } from '../rules/multiples';
import { findBody, type World } from '../sim/state';
import { coreOf } from '../sim/starSystems';
import type { Camera } from './camera';
import type { Painter } from './painter';
import { paintRing } from './starLayer';

const LINK = '#3c4a8a';
const GAS = ['#ff9a6a', '#ffd0a0'];

/** Puntos de una línea punteada entre dos puntos de pantalla. */
function dottedLine(p: Painter, ax: number, ay: number, bx: number, by: number, color: string) {
  const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 3));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    p.rect(Math.round(ax + (bx - ax) * t), Math.round(ay + (by - ay) * t), 1, 1, color);
  }
}

export function drawSystems(
  p: Painter,
  camera: Camera,
  world: World,
  rules: Rules,
  timeSec: number,
): void {
  for (const sys of world.systems) {
    const [cx, cy] = camera.toScreen(sys.x, sys.y);
    for (const m of sys.members) {
      if (m.level === 0) continue;
      paintRing(p, cx, cy, mapRadiusCells(m.sepAU, m.level, rules) * camera.cellPx, LINK, 30);
    }
    const core = coreOf(sys);
    const a = core[0] ? findBody(world, core[0].id) : undefined;
    const b = core[1] ? findBody(world, core[1].id) : undefined;
    if (!a || !b) continue;
    const [ax, ay] = camera.toScreen(a.x, a.y);
    const [bx, by] = camera.toScreen(b.x, b.y);
    dottedLine(p, ax, ay, bx, by, LINK);
    if (!sys.transferring || sys.donorId === undefined) continue;
    // El gas va de la donante a la que lo recibe, con un poco de curva.
    const [fx, fy, tx, ty] = sys.donorId === a.id ? [ax, ay, bx, by] : [bx, by, ax, ay];
    const nx = -(ty - fy);
    const ny = tx - fx;
    const len = Math.hypot(nx, ny) || 1;
    for (let i = 0; i < 10; i++) {
      const t = (timeSec * 0.7 + i / 10) % 1;
      const bend = Math.sin(t * Math.PI) * 3;
      p.rect(
        Math.round(fx + (tx - fx) * t + (nx / len) * bend),
        Math.round(fy + (ty - fy) * t + (ny / len) * bend),
        1,
        1,
        GAS[i % 2]!,
      );
    }
  }
}
