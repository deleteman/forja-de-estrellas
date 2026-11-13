// Guardar la partida y cambiar de universo (aparte de game.ts para que no crezca). Al cambiar de
// universo se guarda el nuevo en lugar del actual y se recarga el juego; los logros, lo comprado
// y las medallas de los retos se quedan.
import type { AchievementTracker } from './achievements/tracker';
import type { ChallengeMode } from './gameChallenge';
import { OPENED_CODE, STRAIGHT_TO_MAP, setFlag } from './gameScreens';
import type { ShopMode } from './gameShop';
import type { Chronicle } from './journal/chronicle';
import type { NamedIndex } from './journal/named';
import type { Rules } from './rules/config';
import { withLaws } from './rules/laws';
import { serialize } from './save/serialize';
import { clearSave, readSave, startAutosave, writeSave } from './save/storage';
import { progressInto, writeWorkshop } from './share/workshop';
import type { ChallengeRun } from './share/challenge';
import { discoverInitialElements } from './sim/laws';
import type { World } from './sim/state';

export interface SaveHost {
  world(): World;
  baseRules: Rules;
  tracker: AchievementTracker;
  shop: ShopMode;
  challenge: ChallengeMode;
  chronicle: Chronicle;
  named: NamedIndex;
  speedIndex(): number;
  /** En el taller del editor: la partida guardada no se toca (solo su progreso). */
  inWorkshop(): boolean;
  /** Antes de cada guardado (el editor apunta su diseño). */
  beforeSave(): void;
}

/** La pregunta antes de cambiar de universo (un escenario avisa de que no da logros). */
export function replaceQuestion(question: string, fresh: World): string {
  const awards = fresh.fromScenario ? ' En los escenarios no se ganan logros.' : '';
  return `${question} El actual se borrará (los logros se quedan).${awards}`;
}

export class GameSaver {
  private stopAutosave: () => void = () => {};
  /** Mientras se reinicia el universo no se guarda nada (si no, el viejo pisaría al nuevo). */
  private resetting = false;

  /** `noSave`: con la escena de referencia no se guarda (no debe pisar la partida de verdad). */
  constructor(
    private readonly host: SaveHost,
    private readonly noSave: boolean,
  ) {
    if (!noSave) this.stopAutosave = startAutosave(() => this.save());
  }

  /** Guarda la partida y los logros en el navegador. */
  save(): void {
    if (this.resetting || this.noSave) return;
    const h = this.host;
    h.beforeSave();
    if (h.inWorkshop()) {
      // La partida sigue como se guardó al entrar al editor; solo se le pone el progreso.
      const saved = readSave();
      const merged =
        saved &&
        progressInto(saved, {
          tracker: h.tracker.toState(),
          shop: h.shop.shop.toState(),
          best: h.challenge.toState().best,
        });
      if (merged) writeSave(merged);
      return;
    }
    writeSave(
      serialize(
        h.world(),
        h.tracker.toState(),
        h.speedIndex(),
        Date.now(),
        h.chronicle.toState(),
        h.named.toState(),
        h.shop.shop.toState(),
        h.challenge.toState(),
      ),
    );
  }

  /**
   * Pregunta y cambia de universo: lo guarda en lugar del actual y recarga el juego. `run` es el
   * reto con el que empieza; `fromCode`, si viene de un código (logro Fan al recargar).
   */
  replaceWorld(fresh: World, question: string, run?: ChallengeRun, fromCode = false): void {
    if (!window.confirm(replaceQuestion(question, fresh))) return;
    // Primero se apaga el guardado automático: al recargar, el guardado «al salir» volvería a
    // escribir el universo viejo encima del nuevo.
    this.resetting = true;
    this.stopAutosave();
    const h = this.host;
    discoverInitialElements(fresh, withLaws(h.baseRules, fresh.laws, fresh.gas));
    clearSave();
    // Un universo nuevo deja el taller del editor (si lo había).
    writeWorkshop(null);
    const keep = h.shop.shop.toState();
    const challenges = h.challenge.stateWith(run);
    writeSave(serialize(fresh, h.tracker.toState(), 0, Date.now(), [], [], keep, challenges));
    setFlag(STRAIGHT_TO_MAP);
    if (fromCode) setFlag(OPENED_CODE);
    window.location.reload();
  }

  /**
   * Guarda lo que haya que guardar, hace `prepare` (cambiar el taller...) y recarga el juego sin
   * volver a guardar al salir (si no, el guardado «al salir» pisaría lo preparado).
   */
  reload(prepare: () => void): void {
    this.save();
    this.resetting = true;
    this.stopAutosave();
    prepare();
    setFlag(STRAIGHT_TO_MAP);
    window.location.reload();
  }
}
