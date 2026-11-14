// Retos (GDD 12): medallas, restricciones, ganar y fallar, los cinco incluidos (que se pueden
// ganar jugando), su pantalla, la franja del mapa y el guardado.
import { describe, expect, it } from 'vitest';
import { rules as base } from '../src/rules/config';
import { withLaws } from '../src/rules/laws';
import {
  brokenLimit,
  challengeEvent,
  challengeLocks,
  challengeProblem,
  checkRun,
  limitTexts,
  medalFor,
  medalTimesText,
  recordMedal,
  runStatusText,
  startRun,
  type ChallengeRun,
  type ChallengeState,
} from '../src/share/challenge';
import { INCLUDED, codeChallengeId, includedChallenges } from '../src/share/included';
import {
  scenarioProblem,
  worldFromScenario,
  type Challenge,
  type Scenario,
} from '../src/share/scenario';
import { runFor } from '../src/gameChallenge';
import { lawsActions, menuActions } from '../src/gameScreens';
import {
  TIME_BAR_RIGHT,
  challengeStripLayout,
  challengeStripLines,
} from '../src/render/ui/challengeStrip';
import {
  challengeDetailLines,
  challengeRows,
  limitsLine,
} from '../src/render/screens/challengesScreen';
import { deserialize, serialize } from '../src/save/serialize';
import { AchievementTracker } from '../src/achievements/tracker';
import { countOf, stateOf } from '../src/sim/counts';
import { attract } from '../src/sim/godPowers';
import { seedCheck, seedFits, seedLife } from '../src/sim/lifePowers';
import { createProtostar, gatherGas, releaseProtostar } from '../src/sim/protostar';
import { toggleSwitchLaw } from '../src/sim/laws';
import { createWorld, drainEvents, step, type World } from '../src/sim/world';
import type { SimEvent } from '../src/sim/events';
import type { Rules } from '../src/rules/config';

const gold: Challenge = {
  text: 'Forja oro',
  goal: { event: 'element_discovered', where: { z: 79 } },
  limits: { maxStars: 2, noComets: true },
  medalsMy: [40, 100, 300],
};

function freshWorld(): World {
  // Los retos incluidos son de 64 × 48 (un tamaño de antes, map.legacySizes).
  return createWorld(base, 1, { cols: 64, rows: 48 });
}

const ev = (type: string, year: number, extra: Record<string, unknown> = {}) =>
  ({ type, year, ...extra }) as SimEvent;

const check = (run: ChallengeRun, world: World) =>
  checkRun(
    run,
    world,
    (n) => countOf(world, n),
    (n) => stateOf(world, n),
  );

describe('medallas y restricciones', () => {
  it('la medalla sale del tiempo que se tarda', () => {
    expect(medalFor(10, [40, 100, 300])).toBe('gold');
    expect(medalFor(40, [40, 100, 300])).toBe('gold');
    expect(medalFor(99, [40, 100, 300])).toBe('silver');
    expect(medalFor(300, [40, 100, 300])).toBe('bronze');
    expect(medalFor(301, [40, 100, 300])).toBeNull();
    expect(medalTimesText([3000, 5000, 8000])).toBe(
      'Oro: 3.000 M años · plata: 5.000 · bronce: 8.000',
    );
  });

  it('las restricciones se leen y Sin cometas bloquea el Cometa', () => {
    expect(limitTexts(gold)).toEqual(['Solo 2 estrellas', 'Sin cometas']);
    expect(limitTexts({ ...gold, limits: { maxStars: 1 } })).toEqual(['Una sola estrella']);
    expect(challengeLocks(gold)).toEqual(['power:comet']);
    expect(challengeLocks({ ...gold, limits: {} })).toEqual([]);
  });

  it('pasarse de estrellas o apagar el caos rompe el reto', () => {
    const laws = { ...base.laws };
    expect(brokenLimit(gold, { starsLit: 2, laws })).toBeNull();
    expect(brokenLimit(gold, { starsLit: 3, laws })).toBe('Ya han brillado más de 2 estrellas');
    const chaos = { ...gold, limits: { chaos: true } };
    expect(brokenLimit(chaos, { starsLit: 0, laws: { ...laws, chaos: true } })).toBeNull();
    expect(brokenLimit(chaos, { starsLit: 0, laws })).toBe('Has apagado el Modo caos');
  });

  it('una nube que se parte en una pareja cuenta como una estrella', () => {
    const run = startRun('x', 'X', gold, freshWorld());
    challengeEvent(run, ev('star_born', 5, { x: 3, y: 4 }));
    challengeEvent(run, ev('star_born', 5, { x: 3, y: 4 }));
    challengeEvent(run, ev('star_born', 9, { x: 10, y: 4 }));
    expect(run.starsLit).toBe(2);
  });
});

describe('ganar y fallar', () => {
  it('cumplir el objetivo a tiempo da su medalla, una vez', () => {
    const world = freshWorld();
    const run = startRun('x', 'X', gold, world);
    world.year = 30e6;
    expect(check(run, world)).toBeNull();
    challengeEvent(run, ev('element_discovered', 30e6, { z: 79 }));
    expect(check(run, world)).toEqual({ kind: 'won', medal: 'gold' });
    expect(run.status).toBe('won');
    expect(check(run, world)).toBeNull();
    expect(runStatusText(run, world.year)).toBe('¡Conseguido! Medalla de oro');
  });

  it('lo que pasó antes de empezar no cuenta', () => {
    const world = freshWorld();
    world.year = 50e6;
    const run = startRun('x', 'X', gold, world);
    world.year = 60e6;
    expect(check(run, world)).toBeNull();
  });

  it('se acaba el tiempo del bronce', () => {
    const world = freshWorld();
    const run = startRun('x', 'X', gold, world);
    world.year = 150e6;
    expect(check(run, world)).toBeNull();
    expect(runStatusText(run, world.year)).toBe('Bronce si lo logras en 150 M años');
    world.year = 301e6;
    expect(check(run, world)).toEqual({ kind: 'failed', reason: 'Se acabó el tiempo' });
    expect(runStatusText(run, world.year)).toBe('Reto fallido: Se acabó el tiempo');
  });

  it('cambiar una ley anula el reto', () => {
    const world = freshWorld();
    const run = startRun('x', 'X', gold, world);
    toggleSwitchLaw(world, 'decay');
    expect(check(run, world)).toEqual({
      kind: 'failed',
      reason: 'Has cambiado las leyes del reto',
    });
  });

  it('la medalla guardada solo mejora', () => {
    const state: ChallengeState = { best: {} };
    expect(recordMedal(state, 'a', 'silver')).toBe(true);
    expect(recordMedal(state, 'a', 'bronze')).toBe(false);
    expect(recordMedal(state, 'a', 'gold')).toBe(true);
    expect(state.best).toEqual({ a: 'gold' });
  });
});

describe('códigos con reto', () => {
  it('un reto roto se rechaza con su motivo', () => {
    expect(challengeProblem(gold)).toBeNull();
    expect(challengeProblem({ ...gold, text: '' })).toBe('El reto no dice su objetivo');
    expect(challengeProblem({ ...gold, medalsMy: [100, 40, 300] })).toBe(
      'Los tiempos de las medallas están rotos',
    );
    expect(challengeProblem({ ...gold, limits: { volar: true } })).toBe(
      'Restricción desconocida: volar',
    );
    const s = { ...INCLUDED[0]!, challenge: { ...gold, goal: null } };
    expect(scenarioProblem(s, base)).toBe('El reto no tiene objetivo');
  });

  it('un código con reto empieza con él y guarda sus medallas aparte', () => {
    const s = INCLUDED[0]! as Scenario;
    const world = worldFromScenario(s, base, 3);
    const run = runFor(s, codeChallengeId(s), world)!;
    expect(run.id).toBe('code:La receta del oro');
    expect(run.status).toBe('playing');
    expect(runFor({ ...s, challenge: undefined }, 'x', world)).toBeUndefined();
  });
});

describe('los cinco retos incluidos (data/scenarios.json)', () => {
  const list = includedChallenges();

  it('son los cinco del GDD, se pueden abrir y cada uno tiene objetivo', () => {
    expect(list.map((s) => s.name)).toEqual([
      'La receta del oro',
      'Jardín rojo',
      'Ladrillos',
      'Tercera generación',
      'Supervivencia',
    ]);
    expect(new Set(list.map((s) => s.id)).size).toBe(list.length);
    for (const s of list) expect(scenarioProblem(s, base), s.id).toBeNull();
  });

  it('las restricciones son las del GDD', () => {
    expect(list.map((s) => limitsLine(s))).toEqual([
      'Restricciones: Solo 2 estrellas',
      'Restricciones: Sin cometas',
      'Restricciones: Una sola estrella',
      'Sin restricciones',
      'Restricciones: Sin apagar el Modo caos',
    ]);
    const survival = worldFromScenario(list[4]!, base, 1);
    expect(survival.laws.chaos).toBe(true);
  });

  it('sin hacer nada no se pierde enseguida', () => {
    for (const s of list) {
      const world = worldFromScenario(s, base, 1);
      const rules = withLaws(base, world.laws, world.gas);
      const run = runFor(s, s.id, world)!;
      for (let i = 0; i < 50; i++) {
        step(world, rules, 1e5);
        for (const e of drainEvents(world)) challengeEvent(run, e);
        check(run, world);
      }
      expect(run.status, s.id).toBe('playing');
    }
  });
});

/** Comprime gas como un dedo que arrastra alrededor de (x, y) hasta juntar `mass` soles. */
function compress(world: World, rules: Rules, x: number, y: number, mass: number) {
  const p = createProtostar(x, y);
  const around = [
    [0, 0],
    [3, 0],
    [-3, 0],
    [0, 3],
    [0, -3],
    [5, 5],
    [-5, 5],
    [5, -5],
    [-5, -5],
  ];
  for (const [dx, dy] of around) {
    for (let k = 0; k < 200 && p.mass < mass; k++) {
      gatherGas(world, rules, p, x + dx!, y + dy!, Math.min(0.05, (mass - p.mass) / mass));
    }
  }
  p.x = x;
  p.y = y;
  return releaseProtostar(world, rules, p);
}

/** Juega un reto incluido: `play` hace lo del jugador en cada paso de 100.000 años. */
function playChallenge(id: string, my: number, play: (w: World, r: Rules) => void, seed = 1) {
  const s = includedChallenges().find((c) => c.id === id)!;
  const world = worldFromScenario(s, base, seed);
  const rules = withLaws(base, world.laws, world.gas);
  const run = runFor(s, s.id, world)!;
  for (let y = 0; y < my * 1e6 && run.status === 'playing'; y += 1e5) {
    play(world, rules);
    step(world, rules, 1e5);
    for (const e of drainEvents(world)) challengeEvent(run, e);
    check(run, world);
  }
  return run;
}

// Son partidas enteras simuladas (Jardín rojo, seis): con toda la suite en paralelo tardan más
// que los 5 s que da Vitest por defecto.
describe('se pueden ganar jugando', { timeout: 30_000 }, () => {
  it('La receta del oro: dos estrellas de 15 soles y Atraer a sus estrellas de neutrones', () => {
    // A veces una nube se parte en pareja y la cosa se complica: el jugador vuelve a probar.
    const medals = [1, 2, 3, 4].map((seed) => {
      let lit = false;
      let pulled = false;
      return playChallenge(
        'receta_oro',
        301,
        (w, r) => {
          if (!lit) {
            lit = true;
            compress(w, r, 16, 24, 15);
            compress(w, r, 48, 24, 15);
          }
          const ns = w.bodies.filter((b) => b.phase === 'neutron_star');
          if (!pulled && ns.length === 2) pulled = attract(w, ns[0]!, ns[1]!);
        },
        seed,
      ).medal;
    });
    expect(medals).toContain('gold');
  });

  it('La receta del oro: una tercera estrella lo hace fallar', () => {
    let lit = false;
    const run = playChallenge('receta_oro', 50, (w, r) => {
      if (lit) return;
      lit = true;
      compress(w, r, 12, 24, 3);
      compress(w, r, 50, 24, 3);
      compress(w, r, 16, 18, 1);
    });
    expect(run.status).toBe('failed');
    expect(run.reason).toBe('Ya han brillado más de 2 estrellas');
  });

  it('Ladrillos: una estrella mediana da oro; una masiva no da CNO', () => {
    let lit = false;
    const run = playChallenge('ladrillos', 400, (w, r) => {
      if (!lit) lit = !!compress(w, r, 32, 24, 6);
    });
    expect(run.status, run.reason).toBe('won');
    expect(run.medal).toBe('gold');
    lit = false;
    const big = playChallenge('ladrillos', 401, (w, r) => {
      if (!lit) lit = !!compress(w, r, 32, 24, 15);
    });
    expect(big.status).toBe('failed');
  });

  it('Tercera generación: una masiva, y otra estrella del gas que deja', () => {
    let step = 0;
    const run = playChallenge('tercera_generacion', 400, (w, r) => {
      if (step === 0) step = compress(w, r, 32, 24, 20) ? 1 : 0;
      else if (
        step === 1 &&
        w.bodies.some((b) => b.phase === 'neutron_star' || b.phase === 'black_hole')
      )
        step = 2;
      else if (step >= 2 && step < 40) step++;
      else if (step === 40) step = compress(w, r, 38, 24, 1) ? 41 : 40;
    });
    expect(run.status, run.reason).toBe('won');
    expect(run.medal).toBe('gold');
  });

  it('Jardín rojo: una enana roja con planeta habitable y Sembrar vida', () => {
    // El sistema de cada estrella sale al azar: el jugador prueba hasta que hay uno habitable.
    const medals = [1, 2, 3, 4, 5, 6].map((seed) => {
      let lit = false;
      let seeded = false;
      return playChallenge(
        'jardin_rojo',
        800,
        (w, r) => {
          if (!lit) lit = !!compress(w, r, 16, 16, 0.3);
          if (seeded || w.year < 130e6) return;
          seeded = true;
          const p = w.planets.find((q) => {
            const c = seedCheck(w, r, q);
            return c && seedFits(c);
          });
          if (p) seedLife(w, r, p);
        },
        seed,
      ).medal;
    });
    expect(medals).toContain('gold');
  });
});

describe('pantallas', () => {
  it('la lista de retos cabe en 384 × 256', () => {
    const rows = challengeRows(includedChallenges().length, 384);
    for (const r of rows) expect(r.y + r.h).toBeLessThanOrEqual(256);
  });

  it('la ficha dice objetivo, restricciones, leyes y medallas', () => {
    const lines = challengeDetailLines(includedChallenges()[0]!, 'silver');
    expect(lines).toContain('Objetivo: Forja oro');
    expect(lines).toContain('Restricciones: Solo 2 estrellas');
    expect(lines).toContain('Tu mejor medalla: plata');
    expect(lines.some((l) => l.startsWith('Oro: 40 M años'))).toBe(true);
  });

  it('la franja va entre los botones del tiempo y los laterales y no pasa de 4 líneas', () => {
    const s = includedChallenges()[4]!;
    const run = startRun(s.id, s.name, s.challenge!, freshWorld());
    run.status = 'failed';
    run.reason = 'Ya han brillado más de 2 estrellas';
    const { goal, status } = challengeStripLines(run, 0, 384);
    expect(goal.length + status.length).toBeLessThanOrEqual(4);
    const { panel, retry } = challengeStripLayout(goal.length + status.length, 384);
    expect(panel.x).toBeGreaterThanOrEqual(TIME_BAR_RIGHT);
    expect(panel.x + panel.w).toBeLessThanOrEqual(384 - 32 - 2);
    expect(retry.y).toBeGreaterThan(panel.y + panel.h);
  });
});

describe('menú y leyes', () => {
  it('el botón Retos del menú abre la pantalla de retos', () => {
    let opened = false;
    const noop = () => {};
    const actions = menuActions({
      world: freshWorld(),
      baseRules: base,
      codeUi: { show: async () => {}, ask: async () => null },
      notify: noop,
      replaceWorld: noop,
      newGame: noop,
      newScenario: noop,
      close: noop,
      editor: noop,
      challenges: () => (opened = true),
      backToEditor: noop,
      exitEditor: noop,
    });
    actions.challenges();
    expect(opened).toBe(true);
  });

  it('con un reto en marcha, la pantalla de leyes avisa', () => {
    const world = freshWorld();
    const r = withLaws(base, world.laws, world.gas);
    expect(lawsActions(world, r, base.laws, () => {}).warning).toBeUndefined();
    expect(lawsActions(world, r, base.laws, () => {}, 'aviso').warning).toBe('aviso');
  });
});

describe('guardado', () => {
  const empty = new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();

  it('las medallas y el reto en marcha se guardan con la partida', () => {
    const world = freshWorld();
    const run = startRun('ladrillos', 'Ladrillos', gold, world);
    const state = { best: { receta_oro: 'gold' as const }, run };
    const text = serialize(world, empty, 0, 1, [], [], { bought: {} }, state);
    expect(deserialize(text, base)!.challenges).toEqual(state);
  });

  it('una partida de antes de los retos no tiene medallas', () => {
    const data = JSON.parse(serialize(freshWorld(), empty, 0));
    delete data.challenges;
    expect(deserialize(JSON.stringify(data), base)!.challenges).toEqual({ best: {} });
  });
});
