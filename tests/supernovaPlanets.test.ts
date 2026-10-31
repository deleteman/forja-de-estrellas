// Una supernova arrasa su propio sistema: los planetas cercanos se evaporan y los lejanos salen
// despedidos. La nebulosa planetaria y el colapso directo no los tocan.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import type { Body } from '../src/sim/bodies';
import type { SimEvent } from '../src/sim/events';
import { forceSupernova } from '../src/sim/fates/massive';
import { startLife, updateLife } from '../src/sim/life';
import { blastSystem, formPlanets, movePlanet, planetsOf, type Planet } from '../src/sim/planets';
import { die } from '../src/sim/star';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

function starOf(world: World, mass: number): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  return addStar(world, { mass, x: 40, y: 30, composition }, rules);
}

/** Planetas a las distancias dadas (UA). */
function planetsAt(world: World, star: Body, distances: number[]): Planet[] {
  const ps = formPlanets(world, rules, star, distances.length);
  ps.forEach((p, i) => (p.distance = distances[i]!));
  drainEvents(world);
  return ps;
}

const ctx = (world: World) => ({ world, rules, years: 0, seconds: 0 });
const byType = (events: SimEvent[], type: string) => events.filter((e) => e.type === type);

describe('supernova de la propia estrella', () => {
  it('el límite es supernovaVaporizeAU × √L (3 UA para el brillo del Sol)', () => {
    expect(rules.planets.supernovaVaporizeAU).toBe(3);
    const world = createWorld(rules, 1);
    const star = starOf(world, 1);
    const [near, far] = planetsAt(world, star, [2.9, 3.1]);
    near!.baseLuminosity = 1;
    far!.baseLuminosity = 1;
    expect(blastSystem(world, rules, star)).toEqual({ destroyed: 1, ejected: 1 });
  });

  it('los cercanos se evaporan y los lejanos salen despedidos, con causa supernova', () => {
    const world = createWorld(rules, 1);
    const star = starOf(world, 12);
    const limit = 3 * Math.sqrt(Math.pow(12, 3.5));
    const [inner, outer] = planetsAt(world, star, [limit / 4, limit * 2]);
    expect(forceSupernova(star, ctx(world))).toBe(true);
    const events = drainEvents(world);
    expect(byType(events, 'planet_destroyed')).toEqual([
      expect.objectContaining({ id: inner!.id, cause: 'supernova' }),
    ]);
    expect(byType(events, 'planet_ejected')).toEqual([
      expect.objectContaining({ id: outer!.id, cause: 'supernova' }),
    ]);
    expect(planetsOf(world, star.id)).toEqual([]);
    // La estrella sigue en el mapa como cadáver.
    expect(world.bodies).toContain(star);
    expect(star.phase === 'neutron_star' || star.phase === 'black_hole').toBe(true);
  });

  it('la vida de esos planetas se acaba por la supernova (logro Extinción)', () => {
    const world = createWorld(rules, 1);
    const star = starOf(world, 12);
    const [p] = planetsAt(world, star, [10]);
    startLife(world, p!, star);
    drainEvents(world);
    forceSupernova(star, ctx(world));
    world.year += 1e4;
    updateLife(world, rules, 1e4);
    const events = drainEvents(world);
    expect(byType(events, 'life_ended')[0]).toMatchObject({ cause: 'supernova', id: p!.id });
    const t = new AchievementTracker(achievementsJson as AchievementDef[], {
      count: () => 0,
      state: () => 0,
    });
    for (const e of events) t.onEvent(e);
    expect(t.unlockedList.map((u) => u.def.id)).toContain('extincion');
  });

  it('la nebulosa planetaria no destruye los planetas', () => {
    const world = createWorld(rules, 1);
    const star = starOf(world, 1);
    planetsAt(world, star, [1, 5]);
    die(ctx(world), star, 'planetary_nebula', 'nebula', 'nebula');
    expect(planetsOf(world, star.id)).toHaveLength(2);
  });

  it('el colapso directo a agujero negro tampoco', () => {
    const world = createWorld(rules, 1);
    const star = starOf(world, 50);
    planetsAt(world, star, [100, 1000]);
    die(ctx(world), star, 'direct_collapse', 'black_hole', 'direct_collapse');
    expect(planetsOf(world, star.id)).toHaveLength(2);
  });

  it('expulsar con Empujar lleva su propia causa', () => {
    const world = createWorld(rules, 1);
    const star = starOf(world, 1);
    const [p] = planetsAt(world, star, [1]);
    expect(movePlanet(world, rules, p!, 1e6)).toBe('ejected');
    expect(byType(drainEvents(world), 'planet_ejected')[0]).toMatchObject({ cause: 'push' });
  });
});
