// Reglas puras de la vida (sección 7 del GDD): condiciones, estabilidad, etapas y laboratorio.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import {
  CONDITIONS,
  checkAdvance,
  labElements,
  lifeConditions,
  lifeIsDue,
  lifeYears,
  maxStageIndex,
  meetsAll,
  missingElements,
  nextLabElement,
  requirementMet,
  stabilityAfter,
  stageIndex,
  type ConditionId,
  type LifeFacts,
} from '../src/rules/life';

const CHNOPS = [1, 6, 7, 8, 15, 16];

/** Un planeta como la Tierra junto a una estrella como el Sol. */
const earth: LifeFacts = {
  planetType: 'ocean',
  temperate: true,
  water: 0.3,
  elements: [...CHNOPS, 26],
  starAlive: true,
  starType: 'sunlike',
  starLifeLeftYears: 5e9,
  distanceAU: 1,
  catastrophe: false,
};

function withRules(change: (r: Rules) => void): Rules {
  const r = structuredClone(rules);
  change(r);
  return r;
}

const idx = (id: string) => stageIndex(id, rules);

describe('las cinco condiciones', () => {
  it('un planeta como la Tierra las cumple todas', () => {
    const c = lifeConditions(earth, rules);
    for (const id of CONDITIONS) expect(c[id], id).toBe(true);
    expect(meetsAll(earth, rules)).toBe(true);
  });

  const broken: Array<[ConditionId, string, Partial<LifeFacts>]> = [
    ['habitable', 'fuera de la zona templada', { temperate: false }],
    ['habitable', 'un gigante gaseoso', { planetType: 'gas_giant' }],
    ['habitable', 'un mundo de lava', { planetType: 'lava' }],
    ['water', 'sin agua', { water: 0.01 }],
    ['chnops', 'sin fósforo', { elements: [1, 6, 7, 8, 16] }],
    ['chnops', 'sin nitrógeno', { elements: [1, 6, 8, 15, 16] }],
    ['quietStar', 'estrella que muere pronto', { starLifeLeftYears: 30e6 }],
    ['quietStar', 'estrella muerta', { starAlive: false }],
    [
      'quietStar',
      'bajo los fogonazos de una enana roja',
      { starType: 'red_dwarf', distanceAU: 0.06 },
    ],
    ['noCatastrophe', 'con una supernova cerca', { catastrophe: true }],
  ];

  it.each(broken)('quitar «%s» (%s) impide la vida', (id, _desc, change) => {
    const facts = { ...earth, ...change };
    const c = lifeConditions(facts, rules);
    expect(c[id]).toBe(false);
    expect(meetsAll(facts, rules)).toBe(false);
  });

  it('un rocoso templado con agua también vale', () => {
    expect(meetsAll({ ...earth, planetType: 'rocky' }, rules)).toBe(true);
  });

  it('una enana roja grande deja vivir a un planeta fuera del radio de sus fogonazos', () => {
    const far = { ...earth, starType: 'red_dwarf', distanceAU: 0.35, starLifeLeftYears: Infinity };
    expect(rules.stars.flare.radiusAU).toBe(0.3);
    expect(meetsAll(far, rules)).toBe(true);
  });

  it('la estrella necesita minStarLifeLeftMy (1.000 millones de años) por delante', () => {
    expect(rules.life.minStarLifeLeftMy).toBe(1000);
    expect(lifeConditions({ ...earth, starLifeLeftYears: 1000e6 }, rules).quietStar).toBe(true);
    expect(lifeConditions({ ...earth, starLifeLeftYears: 999e6 }, rules).quietStar).toBe(false);
  });
});

describe('estabilidad y facilidad de la vida', () => {
  it('el contador suma mientras se cumple y vuelve a cero si falla', () => {
    expect(stabilityAfter(100, true, 50)).toBe(150);
    expect(stabilityAfter(100, false, 50)).toBe(0);
  });

  it('la vida aparece a los stableMy (500 millones de años)', () => {
    expect(rules.life.stableMy).toBe(500);
    expect(lifeIsDue(499e6, rules)).toBe(false);
    expect(lifeIsDue(500e6, rules)).toBe(true);
  });

  it('Facilidad de la vida 2 divide los tiempos entre dos; a 0 no llega nunca', () => {
    expect(lifeYears(500, rules)).toBe(500e6);
    expect(
      lifeYears(
        500,
        withRules((r) => (r.laws.lifeEase = 2)),
      ),
    ).toBe(250e6);
    expect(
      lifeYears(
        500,
        withRules((r) => (r.laws.lifeEase = 0)),
      ),
    ).toBe(Infinity);
  });
});

describe('requisitos de elementos', () => {
  const metals = rules.life.stages[idx('metals')]!.requires;
  const electronic = rules.life.stages[idx('electronic')]!.requires;

  it('Edad de los metales: cobre y estaño, o hierro', () => {
    expect(requirementMet(metals, [29, 50])).toBe(true);
    expect(requirementMet(metals, [26])).toBe(true);
    expect(requirementMet(metals, [29])).toBe(false);
    expect(missingElements(metals, [29])).toEqual([50]);
    expect(missingElements(metals, [])).toEqual([26]);
  });

  it('Electrónica: silicio, cobre, oro o plata, y algún lantánido', () => {
    expect(requirementMet(electronic, [14, 29, 47, 60])).toBe(true);
    expect(requirementMet(electronic, [14, 29, 79, 57])).toBe(true);
    expect(missingElements(electronic, [14, 29, 47])).toEqual([57]);
    expect(missingElements(electronic, [14, 47, 60])).toEqual([29]);
  });

  it('sin requisito no falta nada', () => {
    expect(requirementMet(undefined, [])).toBe(true);
    expect(missingElements(undefined, [])).toEqual([]);
  });
});

describe('paso de etapa', () => {
  const EVERYTHING = [6, 8, 13, 14, 22, 26, 29, 47, 50, 57, 78, 79, 92];

  it('las duraciones de la tabla del GDD', () => {
    const d = Object.fromEntries(rules.life.stages.map((s) => [s.id, s.durationMy]));
    expect(d).toEqual({
      microbes: 1500,
      complex: 1000,
      tribes: 200,
      metals: 50,
      industrial: 20,
      electronic: 5,
      atom: 5,
      space: 20,
      interstellar: 100,
      galactic: null,
    });
  });

  it('avanza al cumplir la duración si tiene el elemento', () => {
    const a = checkAdvance(idx('electronic'), 5e6, 0, EVERYTHING, rules);
    expect(a).toEqual({
      ready: true,
      ok: true,
      missing: [],
      needsStability: false,
      missingSystems: 0,
    });
  });

  it('antes de la duración no avanza aunque tenga los elementos', () => {
    expect(checkAdvance(idx('electronic'), 4.9e6, 0, EVERYTHING, rules).ok).toBe(false);
  });

  it('sin uranio se queda atascada en Electrónica', () => {
    const noU = EVERYTHING.filter((z) => z !== 92);
    const a = checkAdvance(idx('electronic'), 50e6, 0, noU, rules);
    expect(a.ready).toBe(true);
    expect(a.ok).toBe(false);
    expect(a.missing).toEqual([92]);
  });

  it('Interestelar pide 500 millones de años de estabilidad', () => {
    const space = idx('space');
    expect(checkAdvance(space, 20e6, 499e6, EVERYTHING, rules)).toMatchObject({
      ok: false,
      needsStability: true,
    });
    expect(checkAdvance(space, 20e6, 500e6, EVERYTHING, rules).ok).toBe(true);
  });

  it('Interestelar dura para siempre', () => {
    expect(checkAdvance(idx('interstellar'), 1e12, 1e12, EVERYTHING, rules).ok).toBe(false);
  });

  it('microbios → vida compleja necesita oxígeno', () => {
    expect(checkAdvance(0, 1500e6, 0, [8], rules).ok).toBe(true);
    expect(checkAdvance(0, 1500e6, 0, [1], rules).missing).toEqual([8]);
  });

  it('con el interruptor de civilizaciones apagado no pasa de vida compleja', () => {
    const off = withRules((r) => (r.laws.civilizations = false));
    expect(maxStageIndex(off)).toBe(idx('complex'));
    expect(checkAdvance(idx('complex'), 1e12, 0, EVERYTHING, off).ok).toBe(false);
    expect(maxStageIndex(rules)).toBe(rules.life.stages.length - 1);
  });
});

describe('elementos de laboratorio', () => {
  const none = () => false;

  it('cada laboratorio tiene su rango: 93–98, 99–106 y 107–118', () => {
    expect(labElements('lab_atom')).toEqual([93, 94, 95, 96, 97, 98]);
    expect(labElements('lab_space')).toEqual([99, 100, 101, 102, 103, 104, 105, 106]);
    expect(labElements('lab_interstellar')[0]).toBe(107);
    expect(labElements('lab_interstellar').at(-1)).toBe(118);
  });

  it('en Átomo toca el 93; antes de Átomo, nada', () => {
    expect(nextLabElement(idx('atom'), none, rules)).toBe(93);
    expect(nextLabElement(idx('electronic'), none, rules)).toBeNull();
  });

  it('va en orden y empieza por los que faltan de etapas anteriores', () => {
    const upTo = (n: number) => (z: number) => z <= n;
    expect(nextLabElement(idx('atom'), upTo(95), rules)).toBe(96);
    expect(nextLabElement(idx('atom'), upTo(98), rules)).toBeNull();
    expect(nextLabElement(idx('space'), none, rules)).toBe(93);
    expect(nextLabElement(idx('interstellar'), upTo(106), rules)).toBe(107);
    expect(nextLabElement(idx('interstellar'), upTo(118), rules)).toBeNull();
  });

  it('el laboratorio trabaja cada 10 a 50 millones de años', () => {
    expect(rules.life.lab).toEqual({ everyMyMin: 10, everyMyMax: 50 });
  });
});
