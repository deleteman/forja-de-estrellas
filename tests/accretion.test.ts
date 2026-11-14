// Las estrellas tragan el gas que tienen encima (sim/accretion.ts); la enana blanca se enfría
// (rules/planets.ts), el gas la calienta y el hidrógeno que junta estalla en novas que lanzan el
// gas lejos (fates/remnants.ts); la nova alcanza a sus planetas (catástrofe `nova`).
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { coolingProgress, luminosityForPhase, whiteDwarfLuminosity } from '../src/rules/planets';
import { accretionRate, accrete, feedWhiteDwarf } from '../src/sim/accretion';
import { brightness, type Body } from '../src/sim/bodies';
import { catastropheFor } from '../src/sim/catastrophes';
import { novaBurst } from '../src/sim/fates/remnants';
import { addGasAt, cellKey, densityAt, forEachInCircle, totalGas } from '../src/sim/gas';
import { feedStar } from '../src/sim/protostar';
import { updateStars } from '../src/sim/starUpdate';
import { addStar, createWorld, drainEvents, step, totalMass, type World } from '../src/sim/world';

const cool = rules.remnants.whiteDwarfCooling;
const H = [1, 0, 0, 0, 0, 0, 0, 0];

function world(): World {
  return createWorld(rules, 1);
}

function paint(w: World, x: number, y: number, radius: number, amount: number): void {
  forEachInCircle(w.gas, x, y, radius, (i) => addGasAt(w.gas, i, amount, H));
}

function whiteDwarf(w: World, mass = 0.6): Body {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 10;
  return addStar(w, { mass, x: 40, y: 30, phase: 'white_dwarf', composition: c }, rules);
}

describe('las estrellas tragan gas', () => {
  it('cada fase traga lo que dice rules.json; las que no están, nada', () => {
    expect(accretionRate('main_sequence', rules)).toBe(rules.gas.accretion.perStep.main_sequence);
    expect(accretionRate('white_dwarf', rules)).toBe(rules.gas.accretion.perStep.white_dwarf);
    expect(accretionRate('red_giant', rules)).toBe(0);
    expect(accretionRate('nebula', rules)).toBe(0);
  });

  it('una estrella traga el gas que tiene encima sin que se pierda masa', () => {
    const w = world();
    const s = addStar(w, { mass: 1, x: 40.5, y: 30.5 }, rules);
    paint(w, 40.5, 30.5, 2, 2);
    const before = totalMass(w, rules);
    const gas = totalGas(w.gas);
    const eaten = accrete(w, rules, s);
    expect(eaten).toBeGreaterThan(0);
    expect(s.mass).toBeCloseTo(1 + eaten, 9);
    expect(totalGas(w.gas)).toBeLessThan(gas);
    expect(totalMass(w, rules)).toBeCloseTo(before, 6);
  });

  it('con el tiempo sus alrededores se quedan vacíos (hasta el velo de hazeDensity)', () => {
    const w = world();
    const s = addStar(w, { mass: 1, x: 40.5, y: 30.5 }, rules);
    paint(w, 40.5, 30.5, rules.gas.accretion.radius, 1);
    const start = totalGas(w.gas);
    for (let i = 0; i < 3000; i++) accrete(w, rules, s);
    expect(totalGas(w.gas)).toBeLessThan(start * (rules.gas.hazeDensity + 0.02));
    forEachInCircle(w.gas, s.x, s.y, rules.gas.accretion.radius, (i) =>
      expect(densityAt(w.gas, i)).toBeGreaterThanOrEqual(rules.gas.hazeDensity - 1e-6),
    );
  });

  it('el velo casi invisible del mapa no la alimenta: no engorda sin parar', () => {
    const w = world();
    const floor = rules.gas.hazeDensity;
    for (let y = 0; y < w.gas.rows; y++)
      for (let x = 0; x < w.gas.cols; x++) addGasAt(w.gas, cellKey(x, y), floor * 0.9, H);
    const s = addStar(w, { mass: 0.3, x: 48.5, y: 32.5 }, rules);
    expect(accrete(w, rules, s)).toBe(0);
    // La gravedad tampoco lo arrastra hasta ella: no engorda nada, ni a la larga.
    for (let i = 0; i < 20000; i++) step(w, rules);
    expect(s.mass).toBeCloseTo(0.3, 9);
  });

  it('el gas pintado encima se traga siempre, sin tope', () => {
    const w = world();
    const s = addStar(w, { mass: 0.3, x: 40.5, y: 30.5 }, rules);
    for (let i = 0; i < 4000; i++) {
      paint(w, 40.5, 30.5, 2, 0.5);
      accrete(w, rules, s);
    }
    // Mucho más que el 50 % del tope de antes.
    expect(s.mass).toBeGreaterThan(0.3 * 2);
    expect(s.type).not.toBe('red_dwarf');
  });

  it('si engordar le cambia el tipo, lo apunta (star_grew con accretion)', () => {
    const w = world();
    const s = addStar(w, { mass: 1.99, x: 40.5, y: 30.5 }, rules);
    paint(w, 40.5, 30.5, 2, 4);
    drainEvents(w);
    for (let i = 0; i < 200 && s.type === 'sunlike'; i++) accrete(w, rules, s);
    expect(s.type).toBe('white');
    expect(drainEvents(w).find((e) => e.type === 'star_grew')).toMatchObject({
      accretion: true,
      fromType: 'sunlike',
      starType: 'white',
    });
  });
});

describe('la enana blanca se enfría', () => {
  it('nace con startL y se apaga hasta endL en coolMy, en escala logarítmica', () => {
    const my = cool.coolMy * 1e6;
    expect(whiteDwarfLuminosity(0, rules)).toBe(cool.startL);
    expect(whiteDwarfLuminosity(my, rules)).toBeCloseTo(cool.endL, 9);
    expect(whiteDwarfLuminosity(my * 10, rules)).toBeCloseTo(cool.endL, 9);
    expect(whiteDwarfLuminosity(my / 2, rules)).toBeCloseTo(Math.sqrt(cool.startL * cool.endL), 9);
    expect(luminosityForPhase('white_dwarf', 0.6, rules, my / 2)).toBe(
      whiteDwarfLuminosity(my / 2, rules),
    );
    expect(coolingProgress(my / 4, rules)).toBeCloseTo(0.25);
  });

  it('en el mapa se apaga, sin bajar de minBrightness', () => {
    const w = world();
    const wd = whiteDwarf(w);
    expect(brightness(wd, rules)).toBe(1);
    wd.phaseYears = cool.coolMy * 1e6;
    expect(brightness(wd, rules)).toBe(cool.minBrightness);
  });

  it('el gas que traga la calienta y junta combustible de nova', () => {
    const w = world();
    const wd = whiteDwarf(w);
    wd.phaseYears = 1e9;
    feedWhiteDwarf(wd, 0.01, rules);
    expect(wd.phaseYears).toBeCloseTo(1e9 - 0.01 * cool.heatMyPerSolar * 1e6);
    expect(wd.novaFuel).toBeCloseTo(0.01);
    // Sin `fuel` (Comprimir, robo a su pareja) solo la calienta.
    feedWhiteDwarf(wd, 0.01, rules, false);
    expect(wd.novaFuel).toBeCloseTo(0.01);
    // Nunca queda más caliente que recién nacida.
    feedWhiteDwarf(wd, 100, rules);
    expect(wd.phaseYears).toBe(0);
  });

  it('Comprimir encima la engorda y la calienta, sin novas', () => {
    const w = world();
    const wd = whiteDwarf(w);
    wd.phaseYears = 1e9;
    paint(w, 40, 30, 3, 2);
    const added = feedStar(w, rules, wd, 40, 30, 0.5);
    expect(wd.mass).toBeCloseTo(0.6 + added);
    expect(wd.phaseYears).toBeLessThan(1e9);
    expect(wd.novaFuel ?? 0).toBe(0);
  });
});

describe('nova', () => {
  it('al juntar `fuel` estalla: se queda keepShare y lanza el resto lejos', () => {
    const w = world();
    const wd = whiteDwarf(w);
    const n = rules.remnants.nova;
    wd.novaFuel = n.fuel;
    wd.mass = 0.6 + n.fuel;
    const before = totalMass(w, rules);
    updateStars(w, rules, 1000, 0.01);
    const nova = drainEvents(w).find((e) => e.type === 'nova');
    expect(nova).toMatchObject({ id: wd.id, count: 1, alone: true, radiusAU: n.radiusAU });
    expect(wd.mass).toBeCloseTo(0.6 + n.fuel * n.keepShare, 9);
    expect(wd.novaFuel).toBe(0);
    expect(totalMass(w, rules)).toBeCloseTo(before, 6);
    // El gas cae a ejectFromCells celdas o más: no vuelve a tragárselo.
    let near = 0;
    forEachInCircle(w.gas, wd.x, wd.y, n.ejectFromCells - 1, (i) => (near += densityAt(w.gas, i)));
    expect(near).toBe(0);
    expect(totalGas(w.gas)).toBeGreaterThan(0);
  });

  it('el límite de Chandrasekhar va antes que la nova', () => {
    const w = world();
    const wd = whiteDwarf(w, rules.stars.chandrasekhar + 0.01);
    wd.novaFuel = rules.remnants.nova.fuel;
    updateStars(w, rules, 1000, 0.01);
    const types = drainEvents(w).map((e) => e.type);
    expect(types).toContain('supernova_ia');
    expect(types).not.toContain('nova');
  });

  it('cuenta sus novas', () => {
    const w = world();
    const wd = whiteDwarf(w);
    for (let i = 0; i < 3; i++) {
      wd.novaFuel = rules.remnants.nova.fuel;
      novaBurst(w, rules, wd);
    }
    expect(wd.novas).toBe(3);
    expect(
      drainEvents(w)
        .filter((e) => e.type === 'nova')
        .at(-1)?.count,
    ).toBe(3);
  });

  it('alcanza a sus planetas cercanos: a la vida temprana como un fogonazo, a la civilización sin cúpulas a veces la mata', () => {
    const kind = catastropheFor({ type: 'nova', year: 0 }, rules)!;
    expect(kind.id).toBe('nova');
    const host = { id: 7, x: 10, y: 10 } as Body;
    const e = { type: 'nova', id: 7, x: 10, y: 10, radiusAU: 1, year: 0 };
    const near = { distance: 0.5 } as never;
    const far = { distance: 2 } as never;
    expect(kind.reaches(e, near, host, rules)).toBe(true);
    expect(kind.reaches(e, far, host, rules)).toBe(false);
    const tribes = rules.life.stages.findIndex((s) => s.id === 'tribes');
    const space = rules.life.stages.findIndex((s) => s.id === 'space');
    const k = rules.remnants.nova.civKillChance;
    expect(kind.outcome(tribes, tribes, rules, () => k / 2)).toBe('kill');
    expect(kind.outcome(tribes, tribes, rules, () => k + 0.01)).toBe('survive');
    expect(kind.outcome(space, space, rules, () => 0)).toBe('survive');
  });
});
