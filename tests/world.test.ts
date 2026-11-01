import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { addGasAt, forEachInCircle, totalGas } from '../src/sim/gas';
import {
  compressFraction,
  createProtostar,
  feedStar,
  finishFeeding,
  gatherGas,
  releaseProtostar,
} from '../src/sim/protostar';
import { starTypeForMass } from '../src/rules/stars';
import {
  addStar,
  createWorld,
  drainEvents,
  emit,
  nameBody,
  step,
  totalMass,
} from '../src/sim/world';
import { JOURNAL_LIMIT } from '../src/sim/events';
import { brightness } from '../src/sim/bodies';

const primordial = rules.gas.primordial;

function paintBlob(world: ReturnType<typeof createWorld>, x: number, y: number, r: number) {
  forEachInCircle(world.gas, x, y, r, (i) =>
    addGasAt(world.gas, i, rules.gas.maxDensity, primordial),
  );
}

describe('comprimir gas', () => {
  it('conserva la masa al juntar gas y al encender la estrella', () => {
    const world = createWorld(rules);
    paintBlob(world, 20, 20, 5);
    const before = totalMass(world, rules);
    const proto = createProtostar(20, 20);
    for (let i = 0; i < 120; i++)
      gatherGas(world, rules, proto, 20, 20, compressFraction(rules, 1 / 60));
    expect(totalGas(world.gas) * rules.gas.gasToSolar + proto.mass).toBeCloseTo(before, 4);
    const star = releaseProtostar(world, rules, proto);
    expect(star).not.toBeNull();
    expect(totalMass(world, rules)).toBeCloseTo(before, 4);
  });

  it('se vacía el gas bajo el dedo', () => {
    const world = createWorld(rules);
    paintBlob(world, 20, 20, 2);
    const proto = createProtostar(20, 20);
    for (let i = 0; i < 600; i++)
      gatherGas(world, rules, proto, 20, 20, compressFraction(rules, 1 / 60));
    expect(world.gas.density[20 * world.gas.cols + 20]!).toBeLessThan(1e-3);
  });

  it('la estrella nace con la masa recogida y emite star_born', () => {
    const world = createWorld(rules);
    const proto = createProtostar(10, 10);
    proto.mass = rules.stars.ignitionMass;
    const star = releaseProtostar(world, rules, proto)!;
    expect(star.mass).toBe(rules.stars.ignitionMass);
    expect(star.type).toBe('red_dwarf');
    const events = drainEvents(world);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'star_born', starType: 'red_dwarf', year: 0 });
  });

  it('una protoestrella demasiado pequeña devuelve el gas', () => {
    const world = createWorld(rules);
    paintBlob(world, 10, 10, 0.5);
    const before = totalMass(world, rules);
    const proto = createProtostar(10, 10);
    gatherGas(world, rules, proto, 10, 10, 1);
    expect(proto.mass).toBeLessThan(rules.stars.brownDwarfMinMass);
    expect(releaseProtostar(world, rules, proto)).toBeNull();
    expect(world.bodies).toHaveLength(0);
    expect(totalMass(world, rules)).toBeCloseTo(before, 5);
  });
});

describe('alimentar una estrella', () => {
  it('el gas pasa a la estrella, cambia de tipo y se conserva la masa', () => {
    const world = createWorld(rules);
    paintBlob(world, 30, 30, 6);
    const star = addStar(world, { mass: 1.5, x: 30, y: 30 }, rules);
    const before = totalMass(world, rules);
    for (let i = 0; i < 240; i++) {
      feedStar(world, rules, star, 30, 30, compressFraction(rules, 1 / 60));
    }
    expect(star.mass).toBeGreaterThan(2);
    expect(star.type).toBe(starTypeForMass(star.mass, rules.stars.bands));
    expect(totalMass(world, rules)).toBeCloseTo(before, 4);
    expect(world.bodies).toHaveLength(1);
  });

  it('al terminar emite star_grew con el tipo anterior', () => {
    const world = createWorld(rules);
    const star = addStar(world, { mass: 0.05, x: 10, y: 10 }, rules);
    star.mass = 0.2;
    star.type = 'red_dwarf';
    finishFeeding(world, star, 0.05, 'brown_dwarf');
    expect(drainEvents(world)[0]).toMatchObject({
      type: 'star_grew',
      fromType: 'brown_dwarf',
      starType: 'red_dwarf',
      mass: 0.2,
    });
  });

  it('si no creció no apunta nada', () => {
    const world = createWorld(rules);
    const star = addStar(world, { mass: 1, x: 10, y: 10 }, rules);
    finishFeeding(world, star, 1, 'sunlike');
    expect(drainEvents(world)).toHaveLength(0);
  });
});

describe('paso de simulación', () => {
  it('avanza stepYears y envejece los cuerpos', () => {
    const world = createWorld(rules);
    const star = addStar(world, { mass: 1, x: 10, y: 10 }, rules);
    step(world, rules);
    step(world, rules);
    expect(world.year).toBe(2 * rules.sim.stepYears);
    expect(star.age).toBe(2 * rules.sim.stepYears);
  });

  it('acepta pasos más largos cuando el tiempo va rápido', () => {
    const world = createWorld(rules);
    step(world, rules, 20_000);
    expect(world.year).toBe(20_000);
  });

  it('la gravedad acerca dos estrellas y conserva el momento', () => {
    const world = createWorld(rules);
    const a = addStar(world, { mass: 1, x: 30, y: 30 }, rules);
    // Dentro del alcance de la gravedad (physics.gravityRange).
    const b = addStar(world, { mass: 3, x: 36, y: 30 }, rules);
    for (let i = 0; i < 30; i++) step(world, rules);
    expect(b.x - a.x).toBeLessThan(6);
    // Con rozamiento el momento total sigue siendo cero porque empezó en reposo.
    expect(a.mass * a.vx + b.mass * b.vx).toBeCloseTo(0, 6);
  });

  it('los cuerpos no se salen del mapa', () => {
    const world = createWorld(rules);
    const s = addStar(world, { mass: 1, x: 1, y: 1, vx: -0.4, vy: -0.4 }, rules);
    for (let i = 0; i < 20; i++) step(world, rules);
    expect(s.x).toBeGreaterThanOrEqual(0);
    expect(s.y).toBeGreaterThanOrEqual(0);
  });

  it('el gas cae hacia una estrella cercana', () => {
    const world = createWorld(rules);
    addStar(world, { mass: 10, x: 30.5, y: 30.5 }, rules);
    const far = 30 * world.gas.cols + 34;
    addGasAt(world.gas, far, 2, primordial);
    for (let i = 0; i < 200; i++) step(world, rules);
    expect(world.gas.density[far]!).toBeLessThan(2);
    let near = 0;
    for (let x = 29; x <= 32; x++) near += world.gas.density[30 * world.gas.cols + x]!;
    expect(near).toBeGreaterThan(0.1);
  });

  it('la enana marrón se apaga a los brownDwarfFadeMy millones de años', () => {
    const world = createWorld(rules);
    const bd = addStar(world, { mass: 0.05, x: 10, y: 10 }, rules);
    expect(brightness(bd, rules)).toBe(1);
    bd.age = rules.stars.brownDwarfFadeMy * 1e6;
    expect(brightness(bd, rules)).toBe(0);
  });
});

describe('diario de eventos', () => {
  it('nombrar una estrella emite star_named', () => {
    const world = createWorld(rules);
    const star = addStar(world, { mass: 1, x: 10, y: 10 }, rules);
    expect(nameBody(world, star.id, '  Zorlak  ')).toBe(true);
    expect(star.name).toBe('Zorlak');
    expect(drainEvents(world)[0]).toMatchObject({ type: 'star_named', name: 'Zorlak' });
    expect(nameBody(world, star.id, '   ')).toBe(false);
  });

  it('se recorta a los últimos eventos', () => {
    const world = createWorld(rules);
    for (let i = 0; i < JOURNAL_LIMIT + 10; i++) emit(world, { type: 'x', n: i });
    expect(world.journal).toHaveLength(JOURNAL_LIMIT);
    expect(world.journal[0]!.n).toBe(10);
  });
});
