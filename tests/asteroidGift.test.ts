// Asteroides de regalo: los elementos traza (los que piden las civilizaciones: cobre, estaño, oro,
// lantánidos, uranio, platino...) llegan al planeta sin cambiar su composición; antes cada uno
// sumaba un 5 % de hierro y, tras unos cuantos, el planeta dejaba de ser habitable.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { lifeConditions } from '../src/rules/life';
import { lifeFacts } from '../src/sim/life';
import { asteroidBar, formPlanets, giftAsteroid } from '../src/sim/planets';
import { addStar, createWorld } from '../src/sim/world';

function oceanWorld() {
  const world = createWorld(rules, 4);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.heat = 0;
  p.bars = { iron: 0.15, rock: 0.45, water: 0.14, gases: 0.16, carbon: 0.1 };
  p.elements = [1, 6, 7, 8, 15, 16];
  const forge = (z: number) => (world.discovered[z] = { year: 0, factory: 'x', names: [] });
  return { world, star, p, forge };
}

/** Lo que una civilización puede pedir por el camino (rules.json, life.stages). */
const TRACE = [29, 50, 79, 47, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 92, 78];

describe('asteroide de regalo', () => {
  it('los elementos traza no cambian las barras ni el tipo; la vida sigue pudiendo vivir', () => {
    const { world, star, p, forge } = oceanWorld();
    const bars = { ...p.bars };
    for (const z of TRACE) {
      forge(z);
      expect(giftAsteroid(world, rules, p, z)).toBe(true);
    }
    expect(p.bars).toEqual(bars);
    expect(p.type).toBe('ocean');
    for (const z of TRACE) expect(p.elements).toContain(z);
    expect(lifeConditions(lifeFacts(world, rules, p, star), rules).habitable).toBe(true);
  });

  it('los elementos de la masa del planeta sí engordan su barra', () => {
    expect(asteroidBar(6)).toBe('carbon');
    expect(asteroidBar(26)).toBe('iron');
    expect(asteroidBar(8)).toBe('water');
    expect(asteroidBar(14)).toBe('rock');
    expect(asteroidBar(1)).toBe('gases');
    for (const z of [3, 4, 5, ...TRACE]) expect(asteroidBar(z), String(z)).toBeNull();

    const { world, p, forge } = oceanWorld();
    forge(14);
    const rock = p.bars.rock;
    giftAsteroid(world, rules, p, 14);
    expect(p.bars.rock).toBeGreaterThan(rock);
  });
});
