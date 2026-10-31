// Reglas puras de las civilizaciones: habilidades por etapa, guerras, Plaga, rayo gamma y fogonazos.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import {
  favorite,
  flareChance,
  hasAbility,
  plagueLoss,
  rayReaches,
  resolveWar,
} from '../src/rules/civs';
import { stageIndex } from '../src/rules/life';

const idx = (id: string) => stageIndex(id, rules);

function withRules(change: (r: Rules) => void): Rules {
  const r = structuredClone(rules);
  change(r);
  return r;
}

describe('habilidades por etapa', () => {
  it('detecta vecinas desde Electrónica, coloniza desde Espacial, reclama desde Interestelar', () => {
    expect(hasAbility(idx('industrial'), 'detect', rules)).toBe(false);
    expect(hasAbility(idx('electronic'), 'detect', rules)).toBe(true);
    expect(hasAbility(idx('atom'), 'colonize', rules)).toBe(false);
    expect(hasAbility(idx('space'), 'colonize', rules)).toBe(true);
    expect(hasAbility(idx('space'), 'claim', rules)).toBe(false);
    expect(hasAbility(idx('interstellar'), 'claim', rules)).toBe(true);
  });

  it('sobrevive a una supernova cercana desde Espacial', () => {
    expect(hasAbility(idx('atom'), 'surviveSupernova', rules)).toBe(false);
    expect(hasAbility(idx('space'), 'surviveSupernova', rules)).toBe(true);
    expect(hasAbility(idx('interstellar'), 'surviveSupernova', rules)).toBe(true);
  });
});

describe('guerras', () => {
  it('la favorita es la de etapa más alta; si empatan, la de más sistemas; si no, la defensora', () => {
    expect(favorite({ stage: 8, systems: 1 }, { stage: 7, systems: 9 })).toBe('a');
    expect(favorite({ stage: 7, systems: 1 }, { stage: 7, systems: 3 })).toBe('b');
    expect(favorite({ stage: 7, systems: 4 }, { stage: 7, systems: 3 })).toBe('a');
    expect(favorite({ stage: 7, systems: 3 }, { stage: 7, systems: 3 })).toBe('b');
  });

  it('un 20 % de sorpresa: con la tirada por debajo gana la otra', () => {
    expect(rules.life.war.surprise).toBe(0.2);
    const a = { stage: 8, systems: 5 };
    const b = { stage: 8, systems: 1 };
    expect(resolveWar(a, b, 0.2, rules)).toBe('a');
    expect(resolveWar(a, b, 0.99, rules)).toBe('a');
    expect(resolveWar(a, b, 0.19, rules)).toBe('b');
    expect(resolveWar(a, b, 0, rules)).toBe('b');
  });

  it('la misma tirada da siempre el mismo resultado', () => {
    const a = { stage: 7, systems: 2 };
    const b = { stage: 8, systems: 1 };
    expect(resolveWar(a, b, 0.5, rules)).toBe(resolveWar(a, b, 0.5, rules));
  });

  it('las vecinas se alían la mitad de las veces', () => {
    expect(rules.life.war.allianceChance).toBe(0.5);
  });
});

describe('Plaga', () => {
  it('quita la mitad de los sistemas, hacia abajo', () => {
    expect(plagueLoss(10, rules)).toBe(5);
    expect(plagueLoss(5, rules)).toBe(2);
    expect(plagueLoss(1, rules)).toBe(0);
    expect(
      plagueLoss(
        10,
        withRules((r) => (r.life.plague.systemsLost = 0.3)),
      ),
    ).toBe(3);
  });
});

describe('rayo gamma', () => {
  it('alcanza lo que está en su línea, hacia delante y a menos de widthCells', () => {
    expect(rules.life.grb.widthCells).toBe(1.5);
    expect(rayReaches(0, 0, 1, 0, 40, 0, rules)).toBe(true);
    expect(rayReaches(0, 0, 1, 0, 40, 1.4, rules)).toBe(true);
    expect(rayReaches(0, 0, 1, 0, 40, 1.6, rules)).toBe(false);
    expect(rayReaches(0, 0, 1, 0, -5, 0, rules)).toBe(false);
  });

  it('no pasa de lengthCells y la dirección no tiene que ser unitaria', () => {
    const len = rules.life.grb.lengthCells;
    expect(rayReaches(0, 0, 3, 4, 30, 40, rules)).toBe(true);
    expect(rayReaches(0, 0, 1, 0, len + 1, 0, rules)).toBe(false);
    expect(rayReaches(0, 0, 0, 0, 1, 0, rules)).toBe(false);
  });
});

describe('fogonazos', () => {
  it('uno de media cada 125 millones de años (entre 50 y 200)', () => {
    expect(rules.stars.flare).toMatchObject({ everyMyMin: 50, everyMyMax: 200, radiusAU: 0.3 });
    expect(flareChance(125e6, rules)).toBe(1);
    expect(flareChance(12.5e6, rules)).toBeCloseTo(0.1, 10);
    expect(flareChance(1e12, rules)).toBe(1);
  });
});
