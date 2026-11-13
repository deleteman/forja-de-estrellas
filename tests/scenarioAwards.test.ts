// Los escenarios no dan logros (decisión del diseñador, 13 nov): solo cuenta el universo empezado
// de cero. Un universo de un escenario (incluido, código o reto) lo recuerda al guardarse, lo avisa
// al empezar y en Logros; lo de fuera de la simulación (Fan, compartir, ganar retos) sigue contando.
import { describe, expect, it } from 'vitest';
import { rules as base } from '../src/rules/config';
import { AchievementTracker } from '../src/achievements/tracker';
import { SCENARIO_NO_AWARDS, worldEarnsAwards } from '../src/gameAchievements';
import { replaceQuestion } from '../src/gameSave';
import { includedChallenges, includedScenarios } from '../src/share/included';
import { worldFromScenario } from '../src/share/scenario';
import { deserialize, serialize } from '../src/save/serialize';
import { createWorld } from '../src/sim/state';
import { measureText } from '../src/render/font';

const empty = () => new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();

describe('los escenarios no dan logros', () => {
  it('un universo de cero da logros; uno de un escenario o un reto, no', () => {
    expect(createWorld(base, 1).fromScenario).toBe(false);
    for (const s of [...includedScenarios(), ...includedChallenges()]) {
      expect(worldFromScenario(s, base, 3).fromScenario, s.id).toBe(true);
    }
    expect(worldEarnsAwards({ fromScenario: false }, false)).toBe(true);
    expect(worldEarnsAwards({ fromScenario: true }, false)).toBe(false);
    // En el taller del editor tampoco.
    expect(worldEarnsAwards({ fromScenario: false }, true)).toBe(false);
  });

  it('se guarda con la partida, y una partida de antes es de cero', () => {
    const w = worldFromScenario(includedScenarios()[0]!, base, 3);
    expect(deserialize(serialize(w, empty(), 0), base)!.world.fromScenario).toBe(true);
    const fresh = createWorld(base, 1);
    const text = serialize(fresh, empty(), 0);
    expect(text).not.toContain('fromScenario');
    expect(deserialize(text, base)!.world.fromScenario).toBe(false);
  });

  it('la pregunta antes de empezar un escenario lo avisa; la de un universo nuevo, no', () => {
    const scenario = worldFromScenario(includedScenarios()[0]!, base, 3);
    expect(replaceQuestion('¿Empezar?', scenario)).toContain('no se ganan logros');
    expect(replaceQuestion('¿Empezar?', createWorld(base, 1))).not.toContain('logros.');
  });

  it('el aviso de Logros cabe entre el nombre de la categoría y la barra del título', () => {
    // La barra del título va a la derecha, desde VIEW_W − 8; en 384 de ancho le dejamos la mitad.
    expect(8 + measureText(SCENARIO_NO_AWARDS)).toBeLessThan(384 / 2);
  });
});
