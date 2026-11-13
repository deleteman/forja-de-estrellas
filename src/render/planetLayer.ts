// Lo que se ve de los planetas en la vista de región: puntitos girando alrededor de su estrella,
// y el símbolo del elemento efímero que parpadea en una gigante roja.
import { orbitSpeedFactor } from '../rules/orbit';
import type { Rules } from '../rules/config';
import { elementByZ } from '../rules/elements';
import { currentRadius } from '../sim/bodies';
import { ephemeralActive, ephemeralElement } from '../sim/lateElements';
import { planetsOf } from '../sim/planets';
import { findBody, type World } from '../sim/state';
import type { Camera } from './camera';
import type { Painter } from './painter';
import { planetLook } from './planetLook';

/** Puntitos de los planetas alrededor de cada estrella (escala exagerada, no en UA). */
export function drawRegionPlanets(
  p: Painter,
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
    // Alrededor de una estrella pequeña se gira más despacio (rules/orbit.ts).
    const speed = rules.planets.orbitSpeed * orbitSpeedFactor(host.mass, rules);
    planetsOf(world, id).forEach((planet, i) => {
      const r = base + i * 2;
      const a = planet.angle + orbitClock * speed * Math.PI * 2 * Math.pow(i + 1, -1.5);
      const color = planetLook(planet.type).color;
      p.rect(Math.round(sx + Math.cos(a) * r), Math.round(sy + Math.sin(a) * r), 1, 1, color);
    });
  }
}

/** Planetas errantes: un puntito de su color con una estela que señala hacia dónde van. */
export function drawRogues(p: Painter, camera: Camera, world: World, rules: Rules): void {
  for (const r of world.rogues) {
    const [sx, sy] = camera.toScreen(r.x, r.y);
    const tail = Math.max(3, rules.planets.rogues.speed * 200);
    for (let i = 1; i <= tail; i++) {
      p.rect(Math.round(sx - r.dx * i), Math.round(sy - r.dy * i), 1, 1, '#8a90b0', 0.35);
    }
    p.rect(Math.round(sx), Math.round(sy), 1, 1, planetLook(r.planet.type).color);
  }
}

/** Símbolo del tecnecio o el prometio parpadeando junto a la gigante roja: hay que tocarla. */
export function drawEphemerals(
  p: Painter,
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
    p.text(symbol, sx, sy - r - 8, '#7affd0', 'center');
  }
}
