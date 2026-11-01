// Azar de la formación de sistemas, datos de la estrella en la vista de sistema y casillas de
// elementos de la ficha de planeta.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { measureText } from '../src/render/font';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import {
  formationClass,
  initialMoons,
  initialRings,
  jitterBars,
  jitterCount,
  systemScale,
  BAR_KEYS,
  type Bars,
} from '../src/rules/planets';
import { starInfoLines, starKindLabel } from '../src/render/screens/systemView';
import { elementGrid, elementRows, elementTip } from '../src/render/ui/planetSheet';
import { formatAgeShort } from '../src/render/format';
import { formPlanets } from '../src/sim/planets';
import { addStar, createWorld } from '../src/sim/world';

const f = rules.planets.formation;

describe('reglas de formación', () => {
  it('el sistema se estira entre scaleMin y scaleMax', () => {
    expect(systemScale(0, rules)).toBeCloseTo(f.scaleMin);
    expect(systemScale(1, rules)).toBeCloseTo(f.scaleMax);
  });

  it('el número de planetas varía ± countJitter, entre 1 y maxCount', () => {
    expect(jitterCount(4, 0.5, rules)).toBe(4);
    expect(jitterCount(4, 0, rules)).toBe(4 - f.countJitter);
    expect(jitterCount(4, 1, rules)).toBe(4 + f.countJitter);
    expect(jitterCount(1, 0, rules)).toBe(1);
    expect(jitterCount(rules.planets.maxCount, 1, rules)).toBe(rules.planets.maxCount);
    expect(jitterCount(0, 1, rules)).toBe(0);
  });

  it('júpiter caliente y rocoso helado según sus probabilidades', () => {
    expect(formationClass('rocky', true, f.hotGiantChance / 2, rules)).toBe('giant');
    expect(formationClass('rocky', false, 0, rules)).toBe('rocky');
    expect(formationClass('rocky', true, f.hotGiantChance, rules)).toBe('rocky');
    expect(formationClass('giant', true, f.rockyBeyondIceChance / 2, rules)).toBe('rocky');
    expect(formationClass('giant', true, f.rockyBeyondIceChance, rules)).toBe('giant');
  });

  it('las barras varían ± barJitter y siguen sumando 1', () => {
    const bars: Bars = { iron: 0.2, rock: 0.2, water: 0.2, gases: 0.2, carbon: 0.2 };
    expect(jitterBars(bars, [0.5, 0.5, 0.5, 0.5, 0.5], rules)).toEqual(bars);
    const out = jitterBars(bars, [1, 0, 0.5, 0.5, 0.5], rules);
    expect(BAR_KEYS.reduce((s, k) => s + out[k], 0)).toBeCloseTo(1);
    expect(out.iron / out.water).toBeCloseTo(1 + f.barJitter);
    expect(out.rock / out.water).toBeCloseTo(1 - f.barJitter);
  });

  it('lunas de 0 a moons[clase]; anillos con rings[clase]', () => {
    expect(initialMoons('giant', 0, rules)).toBe(0);
    expect(initialMoons('giant', 0.9999, rules)).toBe(f.moons.giant);
    expect(initialMoons('rocky', 0.9999, rules)).toBe(f.moons.rocky);
    expect(initialRings('giant', f.rings.giant / 2, rules)).toBe(true);
    expect(initialRings('giant', f.rings.giant, rules)).toBe(false);
  });

  it('cien sistemas no salen todos iguales', () => {
    const comp = new Array(COMPOSITION_LENGTH).fill(0);
    comp[0] = 0.7;
    comp[1] = 0.24;
    comp[3] = 0.03;
    comp[4] = 0.03;
    const shapes = new Set<string>();
    let moons = 0;
    let rings = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const world = createWorld(rules, seed);
      const star = addStar(world, { mass: 1, x: 40, y: 30, composition: comp }, rules);
      const ps = formPlanets(world, rules, star, 8);
      const count = (t: string) => ps.filter((p) => p.type === t).length;
      shapes.add(`${count('gas_giant')}/${count('ice_giant')}`);
      moons += ps.reduce((s, p) => s + p.moons, 0);
      rings += ps.filter((p) => p.rings).length;
    }
    expect(shapes.size).toBeGreaterThan(4);
    expect(moons).toBeGreaterThan(0);
    expect(rings).toBeGreaterThan(0);
  });
});

describe('datos de la estrella en la vista de sistema', () => {
  it('la edad corta cabe en la columna', () => {
    expect(formatAgeShort(60_000)).toBe('60.000 años');
    expect(formatAgeShort(3e9)).toBe('3.000 M años');
    expect(formatAgeShort(2.5e6)).toBe('2,5 M años');
  });

  it('tipo, masa, edad y lo próximo que le pasa', () => {
    const world = createWorld(rules);
    const sun = addStar(world, { mass: 1, x: 40, y: 30 }, rules);
    const lines = starInfoLines(sun, rules);
    expect(lines[0]).toBe(starKindLabel(sun));
    expect(lines[2]).toMatch(/^Edad /);
    expect(lines.length).toBeGreaterThan(3);
    for (const line of lines.slice(1)) expect(measureText(line)).toBeLessThanOrEqual(78);
    sun.phase = 'red_giant';
    expect(starInfoLines(sun, rules)[0]).not.toBe(lines[0]);
  });
});

describe('casillas de elementos de la ficha', () => {
  it('se reparten en filas y la última dice cuántos no caben', () => {
    const zs = Array.from({ length: 25 }, (_, i) => i + 1);
    const perRow = Math.floor(120 / 12);
    expect(elementRows(25, 120)).toBe(3);
    const all = elementGrid(zs, 120, 3);
    expect(all).toHaveLength(25);
    expect(all[perRow]).toMatchObject({ z: perRow + 1, col: 0, row: 1 });
    const cut = elementGrid(zs, 120, 2);
    expect(cut).toHaveLength(perRow * 2);
    expect(cut.at(-1)).toMatchObject({ z: null, symbol: `+${25 - perRow * 2 + 1}` });
  });

  it('el globo dice símbolo, nombre y número', () => {
    expect(elementTip(26)).toMatch(/^Fe · .+ \(26\)$/);
  });
});
