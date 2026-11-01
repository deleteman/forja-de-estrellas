// La vida vista desde la vista de sistema, donde un planeta mide pocos píxeles: un puntito verde
// si tiene vida, luces del color de su civilización en la cara de noche (la que no mira a la
// estrella) y, desde que coloniza, una nave que le da vueltas. Solo dibuja.
import { hasAbility } from '../rules/civs';
import type { Rules } from '../rules/config';
import { findCiv } from '../sim/civ';
import type { Planet } from '../sim/planets';
import type { World } from '../sim/state';
import { civColor } from './civLayer';

export function drawLifeMarks(
  ctx: CanvasRenderingContext2D,
  world: World,
  rules: Rules,
  p: Planet,
  sx: number,
  sy: number,
  r: number,
  starX: number,
  starY: number,
  clock: number,
): void {
  if (!p.life) return;
  // La cara de noche: el lado opuesto a la estrella.
  const d = Math.hypot(sx - starX, sy - starY) || 1;
  const nx = (sx - starX) / d;
  const ny = (sy - starY) / d;
  const civ = findCiv(world, p.life.civId);
  if (!civ) {
    ctx.fillStyle = '#5aff7a';
    ctx.fillRect(Math.round(sx - nx * r), Math.round(sy - ny * r), 1, 1);
    return;
  }
  const color = civColor(civ);
  if (Math.sin(clock * 3 + p.id) > -0.6) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(sx + nx * r), Math.round(sy + ny * r), 1, 1);
  }
  if (hasAbility(civ.stage, 'colonize', rules)) {
    const a = clock * 1.5 + p.id;
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(sx + Math.cos(a) * (r + 4)),
      Math.round(sy + Math.sin(a) * (r + 4)),
      1,
      1,
    );
  }
}
