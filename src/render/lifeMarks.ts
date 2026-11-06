// La vida vista desde la vista de sistema, donde un planeta mide pocos píxeles: un puntito verde
// si tiene vida, luces del color de su civilización en la cara de noche (la que no mira a la
// estrella) y, desde que coloniza, una nave que le da vueltas. La leyenda de la vista de sistema
// las explica (lifeLegend). Solo dibuja.
import { hasAbility } from '../rules/civs';
import type { Rules } from '../rules/config';
import { findCiv } from '../sim/civ';
import type { Planet } from '../sim/planets';
import type { World } from '../sim/state';
import { civColor } from './civLayer';
import type { PixelCtx } from './painter';

/** Color del puntito de vida sin civilización. */
const LIFE_DOT = '#5aff7a';

/** Una entrada de la leyenda de la vista de sistema para las marcas de vida. */
export interface LifeLegendEntry {
  kind: 'life' | 'civ' | 'ship';
  label: string;
  color: string;
}

/** Las marcas de vida que se ven en estos planetas, para explicarlas en la leyenda. */
export function lifeLegend(
  world: World,
  rules: Rules,
  planets: readonly Planet[],
): LifeLegendEntry[] {
  const out: LifeLegendEntry[] = [];
  let civColorSeen: string | null = null;
  let shipColor: string | null = null;
  let bare = false;
  for (const p of planets) {
    if (!p.life) continue;
    const civ = findCiv(world, p.life.civId);
    if (!civ) {
      bare = true;
      continue;
    }
    civColorSeen ??= civColor(civ);
    if (hasAbility(civ.stage, 'colonize', rules)) shipColor ??= civColor(civ);
  }
  if (bare) out.push({ kind: 'life', label: 'vida', color: LIFE_DOT });
  if (civColorSeen) out.push({ kind: 'civ', label: 'luces: civilización', color: civColorSeen });
  if (shipColor) out.push({ kind: 'ship', label: 'nave: coloniza', color: shipColor });
  return out;
}

export function drawLifeMarks(
  ctx: PixelCtx,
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
    ctx.fillStyle = LIFE_DOT;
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
