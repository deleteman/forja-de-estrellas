// Lo que se ve de los planetas en la vista de región: puntitos girando alrededor de su estrella,
// y el símbolo del elemento efímero que parpadea en una gigante roja.
import type { Rules } from '../rules/config';
import { elementByZ } from '../rules/elements';
import { currentRadius } from '../sim/bodies';
import { ephemeralActive, ephemeralElement } from '../sim/lateElements';
import { planetsOf } from '../sim/planets';
import { findBody, type World } from '../sim/state';
import type { Camera } from './camera';
import { drawText } from './font';
import { planetLook } from './planetLook';

/** Puntitos de los planetas alrededor de cada estrella (escala exagerada, no en UA). */
export function drawRegionPlanets(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  world: World,
  rules: Rules,
  orbitClock: number,
): void {
  const hosts = new Set(world.planets.map((p) => p.hostId));
  for (const id of hosts) {
    const host = findBody(world, id);
    if (!host) continue;
    const [sx, sy] = camera.toScreen(host.x, host.y);
    const base = currentRadius(host, rules) * camera.cellPx + 3;
    planetsOf(world, id).forEach((p, i) => {
      const r = base + i * 2;
      const a =
        p.angle + orbitClock * rules.planets.orbitSpeed * Math.PI * 2 * Math.pow(i + 1, -1.5);
      ctx.fillStyle = planetLook(p.type).color;
      ctx.fillRect(Math.round(sx + Math.cos(a) * r), Math.round(sy + Math.sin(a) * r), 1, 1);
    });
  }
}

/** Planetas errantes: un puntito de su color con una estela que señala hacia dónde van. */
export function drawRogues(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  world: World,
  rules: Rules,
): void {
  for (const r of world.rogues) {
    const [sx, sy] = camera.toScreen(r.x, r.y);
    const tail = Math.max(3, rules.planets.rogues.speed * 200);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#8a90b0';
    for (let i = 1; i <= tail; i++) {
      ctx.fillRect(Math.round(sx - r.dx * i), Math.round(sy - r.dy * i), 1, 1);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = planetLook(r.planet.type).color;
    ctx.fillRect(Math.round(sx), Math.round(sy), 1, 1);
  }
}

/** Símbolo del tecnecio o el prometio parpadeando junto a la gigante roja: hay que tocarla. */
export function drawEphemerals(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  world: World,
  rules: Rules,
  timeSec: number,
): void {
  if (Math.floor(timeSec * 6) % 2) return;
  for (const b of world.bodies) {
    if (!ephemeralActive(b, rules)) continue;
    const [sx, sy] = camera.toScreen(b.x, b.y);
    const r = currentRadius(b, rules) * camera.cellPx;
    const symbol = elementByZ(ephemeralElement(world, b, rules))?.symbol ?? '?';
    drawText(ctx, symbol, sx, sy - r - 8, '#7affd0', 1, 'center');
  }
}
