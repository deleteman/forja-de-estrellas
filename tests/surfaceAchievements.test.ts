// Logros de superficie (fase 5): Pangea y Archipiélago (masas de tierra al pintar, rules/
// landmasses.ts), Primera ciudad (una tribu puesta a mano), Arquitecto de continentes (tierra
// subida en un planeta sin ella que acaba con civilización) y Como los dinosaurios (un meteorito
// acaba con la vida compleja).
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { matchesEvent, type EventCondition } from '../src/achievements/conditions';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { landmasses } from '../src/rules/landmasses';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import type { SimEvent } from '../src/sim/events';
import { startLife } from '../src/sim/life';
import { formPlanets, type Planet } from '../src/sim/planets';
import { planetSurface } from '../src/sim/surface';
import { paintSurface, withWater } from '../src/sim/surfaceEdit';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const defs = achievementsJson as Array<{ id: string; when: EventCondition }>;
const when = (id: string) => defs.find((d) => d.id === id)!.when;

function setup(): { world: World; star: Body; p: Planet } {
  const world = createWorld(rules, 9);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.heat = 0;
  p.bars = withWater({ iron: 0.1, rock: 0.4, water: 0, gases: 0.2, carbon: 0.02 }, 0.12);
  drainEvents(world);
  return { world, star, p };
}

const edited = (world: World) =>
  drainEvents(world)
    .filter((e) => e.type === 'surface_edited')
    .at(-1) as SimEvent;

describe('masas de tierra (puro)', () => {
  it('cuenta las islas, une las que se tocan por el borde y no cuenta los escollos', () => {
    const cols = 10;
    const rows = 4;
    const land = new Uint8Array(cols * rows);
    // Dos islas de 4: una en las columnas 2-3 y otra que cruza el borde (9 y 0).
    for (const k of [2, 3, 12, 13, 9, 0, 19, 10]) land[k] = 1;
    // Un escollo de una casilla.
    land[36] = 1;
    const m = landmasses(land, cols, rows, 4);
    expect(m.islands).toBe(2);
    expect(m.landTiles).toBe(9);
    expect(m.landShare).toBeCloseTo(9 / 40);
    expect(landmasses(land, cols, rows, 1).islands).toBe(3);
  });
});

describe('Pangea y Archipiélago', () => {
  it('surface_edited dice cuántas islas quedan; un continente solo es Pangea', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    const n = map.rel.length;
    // Todo tierra menos una franja de mar: un solo continente.
    p.relief = {};
    for (let k = 0; k < n; k++) p.relief[k] = Math.floor(k / map.cols) === 0 ? 'coast' : 'plain';
    paintSurface(world, rules, p, 'raise', [map.cols + 1]);
    const e = edited(world);
    expect(e.islands).toBe(1);
    expect(Number(e.landShare)).toBeGreaterThan(0.9);
    expect(matchesEvent(when('pangea'), e)).toBe(true);
    expect(matchesEvent(when('archipielago'), e)).toBe(false);
  });

  it('diez islas o más es Archipiélago', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    // Todo mar y doce islas de 3 × 3 bien separadas.
    p.relief = {};
    for (let k = 0; k < map.rel.length; k++) p.relief[k] = 'coast';
    for (let i = 0; i < 12; i++) {
      for (let dj = 0; dj < 3; dj++) {
        for (let di = 0; di < 3; di++) p.relief[(10 + dj) * map.cols + i * 15 + di] = 'plain';
      }
    }
    paintSurface(world, rules, p, 'sink', [0]);
    const e = edited(world);
    expect(e.islands).toBe(12);
    expect(matchesEvent(when('archipielago'), e)).toBe(true);
    expect(matchesEvent(when('pangea'), e)).toBe(false);
  });
});

describe('Arquitecto de continentes y Primera ciudad', () => {
  it('subir tierra en un planeta sin ella lo marca, y su civilización da el logro', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    p.relief = {};
    for (let k = 0; k < map.rel.length; k++) p.relief[k] = 'coast';
    expect(planetSurface(world, rules, p, star).seaCount).toBe(map.rel.length);
    paintSurface(world, rules, p, 'raise', [500, 501, 502]);
    expect(p.builtLand).toBe(true);
    startLife(world, p, star);
    createCiv(world, rules, p, star);
    const born = drainEvents(world).find((e) => e.type === 'civ_born')!;
    expect(born.builtLand).toBe(true);
    expect(born.placed).toBe(false);
    expect(matchesEvent(when('arquitecto_de_continentes'), born)).toBe(true);
    expect(matchesEvent(when('primera_ciudad'), born)).toBe(false);
  });

  it('un planeta que ya tenía tierra no cuenta; una tribu puesta a mano es Primera ciudad', () => {
    const { world, star, p } = setup();
    const map = planetSurface(world, rules, p, star);
    paintSurface(world, rules, p, 'raise', [...map.rel.keys()].slice(0, 5));
    expect(p.builtLand).toBeUndefined();
    startLife(world, p, star);
    createCiv(world, rules, p, star, undefined, { placed: true });
    const born = drainEvents(world).find((e) => e.type === 'civ_born')!;
    expect(born.builtLand).toBe(false);
    expect(matchesEvent(when('primera_ciudad'), born)).toBe(true);
    expect(matchesEvent(when('arquitecto_de_continentes'), born)).toBe(false);
  });
});

describe('Como los dinosaurios', () => {
  it('sale de un meteorito que acaba con la vida compleja', () => {
    const ev = (extinction: boolean) =>
      ({ type: 'meteor_impact', year: 0, extinction }) as SimEvent;
    expect(matchesEvent(when('como_los_dinosaurios'), ev(true))).toBe(true);
    expect(matchesEvent(when('como_los_dinosaurios'), ev(false))).toBe(false);
  });
});
