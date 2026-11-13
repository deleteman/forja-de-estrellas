// Logros de las órbitas (D): Año exprés, Año eterno, Año terrestre y Resonancia. Salen de los años
// de rules/orbit.ts con los números de rules.json; cada uno salta con su planeta y no antes.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import { countOf, stateOf } from '../src/sim/counts';
import {
  earthYearLives,
  inResonance,
  longestYearYears,
  resonantPairs,
  shortestYearDays,
} from '../src/sim/orbitCounts';
import { addStar, createWorld, type World } from '../src/sim/state';
import type { Planet } from '../src/sim/planets';

const defs = achievementsJson as unknown as AchievementDef[];
const ORBIT_IDS = ['anio_expres', 'anio_eterno', 'anio_terrestre', 'resonancia'];

/** Un universo con una estrella de `mass` soles y planetas a esas distancias (con vida o no). */
function system(mass: number, planets: Array<[number, boolean?]>): World {
  const w = createWorld(rules, 2);
  const star = addStar(w, { mass, x: 10, y: 10 }, rules);
  planets.forEach(([distance, life], i) => {
    w.planets.push({
      id: i + 1,
      hostId: star.id,
      distance,
      angle: 0,
      life: life ? { stage: 0 } : null,
    } as unknown as Planet);
  });
  return w;
}

/** Los logros de órbitas que salen en ese universo. */
function unlocked(w: World): string[] {
  const t = new AchievementTracker(
    defs.filter((d) => ORBIT_IDS.includes(d.id)),
    { count: (n) => countOf(w, n, rules), state: (n) => stateOf(w, n, undefined, rules) },
  );
  return t.check(w.year).map((u) => u.def.id);
}

describe('logros de las órbitas', () => {
  it('están en Arquitecto de mundos, con pista y lección', () => {
    for (const id of ORBIT_IDS) {
      const d = defs.find((x) => x.id === id)!;
      expect(d.category, id).toBe('D');
      expect(d.hint.length, id).toBeGreaterThan(10);
      expect(d.lesson.length, id).toBeGreaterThan(10);
    }
  });

  it('sin planetas no sale ninguno', () => {
    const w = createWorld(rules, 1);
    expect(shortestYearDays(w, rules)).toBe(Infinity);
    expect(longestYearYears(w, rules)).toBe(0);
    expect(unlocked(w)).toEqual([]);
  });

  it('Año exprés: un planeta a 0,03 UA de una enana roja da la vuelta en días', () => {
    const w = system(0.3, [[0.03]]);
    expect(shortestYearDays(w, rules)).toBeLessThan(7);
    expect(unlocked(w)).toContain('anio_expres');
    // Mercurio (88 días) no llega.
    expect(unlocked(system(1, [[0.39]]))).not.toContain('anio_expres');
  });

  it('Año eterno: más de mil años de año; Neptuno (165) no llega', () => {
    expect(unlocked(system(1, [[30]]))).not.toContain('anio_eterno');
    const far = system(10, [[400]]);
    expect(longestYearYears(far, rules)).toBeGreaterThan(1000);
    expect(unlocked(far)).toContain('anio_eterno');
  });

  it('Año terrestre: vida a 1 UA de un sol; sin vida, o con un año distinto, no', () => {
    expect(earthYearLives(system(1, [[1, true]]), rules)).toBe(1);
    expect(unlocked(system(1, [[1, true]]))).toContain('anio_terrestre');
    expect(unlocked(system(1, [[1, false]]))).not.toContain('anio_terrestre');
    // Marte: 687 días.
    expect(unlocked(system(1, [[1.52, true]]))).not.toContain('anio_terrestre');
    // A 1 UA de una enana roja el año es mucho más largo.
    expect(unlocked(system(0.3, [[1, true]]))).not.toContain('anio_terrestre');
  });

  it('Resonancia: 2 a 1 o 3 a 2 entre planetas de la misma estrella', () => {
    expect(inResonance(1, 2, rules)).toBe(true);
    expect(inResonance(3, 2, rules)).toBe(true);
    expect(inResonance(1, 2.2, rules)).toBe(false);
    // Distancias de 1 y 2^(2/3) ≈ 1,587 UA: años de 1 y 2.
    const w = system(1, [[1], [Math.pow(2, 2 / 3)]]);
    expect(resonantPairs(w, rules)).toBe(1);
    expect(unlocked(w)).toContain('resonancia');
    expect(unlocked(system(1, [[1], [1.8]]))).not.toContain('resonancia');
  });

  it('dos planetas de estrellas distintas no hacen resonancia', () => {
    const w = system(1, [[1]]);
    const other = addStar(w, { mass: 1, x: 40, y: 30 }, rules);
    w.planets.push({ id: 9, hostId: other.id, distance: Math.pow(2, 2 / 3), angle: 0 } as Planet);
    expect(resonantPairs(w, rules)).toBe(0);
  });
});
