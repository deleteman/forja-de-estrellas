// Las pantallas que tapan el mapa (tabla periódica, logros, tienda, elegir elemento, diario, leyes,
// menú principal, retos y elementos del editor): cuáles hay abiertas, abrir y cerrar (el tiempo se
// para mientras tanto) y su dibujo. Aparte de game.ts para que no crezca.
import type { Rules } from './rules/config';
import { lawsActions, menuActions } from './gameScreens';
import type { AchievementMode } from './gameAchievements';
import { SCENARIO_NO_AWARDS } from './gameAchievements';
import type { ChallengeMode } from './gameChallenge';
import type { EditorMode } from './gameEditor';
import type { ShopMode } from './gameShop';
import type { AchievementTracker } from './achievements/tracker';
import type { Chronicle } from './journal/chronicle';
import type { NamedIndex } from './journal/named';
import { AchievementsScreen } from './render/screens/achievementsScreen';
import { DiaryScreen } from './render/screens/diaryScreen';
import { ElementPicker } from './render/screens/elementPicker';
import { LawsScreen } from './render/screens/lawsScreen';
import { MainMenu } from './render/screens/mainMenu';
import { sizeChoices } from './render/screens/mapSizes';
import type { NamedTarget } from './render/screens/namedList';
import { PeriodicTableScreen } from './render/screens/periodicTable';
import type { CodeDialog } from './render/ui/codeDialog';
import type { Notices } from './render/ui/notices';
import type { UiFrame } from './render/ui/widgets';
import type { ChallengeRun } from './share/challenge';
import { includedChallenges, scenarioChoices } from './share/included';
import type { World } from './sim/state';
import type { TimeControl } from './sim/time';

/** Lo que las pantallas necesitan del juego. */
export interface ModalHost {
  time: TimeControl;
  tracker: AchievementTracker;
  shop: ShopMode;
  awards: AchievementMode;
  challenge: ChallengeMode;
  editor: EditorMode;
  chronicle: Chronicle;
  named: NamedIndex;
  codeDialog: CodeDialog;
  notices: Notices;
  baseRules: Rules;
  world(): World;
  rules(): Rules;
  clock(): number;
  earnsAwards(): boolean;
  goToNamed(t: NamedTarget): void;
  extraEvent(type: string, data?: Record<string, unknown>): void;
  replaceWorld(fresh: World, question: string, run?: ChallengeRun, fromCode?: boolean): void;
  newGame(sizeIndex: number): void;
  newScenario(id: string): void;
  mapSizeIndex(): number;
}

export class ModalScreens {
  readonly table = new PeriodicTableScreen();
  readonly achievements = new AchievementsScreen();
  readonly picker = new ElementPicker();
  readonly diary = new DiaryScreen();
  readonly laws = new LawsScreen();
  readonly menu = new MainMenu();
  /** Si el tiempo estaba en pausa antes de abrir una pantalla. */
  private pausedBefore: boolean | null = null;

  constructor(private readonly host: ModalHost) {}

  /** ¿Hay alguna pantalla encima del mapa? */
  get open(): boolean {
    const h = this.host;
    return (
      this.table.open ||
      this.achievements.open ||
      h.shop.screen.open ||
      h.challenge.screen.open ||
      this.picker.open ||
      this.diary.open ||
      this.laws.open ||
      this.menu.open ||
      h.editor.elements.open
    );
  }

  /** Abre una pantalla encima del mapa: el tiempo se para mientras tanto. */
  openWith(open: () => void): void {
    const time = this.host.time;
    if (!this.open) this.pausedBefore = time.paused;
    open();
    if (!time.paused) time.togglePause();
  }

  /** Cierra todas y, si el tiempo corría antes de abrirlas, vuelve a correr. */
  closeAll(): void {
    const h = this.host;
    this.table.open = false;
    this.achievements.open = false;
    h.shop.screen.open = false;
    h.challenge.screen.open = false;
    h.challenge.screen.selected = null;
    this.achievements.selected = null;
    this.picker.open = false;
    this.diary.open = false;
    this.laws.open = false;
    this.menu.close();
    h.editor.elements.open = false;
    if (this.pausedBefore === false && h.time.paused) h.time.togglePause();
    this.pausedBefore = null;
  }

  /** Dibuja la pantalla abierta (si no hay ninguna, los elementos del editor si están abiertos). */
  draw(ctx: CanvasRenderingContext2D, ui: UiFrame): void {
    const h = this.host;
    const world = h.world();
    const close = () => this.closeAll();
    if (this.table.open) {
      this.table.draw(ctx, ui, world, h.clock(), close);
    } else if (this.achievements.open) {
      this.achievements.draw(
        ctx,
        ui,
        h.tracker,
        close,
        {
          balance: h.shop.shop.balance,
          open: () => {
            this.achievements.open = false;
            h.shop.screen.open = true;
          },
        },
        h.awards.titles.bar(),
        h.earnsAwards() || h.editor.inWorkshop ? undefined : SCENARIO_NO_AWARDS,
      );
    } else if (h.shop.screen.open) {
      const back = () => (this.achievements.open = true);
      h.shop.draw(ctx, ui, back, (t) => h.notices.say(t), h.awards.titles.bar());
    } else if (this.picker.open) {
      this.picker.draw(ctx, ui, world, close);
    } else if (this.diary.open) {
      this.diary.draw(ctx, ui, h.chronicle, h.rules(), close, {
        index: h.named,
        world,
        onTarget: (t) => h.goToNamed(t),
      });
    } else if (this.laws.open) {
      this.drawLaws(ctx, ui);
    } else if (this.menu.open) {
      this.drawMenu(ctx, ui);
    } else if (h.challenge.screen.open) {
      h.challenge.drawScreen(ctx, ui);
    } else {
      h.editor.drawElements(ctx, ui);
    }
  }

  /** Pantalla de leyes: cada cambio va al mundo (y por tanto a las reglas) al momento. */
  private drawLaws(ctx: CanvasRenderingContext2D, ui: UiFrame): void {
    const h = this.host;
    const world = h.world();
    const rules = h.rules();
    const normal = h.baseRules.laws;
    const actions = lawsActions(world, rules, normal, () => this.closeAll(), h.challenge.lawsWarning);
    this.laws.draw(ctx, ui, world.laws, normal, rules, actions);
  }

  /** Menú principal: continuar, universo nuevo, retos y códigos para compartir. */
  private drawMenu(ctx: CanvasRenderingContext2D, ui: UiFrame): void {
    const h = this.host;
    const actions = menuActions({
      world: h.world(),
      baseRules: h.baseRules,
      codeUi: h.codeDialog,
      notify: (text) => h.notices.say(text),
      replaceWorld: (fresh, question, from) =>
        h.replaceWorld(fresh, question, from && h.challenge.runForCode(from, fresh), !!from),
      shared: () => h.extraEvent('scenario_shared'),
      newGame: (i) => h.newGame(i),
      newScenario: (id) => h.newScenario(id),
      challenges: () => {
        this.menu.close();
        h.challenge.screen.open = true;
      },
      close: () => this.closeAll(),
      editor: () => h.editor.enter(),
      backToEditor: () => h.editor.backToEditor(),
      exitEditor: () => h.editor.exit(),
    });
    const owns = (r: string) => h.shop.owns(r);
    const state = {
      mapSizes: sizeChoices(h.baseRules, owns),
      lockedText: (r: string) => h.shop.lockedText(r),
      currentSize: h.mapSizeIndex(),
      challengesReady: includedChallenges().length > 0,
      workshop: h.editor.mode,
      scenarios: scenarioChoices((r) => (owns(r) ? null : h.shop.lockedText(r))),
    };
    this.menu.draw(ctx, ui, state, actions, h.clock());
  }
}
