// Planetas errantes (extra de la fase 4): los expulsados cruzan el mapa y otra estrella los captura.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { deserialize, serialize } from '../src/save/serialize';
import type { Body } from '../src/sim/bodies';
import { eraseBody } from '../src/sim/erase';
import type { SimEvent } from '../src/sim/events';
import { startLife } from '../src/sim/life';
import { formPlanets, movePlanet, planetsOf, type Planet } from '../src/sim/planets';
import { freeOrbit, updateRogues } from '../src/sim/rogues';
import { bindStars } from '../src/sim/multiples';
import { sameSystem } from '../src/sim/starSystems';
import { fullGravityCells } from '../src/rules/physics';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

function star(world: World, x: number, y = 30, mass = 1): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  return addStar(world, { mass, x, y, composition }, rules);
}

function planetOf(world: World, host: Body, distance = 1): Planet {
  const p = formPlanets(world, rules, host, 1)[0]!;
  p.distance = distance;
  drainEvents(world);
  return p;
}

/** Expulsa el planeta y lo pone rumbo a (tx, ty). */
function launchTowards(world: World, p: Planet, tx: number, ty: number): void {
  expect(movePlanet(world, rules, p, 1e9)).toBe('ejected');
  const r = world.rogues.at(-1)!;
  const d = Math.hypot(tx - r.x, ty - r.y);
  r.dx = (tx - r.x) / d;
  r.dy = (ty - r.y) / d;
}

function run(world: World, steps: number): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < steps && world.rogues.length > 0; i++) {
    updateRogues(world, rules);
    out.push(...drainEvents(world));
  }
  return out;
}

describe('planetas errantes', () => {
  it('un planeta expulsado sigue existiendo como errante y sin vida', () => {
    const world = createWorld(rules, 1);
    const s = star(world, 40);
    const p = planetOf(world, s);
    startLife(world, p, s);
    drainEvents(world);
    movePlanet(world, rules, p, 1e9);
    expect(world.planets).toEqual([]);
    expect(world.rogues).toHaveLength(1);
    expect(world.rogues[0]!.planet).toBe(p);
    expect(p.life).toBeNull();
    expect(drainEvents(world)[0]).toMatchObject({
      type: 'planet_ejected',
      rogue: true,
      hasLife: true,
    });
  });

  it('cruza el mapa a rogues.speed celdas por paso, en línea recta', () => {
    const world = createWorld(rules, 1);
    const s = star(world, 40);
    launchTowards(world, planetOf(world, s), 90, 30);
    const r = world.rogues[0]!;
    updateRogues(world, rules);
    expect(r.x).toBeCloseTo(40 + rules.planets.rogues.speed, 9);
    expect(r.y).toBeCloseTo(30, 9);
  });

  it('otra estrella viva lo captura en una órbita libre (`planet_captured`)', () => {
    const world = createWorld(rules, 1);
    const a = star(world, 40);
    const b = star(world, 50);
    planetOf(world, b, 1);
    const p = planetOf(world, a);
    launchTowards(world, p, 50, 30);
    const events = run(world, 1000);
    expect(events.find((e) => e.type === 'planet_captured')).toMatchObject({
      id: p.id,
      hostId: b.id,
      fromId: a.id,
    });
    expect(p.hostId).toBe(b.id);
    expect(planetsOf(world, b.id)).toHaveLength(2);
    const [first, second] = planetsOf(world, b.id);
    expect(Math.abs(Math.log(second!.distance / first!.distance))).toBeGreaterThan(
      rules.planets.collisionGap,
    );
    expect(p.history.at(-1)).toMatchObject({ kind: 'captured' });
  });

  it('su propia estrella no lo vuelve a capturar', () => {
    const world = createWorld(rules, 1);
    const a = star(world, 40);
    planetOf(world, a);
    movePlanet(world, rules, world.planets[0]!, 1e9);
    updateRogues(world, rules);
    expect(world.rogues).toHaveLength(1);
  });

  it('un agujero negro se lo traga', () => {
    const world = createWorld(rules, 1);
    const a = star(world, 40);
    addStar(world, { mass: 10, x: 50, y: 30, phase: 'black_hole' }, rules);
    launchTowards(world, planetOf(world, a), 50, 30);
    const events = run(world, 1000);
    expect(events.find((e) => e.type === 'planet_destroyed')).toMatchObject({
      cause: 'black_hole',
    });
    expect(world.planets).toEqual([]);
  });

  it('si sale del mapa se pierde (`rogue_lost`)', () => {
    const world = createWorld(rules, 1);
    const a = star(world, 40);
    launchTowards(world, planetOf(world, a), 40, -100);
    const events = run(world, 5000);
    expect(events.at(-1)).toMatchObject({ type: 'rogue_lost' });
    expect(world.rogues).toEqual([]);
  });

  it('los planetas de una estrella borrada también vagan', () => {
    const world = createWorld(rules, 1);
    const a = star(world, 40);
    formPlanets(world, rules, a, 3);
    eraseBody(world, rules, a);
    expect(world.rogues).toHaveLength(3);
  });

  it('freeOrbit elige al azar entre las órbitas libres, nunca una ocupada', () => {
    const slots = [1, 2, 4, 8];
    const seq =
      (...v: number[]) =>
      () =>
        v.shift() ?? 0.5;
    // Sin planetas: cualquiera, según la tirada.
    expect(freeOrbit(slots, [], seq(0))).toBe(1);
    expect(freeOrbit(slots, [], seq(0.99))).toBe(8);
    expect(freeOrbit(slots, [], seq(0.3))).toBe(2);
    // Con 1 y 2 ocupadas solo quedan 4 y 8.
    for (const u of [0, 0.2, 0.49, 0.5, 0.99])
      expect([4, 8]).toContain(freeOrbit(slots, [1, 2], seq(u)));
    // Llenas: la más separada de las ocupadas.
    expect(freeOrbit(slots, [1, 2, 4, 8.5], seq(0))).toBe(8);
  });

  it('freeOrbit mueve la órbita como mucho ± jitter', () => {
    const j = rules.planets.spacingJitter;
    expect(freeOrbit([1, 2], [], () => 0, j)).toBeCloseTo(1 - j, 9);
    expect(freeOrbit([1, 2], [], () => 0.999999, j)).toBeCloseTo(2 * (1 + j), 4);
  });

  it('la órbita de captura no es siempre la misma', () => {
    const distances = new Set<number>();
    for (let seed = 1; seed <= 12; seed++) {
      const world = createWorld(rules, seed);
      const a = star(world, 40);
      const b = star(world, 52);
      const p = planetOf(world, a);
      launchTowards(world, p, 52, 30);
      run(world, 1000);
      expect(p.hostId).toBe(b.id);
      distances.add(Math.round(p.distance * 100));
    }
    expect(distances.size).toBeGreaterThan(4);
  });

  it('una estrella lo captura dentro de su gravedad entera, no solo al rozarla', () => {
    const reach = fullGravityCells(1, rules);
    expect(reach).toBeGreaterThan(rules.planets.rogues.captureCells);
    const passBy = (offset: number, mass = 1) => {
      const world = createWorld(rules, 1);
      const a = star(world, 20);
      const b = star(world, 60, 30 + offset, mass);
      const p = planetOf(world, a);
      launchTowards(world, p, 100, 30);
      run(world, 4000);
      return p.hostId === b.id;
    };
    expect(passBy(reach * 0.8)).toBe(true);
    expect(passBy(reach * 1.3)).toBe(false);
    // Una estrella más pesada llega más lejos (reachScale).
    expect(passBy(reach * 1.3, 4)).toBe(true);
  });

  it('de dos estrellas que lo alcanzan, lo captura la más cercana', () => {
    const world = createWorld(rules, 1);
    const a = star(world, 20);
    const near = star(world, 60, 32);
    const far = star(world, 60, 26);
    expect(far.id).not.toBe(near.id);
    const p = planetOf(world, a);
    launchTowards(world, p, 100, 30);
    // Se pone justo donde las dos lo alcanzan a la vez.
    world.rogues[0]!.x = 60;
    world.rogues[0]!.y = 30;
    updateRogues(world, rules);
    expect(p.hostId).toBe(near.id);
  });

  it('la compañera de su propio sistema no lo recupera', () => {
    const world = createWorld(rules, 1);
    const a = star(world, 40);
    const b = star(world, 43, 30, 0.8);
    expect(bindStars(world, rules, a, b)).not.toBe('too_far');
    expect(sameSystem(a, b)).toBe(true);
    const p = planetOf(world, a);
    launchTowards(world, p, 100, 30);
    updateRogues(world, rules);
    expect(world.rogues).toHaveLength(1);
  });

  it('el logro Bienvenido a casa (y no Vagabundo, que es expulsar)', () => {
    const t = new AchievementTracker(achievementsJson as AchievementDef[], {
      count: () => 0,
      state: () => 0,
    });
    t.onEvent({ type: 'planet_captured', year: 0 });
    const ids = t.unlockedList.map((u) => u.def.id);
    expect(ids).toContain('bienvenido_a_casa');
    expect(ids).not.toContain('vagabundo');
  });

  it('los errantes se guardan, y una partida de la versión 7 carga sin ninguno', () => {
    const world = createWorld(rules, 1);
    movePlanet(world, rules, planetOf(world, star(world, 40)), 1e9);
    const text = serialize(world, { unlocked: [], seen: [], years: {} }, 0);
    expect(deserialize(text, rules)!.world.rogues).toEqual(world.rogues);
    const raw = JSON.parse(text);
    raw.version = 7;
    delete raw.world.rogues;
    expect(deserialize(JSON.stringify(raw), rules)!.world.rogues).toEqual([]);
  });
});
