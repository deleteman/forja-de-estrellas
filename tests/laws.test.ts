// Leyes del universo (fase 6): cada ley cambia la regla que debe, se cambian en caliente,
// se guardan con la partida y marcan los logros con asterisco.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import {
  SLIDERS,
  SWITCHES,
  alteredLaws,
  clampLaw,
  copyLaws,
  initialSources,
  isMapSize,
  lawsAltered,
  mapSizeFor,
  paintMix,
  withLaws,
  type Laws,
} from '../src/rules/laws';
import { ignitionMass, lifetimeMy, remnantForMass, starTypeFor } from '../src/rules/stars';
import { luminosityForMass } from '../src/rules/planets';
import { lifeYears, maxStageIndex } from '../src/rules/life';
import { GROUP_COUNT } from '../src/rules/groups';
import { protostarOutcome } from '../src/sim/protostar';
import { discoverInitialElements, setSliderLaw, toggleSwitchLaw } from '../src/sim/laws';
import { addStar, createWorld } from '../src/sim/world';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { SAVE_VERSION, deserialize, serialize } from '../src/save/serialize';

/** Reglas con algunas leyes cambiadas (sin tocar las de rules.json). */
function lawRules(patch: Partial<Laws>): ReturnType<typeof withLaws> {
  return withLaws(rules, { ...copyLaws(rules.laws), ...patch });
}

/** Un mundo y sus reglas, que comparten el objeto de leyes como en el juego. */
function game(patch: Partial<Laws> = {}) {
  const world = createWorld(lawRules(patch), 7);
  return { world, r: withLaws(rules, world.laws, world.gas) };
}

describe('gravedad', () => {
  it('al doble, la ignición baja a 0,04 soles', () => {
    expect(ignitionMass(lawRules({ gravity: 2 }))).toBeCloseTo(0.04, 10);
  });

  it('al doble, una estrella de 0,05 soles se enciende (y con la normal es enana marrón)', () => {
    expect(protostarOutcome(0.05, rules)).toBe('brown_dwarf');
    expect(starTypeFor(0.05, rules)).toBe('brown_dwarf');
    const g2 = lawRules({ gravity: 2 });
    expect(protostarOutcome(0.05, g2)).toBe('star');
    expect(starTypeFor(0.05, g2)).toBe('red_dwarf');
  });

  it('al doble, las estrellas viven la mitad', () => {
    expect(lifetimeMy(1, lawRules({ gravity: 2 }))).toBeCloseTo(lifetimeMy(1, rules) / 2, 6);
  });

  it('a la mitad, una estrella de 9 soles se comporta como una de 4,5 (enana blanca)', () => {
    expect(remnantForMass(9, rules)).toBe('neutron_star');
    expect(remnantForMass(9, lawRules({ gravity: 0.5 }))).toBe('white_dwarf');
  });
});

describe('fuerza de la fusión', () => {
  it('a cero nada se enciende', () => {
    const f0 = lawRules({ fusion: 0 });
    expect(ignitionMass(f0)).toBe(Infinity);
    expect(protostarOutcome(5, f0)).toBe('brown_dwarf');
    expect(starTypeFor(5, f0)).toBe('brown_dwarf');
  });

  it('a 2 las estrellas brillan el doble', () => {
    expect(luminosityForMass(1, lawRules({ fusion: 2 }))).toBeCloseTo(
      2 * luminosityForMass(1, rules),
      10,
    );
  });
});

describe('ritmo de las estrellas', () => {
  it('a 3 las estrellas viven un tercio', () => {
    expect(lifetimeMy(2, lawRules({ starPace: 3 }))).toBeCloseTo(lifetimeMy(2, rules) / 3, 6);
  });
});

describe('facilidad de la vida', () => {
  it('a 2 las etapas tardan la mitad y a 0 no llegan nunca', () => {
    expect(lifeYears(100, lawRules({ lifeEase: 2 }))).toBe(lifeYears(100, rules) / 2);
    expect(lifeYears(100, lawRules({ lifeEase: 0 }))).toBe(Infinity);
  });

  it('sin civilizaciones la vida no pasa de animales', () => {
    expect(maxStageIndex(lawRules({ civilizations: false }))).toBeLessThan(maxStageIndex(rules));
  });
});

describe('metalicidad inicial', () => {
  const metals = (mix: number[]) => {
    const total = mix.slice(0, GROUP_COUNT).reduce((a, b) => a + b, 0);
    return 1 - (mix[0]! + mix[1]!) / total;
  };

  it('a 0 el Pincel pinta solo hidrógeno y helio', () => {
    expect(paintMix(rules).slice(0, GROUP_COUNT)).toEqual(rules.gas.primordial);
    expect(metals(paintMix(rules))).toBe(0);
  });

  it('a 1 el gas es como el de nuestro barrio y da planetas', () => {
    const mix = paintMix(lawRules({ initialMetallicity: 1 }));
    expect(mix).toEqual(rules.gas.neighborhood);
    expect(metals(mix)).toBeGreaterThanOrEqual(rules.planets.minMetallicity);
  });

  it('el gas pintado siempre suma 1 en los grupos', () => {
    for (const m of [0, 0.3, 0.7, 1]) {
      const mix = paintMix(lawRules({ initialMetallicity: m }));
      expect(mix.slice(0, GROUP_COUNT).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    }
  });

  it('cuanta más metalicidad, más orígenes ya han pasado', () => {
    expect(initialSources(rules)).toEqual([]);
    expect(initialSources(lawRules({ initialMetallicity: 0.2 }))).toEqual(['red_giant']);
    expect(initialSources(lawRules({ initialMetallicity: 1 })).length).toBe(
      rules.gas.neighborhoodSources.length,
    );
  });

  it('el universo nuevo ya tiene carbono, nitrógeno y oxígeno a 0,2', () => {
    const { world, r } = game({ initialMetallicity: 0.2 });
    const fresh = discoverInitialElements(world, r);
    expect(fresh).toEqual(expect.arrayContaining([6, 7, 8]));
    expect(world.discovered[26]).toBeUndefined();
    expect(world.journal.some((e) => e.type === 'element_discovered')).toBe(true);
  });

  it('a 0 no descubre nada', () => {
    const { world, r } = game();
    expect(discoverInitialElements(world, r)).toEqual([]);
  });
});

describe('tamaño del mapa', () => {
  it('fija la rejilla al crear la partida', () => {
    for (const [i, [cols, rows]] of rules.map.sizes.entries()) {
      const w = createWorld(lawRules({ mapSize: i }));
      expect([w.gas.cols, w.gas.rows]).toEqual([cols, rows]);
    }
  });

  it('el normal es el de siempre', () => {
    expect(mapSizeFor(rules)).toEqual({ cols: rules.map.cols, rows: rules.map.rows });
  });

  it('las reglas de la partida llevan el tamaño de su mapa', () => {
    const { r } = game({ mapSize: 1 });
    expect([r.map.cols, r.map.rows]).toEqual(rules.map.sizes[1]);
    expect(isMapSize(rules, 128, 96)).toBe(true);
    expect(isMapSize(rules, 100, 100)).toBe(false);
  });
});

describe('límites de los deslizadores', () => {
  it('cada deslizador tiene sus límites en rules.json y su valor normal cabe en ellos', () => {
    for (const { id } of SLIDERS) {
      const lim = rules.lawLimits[id]!;
      expect(lim).toBeDefined();
      expect(rules.laws[id]).toBeGreaterThanOrEqual(lim.min);
      expect(rules.laws[id]).toBeLessThanOrEqual(lim.max);
    }
  });

  it('el valor se ajusta al rango y al paso', () => {
    expect(clampLaw('gravity', 5, rules)).toBe(2);
    expect(clampLaw('gravity', 0.1, rules)).toBe(0.5);
    expect(clampLaw('gravity', 1.23, rules)).toBe(1.2);
    expect(clampLaw('starPace', 1.6, rules)).toBe(1.5);
  });

  it('cada interruptor es una ley booleana', () => {
    for (const { id } of SWITCHES) expect(typeof rules.laws[id]).toBe('boolean');
  });
});

describe('cambiar las leyes en caliente', () => {
  it('mover un deslizador cambia la regla, se apunta en el diario y devuelve el valor', () => {
    const { world, r } = game();
    expect(setSliderLaw(world, r, 'gravity', 2)).toBe(2);
    expect(ignitionMass(r)).toBeCloseTo(0.04, 10);
    const e = world.journal.find((x) => x.type === 'law_changed');
    expect(e).toMatchObject({ law: 'gravity', value: 2, from: 1 });
  });

  it('dejarlo igual no hace nada', () => {
    const { world, r } = game();
    expect(setSliderLaw(world, r, 'gravity', 1)).toBeNull();
    expect(world.journal.some((x) => x.type === 'law_changed')).toBe(false);
  });

  it('subir la gravedad enciende a una enana marrón que ya existía', () => {
    const { world, r } = game();
    const bd = addStar(world, { mass: 0.05, x: 10, y: 10 }, r);
    expect(bd.phase).toBe('brown_dwarf');
    setSliderLaw(world, r, 'gravity', 2);
    expect(bd.phase).toBe('main_sequence');
    expect(bd.type).toBe('red_dwarf');
  });

  it('la fusión a cero apaga las estrellas en secuencia principal, y al volver se encienden', () => {
    const { world, r } = game();
    const sun = addStar(world, { mass: 1, x: 10, y: 10 }, r);
    setSliderLaw(world, r, 'fusion', 0);
    expect(sun.phase).toBe('brown_dwarf');
    setSliderLaw(world, r, 'fusion', 1);
    expect(sun.phase).toBe('main_sequence');
    expect(sun.type).toBe('sunlike');
  });

  it('subir la metalicidad descubre los elementos del gas de partida', () => {
    const { world, r } = game();
    setSliderLaw(world, r, 'initialMetallicity', 0.4);
    expect(world.discovered[14]).toBeDefined(); // silicio (núcleo masivo)
  });

  it('los interruptores se encienden y apagan', () => {
    const { world, r } = game();
    expect(toggleSwitchLaw(world, 'chaos')).toBe(true);
    expect(r.laws.chaos).toBe(true);
    expect(toggleSwitchLaw(world, 'chaos')).toBe(false);
  });

  it('cambiar las leyes de una partida no toca las de rules.json', () => {
    const { world, r } = game();
    setSliderLaw(world, r, 'gravity', 2);
    toggleSwitchLaw(world, 'decay');
    expect(rules.laws.gravity).toBe(1);
    expect(rules.laws.decay).toBe(true);
  });

  it('alteredLaws dice qué leyes están fuera de su valor normal', () => {
    const laws = { ...copyLaws(rules.laws), gravity: 2, chaos: true };
    expect(alteredLaws(laws, rules.laws).sort()).toEqual(['chaos', 'gravity']);
    expect(lawsAltered(rules.laws, rules.laws)).toBe(false);
  });
});

describe('asterisco en los logros (regla de honestidad)', () => {
  const def = (id: string, category: string): AchievementDef => ({
    id,
    category,
    name: id,
    hint: '',
    lesson: '',
    points: 1,
    hidden: false,
    unlocks: [],
    when: { state: 'year', gte: 0 },
  });

  it('con leyes alteradas, el logro lleva asterisco salvo en Científico loco', () => {
    let altered = true;
    const t = new AchievementTracker([def('a', 'A'), def('g', 'G')], {
      count: () => 0,
      state: () => 1,
      lawsAltered: () => altered,
    });
    t.check(1);
    expect(t.unlockOf('a')!.altered).toBe(true);
    expect(t.unlockOf('g')!.altered).toBe(false);
    altered = false;
    expect(t.toState().unlocked.find((u) => u.id === 'a')!.altered).toBe(true);
  });

  it('con las leyes normales, sin asterisco', () => {
    const t = new AchievementTracker([def('a', 'A')], {
      count: () => 0,
      state: () => 1,
      lawsAltered: () => false,
    });
    t.check(1);
    expect(t.unlockOf('a')!.altered).toBe(false);
  });
});

describe('las leyes se guardan con la partida', () => {
  const tracker = () => new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();

  it('ida y vuelta con leyes cambiadas y un mapa grande', () => {
    const { world, r } = game({ mapSize: 1 });
    setSliderLaw(world, r, 'gravity', 1.5);
    toggleSwitchLaw(world, 'chaos');
    world.chaosYears = 12345;
    const loaded = deserialize(serialize(world, tracker(), 0), rules)!;
    expect(loaded).not.toBeNull();
    expect(loaded.world.laws).toEqual(world.laws);
    expect(loaded.world.chaosYears).toBe(12345);
    expect([loaded.world.gas.cols, loaded.world.gas.rows]).toEqual([128, 96]);
  });

  it('una partida de la versión 13 carga con las leyes normales', () => {
    const { world } = game();
    const data = JSON.parse(serialize(world, tracker(), 0));
    data.version = 13;
    delete data.world.laws;
    delete data.world.chaosYears;
    const loaded = deserialize(JSON.stringify(data), rules)!;
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(15);
    expect(loaded.world.laws).toEqual(rules.laws);
    expect(loaded.world.chaosYears).toBe(0);
  });

  it('un mapa de un tamaño que no existe no se carga', () => {
    const { world } = game();
    const data = JSON.parse(serialize(world, tracker(), 0));
    data.world.cols = 100;
    expect(deserialize(JSON.stringify(data), rules)).toBeNull();
  });
});
