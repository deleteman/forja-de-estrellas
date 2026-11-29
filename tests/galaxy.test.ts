// Galaxias (fase 8, src/sim/galaxy.ts): el agujero negro supermasivo atrae de lejos con su masa
// escalada; lo ligado gira sin rozamiento, lo rápido pasa de largo, lo lento queda capturado y los
// encuentros entre estrellas cambian sus órbitas.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { rules } from '../src/rules/config';
import { withLaws } from '../src/rules/laws';
import { gravityMass } from '../src/rules/physics';
import { SHOP_ITEMS } from '../src/gameShop';
import { galaxyText } from '../src/render/ui/galaxyText';
import { currentRadius, type Body } from '../src/sim/bodies';
import { placeEditorBody, editorBodyById } from '../src/sim/editor';
import { centralPull, circularSpeed, galaxySize, orbitEnergy } from '../src/sim/galaxy';
import { RANGES } from '../src/render/ranges';
import { orbitRanges } from '../src/input/powers/orbit';
import { placeSupermassive } from '../src/sim/godPowers';
import { bindStars } from '../src/sim/multiples';
import { addStar, createWorld, drainEvents, step, type World } from '../src/sim/world';

/** 512 × 512, con la galaxia en el centro (lejos de los bordes). */
const big = withLaws(rules, { ...rules.laws, mapSize: 2 });
const C = 256;

function galaxy(): { world: World; center: Body } {
  const world = createWorld(big, 1);
  const center = placeSupermassive(world, big, C, C);
  drainEvents(world);
  return { world, center };
}

/** Una estrella a `r` celdas a la derecha del centro, puesta en órbita con el poder Órbita. */
function orbiting(world: World, center: Body, r: number, mass = 1): Body {
  const s = addStar(world, { mass, x: C + r, y: C }, big);
  expect(bindStars(world, big, s, center)).toBe('galaxy');
  return s;
}

const dist = (b: Body) => Math.hypot(b.x - C, b.y - C);

describe('agujero negro supermasivo', () => {
  it('tiene millones de soles, pero atrae y se dibuja con su masa escalada', () => {
    const { center } = galaxy();
    expect(center.supermassive).toBe(true);
    expect(center.mass).toBe(big.supermassive.mass);
    expect(center.mass).toBeGreaterThanOrEqual(1e6);
    expect(gravityMass(center, big)).toBe(big.supermassive.gravityMass);
    expect(currentRadius(center, big)).toBe(big.remnants.blackHoleSize.maxCells);
  });

  it('el poder se vende en la tienda y lo regala el logro Ondas (fundir dos agujeros)', () => {
    expect(SHOP_ITEMS.find((i) => i.reward === 'power:supermassive')).toBeDefined();
    const ondas = (achievementsJson as Array<{ id: string; unlocks: string[] }>).find(
      (a) => a.id === 'ondas',
    )!;
    expect(ondas.unlocks).toContain('power:supermassive');
  });

  it('la grilla pinta su alcance de verdad: dentro atrae, fuera nada', () => {
    const { center } = galaxy();
    const full = RANGES.find((d) => d.id === 'gravity')!;
    const fade = RANGES.find((d) => d.id === 'gravity_fade')!;
    const [, fullTo] = full.cells(big, center);
    const [fadeFrom, end] = fade.cells(big, center);
    expect(fadeFrom).toBe(fullTo);
    expect(end).toBe(big.supermassive.reachCells);
    // Justo dentro de lo pintado aún atrae; justo fuera, nada.
    expect(centralPull(end - 0.5, 0, big)).toBeGreaterThan(0);
    expect(centralPull(end + 0.5, 0, big)).toBe(0);
    // En la zona plena, sin apagarse; en la que se apaga, menos que Newton entero.
    // Newton sin apagarse: el mismo supermasivo con un alcance diez veces mayor.
    const far = structuredClone(big);
    far.supermassive.reachCells *= 10;
    const newton = (r: number) => centralPull(r, 0, far);
    expect(centralPull(fullTo - 1, 0, big)).toBeCloseTo(newton(fullTo - 1), 12);
    expect(centralPull((fullTo + end) / 2, 0, big)).toBeLessThan(newton((fullTo + end) / 2));
  });

  it('Órbita dibuja su alcance de verdad, el mismo hasta el que liga', () => {
    const { world, center } = galaxy();
    const ranges = orbitRanges(big, center.mass, true);
    expect(ranges).toHaveLength(1);
    const reach = ranges[0]!.cells;
    expect(reach).toBe(big.supermassive.reachCells);
    const inside = addStar(world, { mass: 1, x: C + reach - 1, y: C }, big);
    expect(bindStars(world, big, inside, center)).toBe('galaxy');
    const outside = addStar(world, { mass: 1, x: C - reach - 1, y: C }, big);
    expect(bindStars(world, big, outside, center)).toBe('too_far');
  });

  it('el editor también lo pone', () => {
    const world = createWorld(big, 1);
    const b = placeEditorBody(world, big, editorBodyById('supermassive')!, 100, 100);
    expect(b.supermassive).toBe(true);
  });
});

describe('órbitas', () => {
  it('con Órbita gira en círculo y sigue a la misma distancia (sin rozamiento)', () => {
    const { world, center } = galaxy();
    const s = orbiting(world, center, 40);
    expect(Math.hypot(s.vx, s.vy)).toBeCloseTo(circularSpeed(40, big), 6);
    let min = Infinity;
    let max = 0;
    let angle = 0;
    let last = Math.atan2(s.y - C, s.x - C);
    for (let i = 0; i < 3000; i++) {
      step(world, big);
      const a = Math.atan2(s.y - C, s.x - C);
      angle += Math.atan2(Math.sin(a - last), Math.cos(a - last));
      last = a;
      min = Math.min(min, dist(s));
      max = Math.max(max, dist(s));
    }
    expect(Math.abs(angle)).toBeGreaterThan(2 * Math.PI); // ha dado más de una vuelta
    expect(min).toBeGreaterThan(36);
    expect(max).toBeLessThan(44);
    expect(s.boundTo).toBe(center.id);
    const e = drainEvents(world).find((x) => x.type === 'galaxy_joined')!;
    expect(e).toMatchObject({ id: s.id, centerId: center.id });
  });

  it('las de dentro van más rápido que las de fuera', () => {
    expect(circularSpeed(20, big)).toBeGreaterThan(circularSpeed(80, big));
  });

  it('una estrella rápida pasa de largo', () => {
    const { world, center } = galaxy();
    const s = addStar(world, { mass: 1, x: C - 60, y: C + 30, vx: 0.4 }, big);
    expect(orbitEnergy(s, center, big)).toBeGreaterThan(0);
    // Cruza por delante del agujero sin quedar ligada.
    for (let i = 0; i < 1000 && s.x < C + 30; i++) {
      step(world, big);
      expect(s.boundTo).toBeUndefined();
    }
    expect(s.x).toBeGreaterThanOrEqual(C + 30);
  });

  it('una lenta que cruza cerca queda capturada (el rozamiento la frena y ya no se escapa)', () => {
    const { world, center } = galaxy();
    const s = addStar(world, { mass: 1, x: C - 60, y: C + 25, vx: 0.2 }, big);
    for (let i = 0; i < 3000 && s.boundTo === undefined; i++) step(world, big);
    expect(s.boundTo).toBe(center.id);
    for (let i = 0; i < 2000; i++) step(world, big);
    expect(dist(s)).toBeLessThan(big.supermassive.reachCells);
    expect(s.boundTo).toBe(center.id);
  });

  it('sin límite de estrellas: cuarenta en órbita, todas ligadas, y la ficha las cuenta', () => {
    const { world, center } = galaxy();
    for (let k = 0; k < 40; k++) {
      const r = 20 + k * 3;
      const a = k * 2.4;
      const s = addStar(world, { mass: 1, x: C + r * Math.cos(a), y: C + r * Math.sin(a) }, big);
      expect(bindStars(world, big, s, center)).toBe('galaxy');
    }
    for (let i = 0; i < 50; i++) step(world, big);
    expect(galaxySize(world, center)).toBeGreaterThanOrEqual(38);
    expect(galaxyText(world, center)).toEqual([expect.stringMatching(/^enana, \d+ estrellas$/), expect.stringMatching(/^\d+ estrellas$/)]);
    const member = world.bodies.find((b) => b.boundTo === center.id)!;
    expect(galaxyText(world, member)).toContain('gira en');
  });

  it('cruzarse con otra estrella cambia la órbita', () => {
    const solo = galaxy();
    const alone = orbiting(solo.world, solo.center, 50);
    const pair = galaxy();
    const a = orbiting(pair.world, pair.center, 50);
    // Otra, pesada, que gira al revés por la misma órbita: se cruzan.
    const b = addStar(pair.world, { mass: 8, x: C - 50, y: C }, big);
    bindStars(pair.world, big, b, pair.center);
    let spreadAlone = 0;
    let spreadPair = 0;
    for (let i = 0; i < 4000; i++) {
      step(solo.world, big);
      step(pair.world, big);
      spreadAlone = Math.max(spreadAlone, Math.abs(dist(alone) - 50));
      if (pair.world.bodies.includes(a)) spreadPair = Math.max(spreadPair, Math.abs(dist(a) - 50));
    }
    expect(spreadPair).toBeGreaterThan(spreadAlone * 2);
  });

  it('una estrella que está en un sistema sale de él al ponerla en órbita del supermasivo', () => {
    const { world, center } = galaxy();
    const s1 = addStar(world, { mass: 1, x: C + 60, y: C }, big);
    const s2 = addStar(world, { mass: 0.5, x: C + 62, y: C }, big);
    expect(bindStars(world, big, s2, s1)).toBe('formed');
    expect(s2.systemId).toBeDefined();
    expect(bindStars(world, big, s2, center)).toBe('galaxy');
    expect(s2.systemId).toBeUndefined();
  });

  it('lejos de su alcance no hay órbita', () => {
    const { world, center } = galaxy();
    const s = addStar(world, { mass: 1, x: C + big.supermassive.reachCells + 5, y: C }, big);
    expect(bindStars(world, big, s, center)).toBe('too_far');
  });

  it('si desaparece el supermasivo, sus estrellas quedan sueltas', () => {
    const { world, center } = galaxy();
    const s = orbiting(world, center, 30);
    step(world, big);
    expect(s.boundTo).toBe(center.id);
    world.bodies = world.bodies.filter((b) => b !== center);
    step(world, big);
    expect(s.boundTo).toBeUndefined();
    expect(drainEvents(world).some((e) => e.type === 'galaxy_left')).toBe(true);
  });
});
