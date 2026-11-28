// El dios se deshace de un cinturón de asteroides (anexo 1 § 5): con Al agujero lo tira al agujero
// negro más cercano y con Atraer lo junta en un planeta de su sistema, que se queda con sus
// elementos y su roca. Las dos cosas quitan los impactos de cinturón (sim/natural/beltImpact.ts):
// sin cinturón no hay nada que caiga. Eventos `belt_swallowed` y `belt_gathered` (logro Reciclaje).
import type { Rules } from '../rules/config';
import { normalizeBars } from '../rules/planets';
import { reclassify, rememberPlanet, type Belt, type Planet } from './planets';
import { emit, findBody, type World } from './state';

function removeBelt(world: World, belt: Belt): void {
  world.belts = world.belts.filter((b) => b !== belt);
}

/** Al agujero: el cinturón cae en el agujero negro más cercano a su estrella. */
export function throwBeltIntoBlackHole(world: World, belt: Belt): boolean {
  const host = findBody(world, belt.hostId);
  const hx = host?.x ?? 0;
  const hy = host?.y ?? 0;
  let hole: { x: number; y: number; id: number } | null = null;
  let best = Infinity;
  for (const b of world.bodies) {
    if (b.phase !== 'black_hole') continue;
    const d = Math.hypot(b.x - hx, b.y - hy);
    if (d < best) {
      best = d;
      hole = b;
    }
  }
  if (!hole) return false;
  removeBelt(world, belt);
  emit(world, {
    type: 'belt_swallowed',
    id: belt.id,
    hostId: belt.hostId,
    holeId: hole.id,
    holeX: hole.x,
    holeY: hole.y,
    distance: belt.distance,
    metal: belt.bars.iron > belt.bars.rock,
    x: hx,
    y: hy,
  });
  return true;
}

/**
 * Atraer: el cinturón se junta en el planeta `p` de su mismo sistema. El planeta se queda con los
 * elementos del cinturón y con su hierro y su roca (`planets.asteroidAmount` por lo que le
 * queda), como si le cayeran todos sus asteroides a la vez.
 */
export function gatherBelt(world: World, rules: Rules, belt: Belt, p: Planet): boolean {
  if (p.hostId !== belt.hostId) return false;
  const host = findBody(world, belt.hostId);
  const gained = belt.elements.filter((z) => !p.elements.includes(z));
  if (gained.length > 0) p.elements = [...p.elements, ...gained].sort((a, b) => a - b);
  const share = rules.planets.asteroidAmount * Math.max(0, belt.left ?? 1);
  const rocky = belt.bars.iron + belt.bars.rock;
  if (rocky > 0) {
    p.bars = normalizeBars({
      ...p.bars,
      iron: p.bars.iron + (share * belt.bars.iron) / rocky,
      rock: p.bars.rock + (share * belt.bars.rock) / rocky,
    });
  }
  removeBelt(world, belt);
  rememberPlanet(p, { year: world.year, kind: 'belt_gathered', value: gained.length });
  emit(world, {
    type: 'belt_gathered',
    id: p.id,
    beltId: belt.id,
    hostId: belt.hostId,
    elements: gained,
    distance: belt.distance,
    metal: belt.bars.iron > belt.bars.rock,
    x: host?.x,
    y: host?.y,
  });
  if (host) reclassify(world, rules, p, host, 'asteroid');
  return true;
}
