// Polvo de estrellas: cuánto quita cada ley, el redondeo, la categoría G, el tracker y la pantalla.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import { SLIDERS, SWITCHES, copyLaws, type Laws } from '../src/rules/laws';
import { dustFactor, dustFor, lawDustCut } from '../src/rules/stardust';
import { dustCutText } from '../src/render/screens/lawsScreen';

const normal = rules.laws;
const laws = (change: Partial<Laws>): Laws => ({ ...copyLaws(normal), ...change });
const weight = (id: string) => rules.stardust.laws[id]!.weight;

describe('porcentaje de polvo según las leyes', () => {
  it('con las leyes normales es el 100 %', () => {
    expect(dustFactor(normal, normal, rules)).toBe(1);
  });

  it('la facilidad de la vida al máximo quita todo su peso; a medias, la mitad', () => {
    const max = rules.lawLimits.lifeEase!.max;
    expect(dustFactor(laws({ lifeEase: max }), normal, rules)).toBeCloseTo(1 - weight('lifeEase'));
    const half = (max + normal.lifeEase) / 2;
    expect(dustFactor(laws({ lifeEase: half }), normal, rules)).toBeCloseTo(
      1 - weight('lifeEase') / 2,
    );
  });

  it('hacia el lado difícil no quita ni da', () => {
    expect(dustFactor(laws({ lifeEase: 0.5, starPace: 0.5 }), normal, rules)).toBe(1);
    expect(dustFactor(laws({ chaos: true }), normal, rules)).toBe(1);
  });

  it('apagar las supernovas peligrosas quita su peso', () => {
    const f = dustFactor(laws({ dangerousSupernovae: false }), normal, rules);
    expect(f).toBeCloseTo(1 - weight('dangerousSupernovae'));
  });

  it('todo en fácil se queda en el mínimo', () => {
    const easy = laws({
      lifeEase: 2,
      initialMetallicity: 1,
      starPace: 3,
      gravity: 2,
      fusion: 2,
      dangerousSupernovae: false,
    });
    expect(dustFactor(easy, normal, rules)).toBe(rules.stardust.min);
  });

  it('las leyes de stardust existen y su lado fácil encaja con su tipo', () => {
    const sliders = SLIDERS.map((s) => s.id as string);
    const switches = SWITCHES.map((s) => s.id as string);
    expect(rules.stardust.min).toBeGreaterThan(0);
    expect(rules.stardust.min).toBeLessThanOrEqual(1);
    for (const [id, def] of Object.entries(rules.stardust.laws)) {
      expect(def.weight, id).toBeGreaterThanOrEqual(0);
      expect(def.weight, id).toBeLessThanOrEqual(1);
      if (sliders.includes(id)) expect(['up', 'down'], id).toContain(def.easy);
      else if (switches.includes(id)) expect(['on', 'off'], id).toContain(def.easy);
      else throw new Error(`ley desconocida en stardust: ${id}`);
    }
  });
});

describe('polvo de un logro', () => {
  it('redondea hacia arriba y nunca da menos de 1', () => {
    expect(dustFor(3, 1, 'B')).toBe(3);
    expect(dustFor(3, 0.6, 'B')).toBe(2);
    expect(dustFor(2, 0.5, 'B')).toBe(1);
    expect(dustFor(1, 0.25, 'E')).toBe(1);
  });

  it('la categoría G da siempre su polvo entero', () => {
    expect(dustFor(3, 0.25, 'G')).toBe(3);
  });
});

describe('el tracker apunta el polvo de cada logro', () => {
  const defs = achievementsJson as AchievementDef[];
  const bum = defs.find((d) => d.id === 'bum')!;
  const event = { type: 'supernova', year: 5, x: 1, y: 1 };

  it('con las leyes fáciles al conseguirlo, da menos', () => {
    const t = new AchievementTracker([bum], {
      count: () => 0,
      state: () => 0,
      dustFactor: () => 0.5,
    });
    const [u] = t.onEvent(event);
    expect(u?.dust).toBe(dustFor(bum.points, 0.5, bum.category));
    expect(t.dustEarned).toBe(u!.dust);
  });

  it('se guarda, y una partida de antes del polvo recibe los puntos enteros', () => {
    const t = new AchievementTracker([bum], {
      count: () => 0,
      state: () => 0,
      dustFactor: () => 0.5,
    });
    t.onEvent(event);
    const again = new AchievementTracker([bum], { count: () => 0, state: () => 0 });
    again.restore(t.toState());
    expect(again.dustEarned).toBe(t.dustEarned);
    const old = new AchievementTracker([bum], { count: () => 0, state: () => 0 });
    old.restore({ unlocked: [{ id: 'bum', year: 5, altered: false }], seen: [], years: {} });
    expect(old.dustEarned).toBe(bum.points);
  });
});

describe('pantalla de leyes', () => {
  it('cada ley dice cuánto polvo quita, y nada si no quita', () => {
    expect(dustCutText('lifeEase', laws({ lifeEase: 2 }), normal, rules)).toBe(
      `-${Math.round(weight('lifeEase') * 100)} %`,
    );
    expect(dustCutText('lifeEase', normal, normal, rules)).toBe('');
    expect(dustCutText('chaos', laws({ chaos: true }), normal, rules)).toBe('');
    expect(lawDustCut('mapSize', laws({ mapSize: 2 }), normal, rules)).toBe(0);
  });
});
