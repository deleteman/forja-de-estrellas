import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { CARBON, COMPOSITION_LENGTH, IRON } from '../src/rules/groups';
import { ejectaComposition, factory, factoryShares } from '../src/rules/nucleosynthesis';
import {
  barsFromComposition,
  equilibriumTemp,
  habitableZone,
  iceLineAU,
  isTemperate,
  luminosityForMass,
  luminosityForPhase,
  orbitSlots,
  planetClassAt,
  planetCount,
  planetTemp,
  presentGroups,
  type Bars,
  type PlanetClass,
  type PlanetFacts,
} from '../src/rules/planets';
import { classifyPlanet, PLANET_TYPES } from '../src/rules/planetTypes/registry';
import planetsJson from '../data/planets.json';

/** Un rocoso como la Tierra: roca, hierro y bastante agua. */
const earthBars: Bars = { iron: 0.3, rock: 0.45, water: 0.2, gases: 0.01, carbon: 0.04 };
const jupiterBars: Bars = { iron: 0.01, rock: 0.02, water: 0.02, gases: 0.94, carbon: 0.01 };

function facts(
  mass: number,
  distanceAU: number,
  opts: { cls?: PlanetClass; phase?: string; phaseYears?: number; bars?: Bars; heat?: number } = {},
): PlanetFacts {
  const cls = opts.cls ?? planetClassAt(distanceAU, luminosityForMass(mass, rules), mass, rules);
  return {
    cls,
    distanceAU,
    luminosity: luminosityForPhase(opts.phase ?? 'main_sequence', mass, rules, opts.phaseYears),
    baseLuminosity: luminosityForMass(mass, rules),
    heat: opts.heat ?? 0,
    bars: opts.bars ?? (cls === 'giant' ? jupiterBars : earthBars),
  };
}

describe('brillo, zonas y temperatura', () => {
  it('el brillo es M ^ 3,5', () => {
    expect(luminosityForMass(1, rules)).toBe(1);
    expect(luminosityForMass(2, rules)).toBeCloseTo(Math.pow(2, 3.5), 6);
    expect(luminosityForMass(0.2, rules)).toBeCloseTo(0.00358, 4);
  });

  it('la zona templada del Sol está a 1 UA, la de una enana roja a 0,06 y la de una gigante azul a 56', () => {
    const [i1, o1] = habitableZone(1, rules);
    expect(i1).toBeCloseTo(0.95, 6);
    expect(o1).toBeCloseTo(1.4, 6);
    const center = (m: number) => Math.sqrt(luminosityForMass(m, rules));
    expect(center(0.2)).toBeCloseTo(0.06, 2);
    expect(center(10)).toBeCloseTo(56.2, 1);
  });

  it('la línea de hielo está a iceLine × √L', () => {
    expect(iceLineAU(1, rules)).toBeCloseTo(2.7, 6);
    expect(iceLineAU(100, rules)).toBeCloseTo(27, 6);
  });

  it('T = 278 × L^0,25 / √d', () => {
    expect(equilibriumTemp(1, 1, rules)).toBeCloseTo(278, 6);
    expect(equilibriumTemp(16, 4, rules)).toBeCloseTo(278, 6);
    expect(equilibriumTemp(1, 0.39, rules)).toBeCloseTo(445, 0);
  });

  it('la franja templada en kelvin equivale a la zona en distancia', () => {
    const [inner, outer] = habitableZone(1, rules);
    expect(isTemperate(equilibriumTemp(1, inner, rules), rules)).toBe(true);
    expect(isTemperate(equilibriumTemp(1, outer, rules), rules)).toBe(true);
    expect(isTemperate(equilibriumTemp(1, inner * 0.95, rules), rules)).toBe(false);
    expect(isTemperate(equilibriumTemp(1, outer * 1.05, rules), rules)).toBe(false);
  });

  it('la gigante roja multiplica el brillo por redGiantBrightness y la enana blanca casi no brilla', () => {
    expect(luminosityForPhase('red_giant', 1, rules)).toBe(rules.planets.redGiantBrightness);
    expect(luminosityForPhase('white_dwarf', 1, rules)).toBe(
      rules.remnants.whiteDwarfCooling.startL,
    );
    expect(luminosityForPhase('black_hole', 10, rules)).toBe(rules.planets.remnantLuminosity);
  });

  it('cada escalón de calor suma heatStepK kelvin', () => {
    const base = planetTemp(facts(1, 1), rules);
    expect(planetTemp(facts(1, 1, { heat: 2 }), rules)).toBeCloseTo(
      base + 2 * rules.planets.heatStepK,
      6,
    );
    expect(planetTemp(facts(1, 1, { heat: -100 }), rules)).toBe(0);
  });
});

describe('tipo de planeta en los seis casos del plan', () => {
  it('la Tierra: 1 UA de un sol, 278 K y oceánica', () => {
    const f = facts(1, 1);
    expect(planetTemp(f, rules)).toBeCloseTo(278, 0);
    expect(classifyPlanet(f, rules)).toBe('ocean');
  });

  it('Mercurio: 0,39 UA, demasiado cerca, mundo de lava', () => {
    const f = facts(1, 0.39);
    expect(planetTemp(f, rules)).toBeGreaterThan(rules.planets.lavaK);
    expect(classifyPlanet(f, rules)).toBe('lava');
  });

  it('Júpiter: 5,2 UA, fuera de la línea de hielo, gigante gaseoso', () => {
    const f = facts(1, 5.2);
    expect(f.cls).toBe('giant');
    expect(planetTemp(f, rules)).toBeCloseTo(122, 0);
    expect(classifyPlanet(f, rules)).toBe('gas_giant');
  });

  it('enana roja de 0,2 soles con un planeta a 0,06 UA: templado y oceánico', () => {
    const f = facts(0.2, 0.06);
    expect(f.cls).toBe('rocky');
    expect(isTemperate(planetTemp(f, rules), rules)).toBe(true);
    expect(classifyPlanet(f, rules)).toBe('ocean');
  });

  it('gigante azul de 10 soles con un planeta a 56 UA: rocoso, templado y oceánico', () => {
    const f = facts(10, 56);
    expect(f.cls).toBe('rocky');
    expect(planetTemp(f, rules)).toBeCloseTo(278, -1);
    expect(classifyPlanet(f, rules)).toBe('ocean');
  });

  it('una bola de nieve se deshiela cuando su estrella se hincha en gigante roja', () => {
    const before = facts(1, 2.2, { cls: 'rocky' });
    expect(classifyPlanet(before, rules)).toBe('snowball');
    const after = facts(1, 2.2, { cls: 'rocky', phase: 'red_giant' });
    expect(classifyPlanet(after, rules)).not.toBe('snowball');
  });
});

describe('más tipos', () => {
  it('muy lejos, el gigante es helado', () => {
    const far = rules.planets.iceGiantFactor * rules.planets.iceLine * 1.1;
    expect(classifyPlanet(facts(1, far, { cls: 'giant' }), rules)).toBe('ice_giant');
  });

  it('el gigante sigue siendo de gas o de hielo aunque la estrella se hinche', () => {
    expect(classifyPlanet(facts(1, 5.2, { cls: 'giant', phase: 'red_giant' }), rules)).toBe(
      'gas_giant',
    );
  });

  it('mucho hierro y poca roca es un planeta de hierro', () => {
    const bars = { iron: 0.7, rock: 0.2, water: 0.08, gases: 0.01, carbon: 0.01 };
    expect(classifyPlanet(facts(1, 1, { cls: 'rocky', bars }), rules)).toBe('iron');
  });

  it('más carbono que oxígeno es un planeta de carbono', () => {
    const bars = { iron: 0.2, rock: 0.3, water: 0.1, gases: 0.0, carbon: 0.4 };
    expect(classifyPlanet(facts(1, 1, { cls: 'rocky', bars }), rules)).toBe('carbon');
  });

  it('templado pero seco es rocoso; un cometa de agua lo haría oceánico', () => {
    const dry = { iron: 0.3, rock: 0.65, water: 0.02, gases: 0.01, carbon: 0.01 };
    expect(classifyPlanet(facts(1, 1, { cls: 'rocky', bars: dry }), rules)).toBe('rocky');
  });

  it('calentar varios escalones convierte la Tierra en lava y enfriar en bola de nieve', () => {
    expect(classifyPlanet(facts(1, 1, { heat: 4 }), rules)).toBe('lava');
    expect(classifyPlanet(facts(1, 1, { heat: -3 }), rules)).toBe('snowball');
  });

  it('la enana blanca fría deja todo rocoso congelado', () => {
    const cold = rules.remnants.whiteDwarfCooling.coolMy * 1e6;
    const f = facts(1, 1, { cls: 'rocky', phase: 'white_dwarf', phaseYears: cold });
    expect(classifyPlanet(f, rules)).toBe('snowball');
  });

  it('cada tipo de la tabla tiene nombre y color en data/planets.json', () => {
    const types = planetsJson.types as Record<string, { label: string; color: string }>;
    for (const t of PLANET_TYPES) {
      expect(types[t.id]?.label, t.id).toBeTruthy();
      expect(types[t.id]?.color, t.id).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe('cuántos planetas y dónde', () => {
  it('sin metales no hay planetas; por debajo del 1 % tampoco', () => {
    expect(planetCount(0, 1, rules)).toBe(0);
    expect(planetCount(rules.planets.minMetallicity * 0.99, 1, rules)).toBe(0);
  });

  it('crece con la metalicidad hasta maxCount', () => {
    const p = rules.planets;
    const counts = [0.01, 0.02, 0.03, 0.04, 0.2].map((z) => planetCount(z, 1, rules));
    for (let i = 1; i < counts.length; i++)
      expect(counts[i]).toBeGreaterThanOrEqual(counts[i - 1]!);
    expect(planetCount(p.minMetallicity, 1, rules)).toBe(
      Math.round((p.maxCount * p.minMetallicity) / p.fullMetallicity),
    );
    expect(planetCount(p.fullMetallicity, 1, rules)).toBe(p.maxCount);
    expect(planetCount(1, 50, rules)).toBe(p.maxCount);
  });

  it('las estrellas pequeñas tienen menos planetas, pero al menos uno', () => {
    const z = rules.planets.fullMetallicity;
    expect(planetCount(z, 0.25, rules)).toBe(
      Math.round(rules.planets.maxCount * Math.pow(0.25, rules.planets.countMassExponent)),
    );
    expect(planetCount(rules.planets.minMetallicity, 0.1, rules)).toBe(1);
  });

  it('las órbitas van de 0,3 a 30 UA en progresión geométrica, escaladas por √L', () => {
    const slots = orbitSlots(1, rules);
    expect(slots).toHaveLength(rules.planets.maxCount);
    expect(slots[0]).toBeCloseTo(0.3, 6);
    expect(slots.at(-1)).toBeCloseTo(30, 6);
    const ratio = slots[1]! / slots[0]!;
    for (let i = 2; i < slots.length; i++) expect(slots[i]! / slots[i - 1]!).toBeCloseTo(ratio, 6);
    expect(orbitSlots(100, rules)[0]).toBeCloseTo(3, 6);
  });

  it('fuera de la línea de hielo salen gigantes solo si la estrella tiene gas de sobra', () => {
    expect(planetClassAt(1, 1, 1, rules)).toBe('rocky');
    expect(planetClassAt(5, 1, 1, rules)).toBe('giant');
    expect(planetClassAt(5, 1, rules.planets.giantMinMass * 0.9, rules)).toBe('rocky');
  });
});

describe('composición de los planetas', () => {
  function comp(values: Partial<Record<number, number>>): number[] {
    const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
    for (const [k, v] of Object.entries(values)) c[Number(k)] = v ?? 0;
    return c;
  }

  it('las barras salen del gas y suman 1; un rocoso casi no retiene gases', () => {
    const c = comp({ 0: 70, 1: 25, 3: 1, 4: 3, [CARBON]: 0.25, [IRON]: 1 });
    const rocky = barsFromComposition(c, 'rocky', rules);
    const giant = barsFromComposition(c, 'giant', rules);
    const sum = (b: Bars) => b.iron + b.rock + b.water + b.gases + b.carbon;
    expect(sum(rocky)).toBeCloseTo(1, 6);
    expect(sum(giant)).toBeCloseTo(1, 6);
    expect(rocky.gases).toBeLessThan(0.1);
    expect(giant.gases).toBeGreaterThan(0.9);
    expect(rocky.rock / rocky.iron).toBeCloseTo(2, 6);
    expect(rocky.water / rocky.carbon).toBeCloseTo(3, 6);
  });

  it('el gas de una supernova Ia da un planeta de hierro', () => {
    const f = factory(rules, 'supernova_ia');
    const gas = ejectaComposition(comp({ 0: 75, 1: 25 }), 100, f.yields, 1, factoryShares(f));
    const bars = barsFromComposition(gas, 'rocky', rules);
    expect(classifyPlanet(facts(1, 1, { cls: 'rocky', bars }), rules)).toBe('iron');
  });

  it('el gas de una supernova normal da roca con agua, no hierro ni carbono', () => {
    const f = factory(rules, 'supernova');
    const gas = ejectaComposition(comp({ 0: 75, 1: 25 }), 100, f.yields, 1, factoryShares(f));
    const bars = barsFromComposition(gas, 'rocky', rules);
    expect(classifyPlanet(facts(1, 1, { cls: 'rocky', bars }), rules)).toBe('ocean');
  });

  it('las marcas de carbono y hierro se heredan en proporción y crecen con lo fabricado', () => {
    const f = factory(rules, 'planetary_nebula');
    const star = comp({ 0: 60, 1: 30, 3: 10, [CARBON]: 5 });
    const out = ejectaComposition(star, 50, f.yields, 2, factoryShares(f));
    const madeCno = 50 * (f.yields.cno ?? 0);
    expect(out[CARBON]).toBeCloseTo(2.5 + madeCno * (f.carbonShare ?? 0), 6);
    expect(out[IRON]).toBe(0);
  });

  it('los grupos presentes descartan las trazas', () => {
    const c = comp({ 0: 70, 1: 25, 4: 5, 6: 0.0001 });
    expect(presentGroups(c, rules)).toEqual([0, 1, 4]);
  });
});
