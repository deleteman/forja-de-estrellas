// Retos dentro del juego (aparte de game.ts para que no crezca): el reto en marcha, las medallas
// conseguidas, la pantalla de retos y la franja del mapa. Las cuentas puras están en
// share/challenge.ts; los retos incluidos, en data/scenarios.json.
import {
  MEDAL_NAMES,
  challengeEvent,
  challengeLocks,
  checkRun,
  recordMedal,
  startRun,
} from './share/challenge';
import type { ChallengeRun, ChallengeState } from './share/challenge';
import { codeChallengeId, includedChallenges, type IncludedScenario } from './share/included';
import { worldFromScenario, type Scenario } from './share/scenario';
import { ChallengesScreen } from './render/screens/challengesScreen';
import { drawChallengeStrip } from './render/ui/challengeStrip';
import type { UiFrame } from './render/ui/widgets';
import type { Rules } from './rules/config';
import type { SimEvent } from './sim/events';
import type { World } from './sim/state';

/** Lo que el modo reto necesita del juego. */
export interface ChallengeHost {
  world(): World;
  baseRules: Rules;
  count(name: string): number;
  state(name: string): number;
  /** Cambia de universo (pregunta antes); `run` es el reto con el que empieza. */
  replaceWorld(fresh: World, question: string, run?: ChallengeRun): void;
  medal(title: string, lesson: string): void;
  say(text: string): void;
  /** Vuelve al menú principal (al cerrar la pantalla de retos). */
  backToMenu(): void;
  /** Un evento para los logros que no sale de la simulación (`challenge_won`). */
  event(type: string, data: Record<string, unknown>): void;
}

/** El reto con el que empieza un escenario (null si no trae reto). */
export function runFor(s: Scenario, id: string, world: World): ChallengeRun | undefined {
  return s.challenge ? startRun(id, s.name, s.challenge, world) : undefined;
}

export class ChallengeMode {
  state: ChallengeState = { best: {} };
  readonly screen = new ChallengesScreen();
  /** El escenario del reto en marcha (para Reintentar). */
  private scenarios = new Map<string, Scenario>(includedChallenges().map((s) => [s.id, s]));

  constructor(private readonly host: ChallengeHost) {}

  get run(): ChallengeRun | undefined {
    return this.state.run;
  }

  restore(state: ChallengeState | undefined): void {
    this.state = { best: { ...(state?.best ?? {}) }, ...(state?.run ? { run: state.run } : {}) };
  }

  /** Lo que se guarda con esta partida. */
  toState(): ChallengeState {
    return this.stateWith(this.state.run);
  }

  /** Lo que se guarda con un universo nuevo: las medallas se quedan; el reto, el suyo o ninguno. */
  stateWith(run: ChallengeRun | undefined): ChallengeState {
    return { best: { ...this.state.best }, ...(run ? { run } : {}) };
  }

  /** Aviso de la pantalla de leyes mientras hay un reto en marcha. */
  get lawsWarning(): string | undefined {
    return this.state.run?.status === 'playing'
      ? '· en un reto, cambiar una ley lo anula'
      : undefined;
  }

  /** ¿Prohíbe el reto en marcha esta recompensa? (manda sobre lo comprado). */
  locks(reward: string): boolean {
    const run = this.state.run;
    return !!run && run.status === 'playing' && challengeLocks(run.challenge).includes(reward);
  }

  onEvent(e: SimEvent): void {
    if (this.state.run) challengeEvent(this.state.run, e);
  }

  /** Mira si el reto se ha ganado o ha fallado, y lo anuncia. */
  check(): void {
    const run = this.state.run;
    if (!run) return;
    const out = checkRun(run, this.host.world(), this.host.count, this.host.state);
    if (out?.kind === 'won') {
      const better = recordMedal(this.state, run.id, out.medal);
      const lesson = better
        ? 'Tu mejor medalla en este reto'
        : 'Ya tenías una medalla igual o mejor';
      this.host.medal(`«${run.name}»: medalla de ${MEDAL_NAMES[out.medal]}`, lesson);
      const allBuiltin = includedChallenges().every((s) => this.state.best[s.id]);
      this.host.event('challenge_won', { id: run.id, medal: out.medal, allBuiltin });
    } else if (out?.kind === 'failed') {
      this.host.say(`Reto fallido: ${out.reason}`);
    }
  }

  /** Empieza un reto: universo nuevo con su escenario. */
  play(s: Scenario, id: string): void {
    const fresh = worldFromScenario(s, this.host.baseRules, Date.now() & 0x7fffffff);
    this.host.replaceWorld(fresh, `¿Empezar el reto «${s.name}»?`, runFor(s, id, fresh));
  }

  /** Abre un código: si trae reto, empieza con él. */
  runForCode(s: Scenario, world: World): ChallengeRun | undefined {
    this.scenarios.set(codeChallengeId(s), s);
    return runFor(s, codeChallengeId(s), world);
  }

  /** ¿Hay un reto en juego? (mientras tanto, la franja ocupa el sitio de las misiones). */
  get playing(): boolean {
    return this.state.run?.status === 'playing';
  }

  /** La franja del reto; `right` es dónde acaba (antes del botón Misiones, si se ve). */
  drawStrip(ctx: CanvasRenderingContext2D, ui: UiFrame, right?: number): void {
    const run = this.state.run;
    if (!run) return;
    const retry = () => {
      const s = this.scenarios.get(run.id);
      if (s) this.play(s, run.id);
      else this.host.say('Para repetir este reto, abre otra vez su código');
    };
    drawChallengeStrip(ctx, ui, run, this.host.world().year, retry, right);
  }

  drawScreen(ctx: CanvasRenderingContext2D, ui: UiFrame): void {
    this.screen.draw(ctx, ui, includedChallenges(), {
      best: (id) => this.state.best[id],
      play: (s: IncludedScenario) => this.play(s, s.id),
      close: () => {
        this.screen.open = false;
        this.screen.selected = null;
        this.host.backToMenu();
      },
    });
  }
}
