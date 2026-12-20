// Une simulación, entrada, logros, guardado y dibujo. La simulación no sabe nada de lo demás:
// aquí se le piden pasos y se reparten sus eventos por el bus.
import { NamedIndex } from './journal/named';
import type { NamedTarget } from './render/screens/namedList';
import { systemViewHost } from './render/screens/systemCompanions';
import achievementsJson from '../data/achievements.json';
import type { Rules } from './rules/config';
import { lawsAltered, mapSizeIndexOf, withLaws } from './rules/laws';
import { dustFactor } from './rules/stardust';
import { OPENED_CODE, STRAIGHT_TO_MAP, lawsActions, menuActions, takeFlag } from './gameScreens';
import { discoverInitialElements } from './sim/laws';
import { AchievementTracker, type AchievementDef } from './achievements/tracker';
import { currentRadius, type Body } from './sim/bodies';
import { findCiv, nameCiv } from './sim/civ';
import { reactToEvent } from './gameReactions';
import { EditorMode } from './gameEditor';
import { ShopMode } from './gameShop';
import { countOf, stateOf } from './sim/counts';
import { advanceImpacts } from './sim/impacts';
import { advanceBolides } from './sim/bolides';
import { EventBus } from './sim/events';
import { findPlanet, namePlanet, type Belt, type Planet } from './sim/planets';
import { surfaceEdits } from './gameSurfaceActions';
import { touchBody } from './sim/star';
import { RealSpeedMeter, TimeControl } from './sim/time';
import { createWorld, drainEvents, findBody, nameBody, step, type World } from './sim/world';
import { updateLineages } from './sim/people/lineageUpdate';
import type { Power, PowerEnv } from './input/powers/types';
import { PointerInput } from './input/pointer';
import { Background } from './render/background';
import { Camera } from './render/camera';
import { Minimap } from './render/ui/minimap';
import { sizeChoices, sizePick } from './render/screens/mapSizes';
import { onViewResize } from './render/screen';
import { Effects } from './render/fx/Effects';
import { RateMeter } from './render/fps';
import type { SceneRenderer } from './render/Renderer';
import { PerfMonitor } from './render/perf/perfMonitor';
import { drawPerfOverlay } from './render/perf/perfOverlay';
import { VIEW_H, VIEW_W } from './render/screen';
import { CanvasRenderer } from './render/canvas/CanvasRenderer';
import type { RegionLayers } from './render/region/drawRegion';
import { GeoOverlay } from './render/geoLayer';
import { GridOverlay } from './render/gridLayer';
import { Sound } from './render/sound';
import { drawRing } from './render/starLayer';
import { AchievementsScreen } from './render/screens/achievementsScreen';
import { DiaryScreen } from './render/screens/diaryScreen';
import { LawsScreen } from './render/screens/lawsScreen';
import { MainMenu } from './render/screens/mainMenu';
import { ElementPicker } from './render/screens/elementPicker';
import { Chronicle } from './journal/chronicle';
import { PeriodicTableScreen } from './render/screens/periodicTable';
import { SurfaceView } from './render/screens/surfaceView';
import { sceneFrame } from './render/sceneFrame';
import { SystemView, type SystemScene } from './render/screens/systemView';
import { DiscoveryBanner } from './render/ui/discoveries';
import { debugRect, drawDebug, drawSideButtons, drawTimeBar } from './render/ui/hud';
import { clockNotice } from './render/ui/clockText';
import { NameDialog } from './render/ui/nameDialog';
import { CodeDialog } from './render/ui/codeDialog';
import { Notices } from './render/ui/notices';
import { UiFrame } from './render/ui/widgets';
import { deserialize } from './save/serialize';
import { readSave } from './save/storage';
import { drawSheet, type Sheet as SheetKind } from './render/ui/sheets';
import { VERSION } from './version';
import { AchievementMode, SCENARIO_NO_AWARDS, worldEarnsAwards } from './gameAchievements';
import { PowerBarMode } from './gamePowers';
import { GameSaver } from './gameSave';
import { missionsLayout } from './render/ui/missionsPanel';
import { ChallengeMode } from './gameChallenge';
import type { ChallengeRun } from './share/challenge';
import { includedChallenges, includedScenarios, scenarioChoices } from './share/included';
import { readWorkshop } from './share/workshop';
import { worldFromScenario } from './share/scenario';

type Sheet = SheetKind | null;

/** Medio segundo de pausa al forjar un elemento nuevo (sección 5 del GDD). */
const DISCOVERY_FREEZE_MS = 500;

export class Game {
  readonly world: World;
  readonly time: TimeControl;
  readonly camera: Camera;
  private readonly minimap = new Minimap();
  readonly bus = new EventBus();
  readonly tracker: AchievementTracker;
  private readonly ui = new UiFrame();
  private readonly notices = new Notices();
  private readonly banner = new DiscoveryBanner();
  private readonly effects: Effects;
  private readonly sound = new Sound();
  private readonly table = new PeriodicTableScreen();
  private readonly achievements = new AchievementsScreen();
  private readonly picker = new ElementPicker();
  private readonly diary = new DiaryScreen();
  private readonly laws = new LawsScreen();
  private readonly menu = new MainMenu();
  /** Modo editor: tiempo parado, todos los poderes y Guardar como código. */
  readonly editor: EditorMode;
  /** Tienda del dios: lo que se compra con el polvo de estrellas (se abre desde los logros). */
  readonly shop: ShopMode;
  /** Logros, títulos y misiones: anuncios y eventos (gameAchievements.ts). */
  private readonly awards: AchievementMode;
  readonly challenge: ChallengeMode;
  /** Diario del dios: escucha el bus y se guarda con la partida. */
  readonly chronicle = new Chronicle();
  readonly named = new NamedIndex();
  private readonly system = new SystemView();
  /** Superficie del planeta (se entra desde la vista de sistema; Atrás vuelve a ella). */
  private readonly surface = new SurfaceView();
  /** Modo grilla del mapa: celdas y rangos con su leyenda. */
  private readonly grid = new GridOverlay();
  private readonly geo = new GeoOverlay();
  private readonly input: PointerInput;
  private readonly nameDialog: NameDialog;
  private readonly codeDialog: CodeDialog;
  private readonly fps = new RateMeter();
  /** Panel de rendimiento (tecla `f` o tocar el FPS). */
  private readonly perf = new PerfMonitor();
  /** Lo que enseña la vista de sistema en este fotograma (null si no está abierta). */
  private systemScene: SystemScene | null = null;
  /** Render de la escena: el Canvas 2D de siempre o Pixi (?renderer=pixi). */
  private scene: SceneRenderer;
  /** Lo que tiene estado en la región (fondo, grilla, efectos), igual para los dos renders. */
  private readonly regionLayers: RegionLayers;
  private readonly realSpeed = new RealSpeedMeter();
  private readonly env: PowerEnv;
  /** Poder y pestaña elegidos en la barra (gamePowers.ts). */
  private readonly bar: PowerBarMode;
  /** Página de la barra de poderes (si la pestaña tiene más poderes de los que caben). */
  private sheet: Sheet = null;
  /** Página de la ficha del sistema. */
  private systemSheetView = { page: 0 };
  private clock = 0;
  /** Reloj de las órbitas de la vista de sistema: solo avanza si el tiempo corre. */
  private orbitClock = 0;
  /** El próximo popstate lo provoca el propio juego al cerrar el sistema (no hay que tratarlo). */
  private ignorePop = false;
  /** Si el tiempo estaba en pausa antes de abrir una pantalla. */
  private pausedBeforeModal: boolean | null = null;

  /** Reglas de la partida: las de rules.json con las leyes del mundo y el tamaño de su mapa. */
  private readonly rules: Rules;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly ctx: CanvasRenderingContext2D,
    /** Las reglas de rules.json tal cual: sus leyes son las normales. */
    private readonly baseRules: Rules,
    /** Un mundo ya hecho (la escena de referencia, ?bench): ni se lee ni se guarda la partida. */
    bench?: World,
  ) {
    const saved = bench ? null : readSave();
    // Con un taller del editor abierto se abre su universo; la partida sigue guardada aparte.
    const workshop = bench ? null : readWorkshop();
    const loaded = saved ? deserialize(saved, baseRules) : null;
    const seed = Date.now() & 0x7fffffff;
    this.world =
      bench ??
      (workshop ? worldFromScenario(workshop.design, baseRules, seed) : loaded?.world) ??
      createWorld(baseRules, seed);
    const rules = withLaws(baseRules, this.world.laws, this.world.gas);
    this.rules = rules;
    if (!bench && !loaded) discoverInitialElements(this.world, rules);
    this.time = new TimeControl(rules.sim, rules.surface.closeClock);
    if (loaded) this.time.setSpeed(loaded.speedIndex);
    const gas = this.world.gas;
    this.camera = new Camera(
      rules.map.cols,
      rules.map.rows,
      gas.infinite,
      gas.infinite ? gas : undefined,
    );
    // Al girar o cambiar el tamaño de la pantalla, la cámara se reencuadra.
    onViewResize(() => this.camera.clamp());
    this.effects = new Effects(rules);
    this.scene = new CanvasRenderer(ctx, this.world.gas);
    this.regionLayers = {
      background: new Background(),
      grid: this.grid,
      effects: this.effects,
      geo: this.geo,
    };
    this.nameDialog = new NameDialog(document.body);
    this.codeDialog = new CodeDialog(document.body);
    this.bar = new PowerBarMode({
      env: () => this.env,
      rules: () => this.rules,
      isLocked: (p) => this.isLocked(p),
      sayLocked: (p) => this.sayLocked(p),
      noElement: () => this.picker.selected === null,
      editing: () => this.editor.active,
      inSystem: () => this.system.open,
    });
    this.editor = new EditorMode({
      world: this.world,
      normalLaws: baseRules.laws,
      codeUi: this.codeDialog,
      notify: (text) => this.notices.say(text),
      pause: () => !this.time.paused && this.time.togglePause(),
      setTool: (category, powerId) => {
        this.bar.setTool(category, powerId);
      },
      leaveEditorTools: () => {
        this.bar.leaveEditorTools();
      },
      openModal: (open) => this.openModal(open),
      closeModals: () => this.closeModals(),
      shared: () => this.extraEvent('scenario_shared'),
      saveGame: () => this.saver.save(),
      reload: (prepare) => this.saver.reload(prepare),
      confirm: (text) => window.confirm(text),
    });

    this.tracker = new AchievementTracker(achievementsJson as AchievementDef[], {
      count: (name) => this.count(name),
      state: (name) => stateOf(this.world, name, baseRules.laws, this.rules),
      lawsAltered: () => lawsAltered(this.world.laws, baseRules.laws),
      dustFactor: () => dustFactor(this.world.laws, baseRules.laws, baseRules),
    });
    if (loaded?.tracker) this.tracker.restore(loaded.tracker);
    this.shop = new ShopMode(this.tracker, baseRules.titles);
    this.awards = new AchievementMode(
      this.tracker,
      this.shop,
      this.notices,
      this.sound,
      baseRules.titles,
      () => this.count('elements'),
    );
    if (loaded) this.shop.shop.restore(loaded.shop);
    this.challenge = new ChallengeMode({
      world: () => this.world,
      baseRules,
      count: (name) => this.count(name),
      state: (name) => stateOf(this.world, name),
      replaceWorld: (fresh, question, run) => this.replaceWorld(fresh, question, run),
      medal: (title, lesson) => {
        this.notices.medal(title, lesson);
        this.sound.play('medal');
      },
      say: (text) => this.notices.say(text),
      backToMenu: () => (this.menu.open = true),
      event: (type, data) => this.extraEvent(type, data),
    });
    // En el taller, el diario, los nombres y el reto en marcha son de la partida: no se cargan.
    const best = loaded?.challenges.best ?? {};
    this.challenge.restore(workshop ? { best } : loaded?.challenges);
    if (loaded && !workshop) this.chronicle.restore(loaded.chronicle);
    if (loaded && !workshop) this.named.restore(loaded.named);
    this.bus.subscribe((e) => this.chronicle.add(e));
    this.bus.subscribe((e) => this.named.onEvent(e));
    // En el editor todo es gratis: lo que se hace ahí no cuenta para los logros.
    // Los escenarios (y los retos) no dan logros: solo el universo empezado de cero.
    this.bus.subscribe((e) => {
      if (this.editor.inWorkshop) return;
      this.challenge.onEvent(e);
      if (this.earnsAwards) this.awards.onEvent(e);
    });
    this.bus.subscribe((e) => this.effects.onEvent(e));
    this.bus.subscribe((e) => this.geo.onEvent(e));
    this.bus.subscribe((e) => this.system.onEvent(e, this.clock));
    this.bus.subscribe((e) => this.surface.onEvent(e));
    this.bus.subscribe((e) =>
      reactToEvent(
        {
          world: this.world,
          rules,
          sound: this.sound,
          notices: this.notices,
          banner: this.banner,
          table: this.table,
          clock: () => this.clock,
        },
        e,
      ),
    );

    this.env = {
      world: this.world,
      rules,
      brushRadius: () => this.bar.brushRadiusAt(this.camera.zoom),
      cellPx: () => this.camera.cellPx,
      openSheet: (body) => (this.sheet = { kind: 'star', id: body.id }),
      openGasSheet: (x, y) => {
        const cx = Math.floor(x);
        const cy = Math.floor(y);
        if (cx >= 0 && cy >= 0 && cx < rules.map.cols && cy < rules.map.rows) {
          this.sheet = { kind: 'gas', cx, cy };
        }
      },
      askName: (body) => this.askName(body),
      notify: (text) => this.notices.say(text),
      seedZ: () => this.picker.selected,
      openElementPicker: () => this.openModal(() => (this.picker.open = true)),
      openSystem: (body) => this.openSystem(body),
      openPlanetSheet: (planet) => this.openPlanetSheet(planet),
      askPlanetName: (planet) => this.askPlanetName(planet),
      hasReward: (reward) => this.shop.owns(reward),
      confirm: (text) => window.confirm(text),
    };

    this.input = new PointerInput(canvas, {
      ui: this.ui,
      camera: this.camera,
      env: this.env,
      power: () => this.bar.power,
      canUse: (p) => !this.isLocked(p),
      onPointerDown: () => this.sound.unlock(),
      onBodyTap: (body) => touchBody(this.world, rules, body),
      onBodyDoubleTap: (body) => this.openSystem(body),
      modal: () => this.isModal() || this.system.open || this.surface.open,
      zoomTarget: () => {
        if (this.isModal()) return null;
        if (this.surface.open) return this.surface.zoomable();
        return this.system.open ? this.system.zoom : this.camera;
      },
    });
    window.addEventListener('keydown', (e) => this.key(e));
    // El botón Atrás del móvil sale del sistema sin cerrar el juego.
    window.addEventListener('popstate', () => {
      if (this.ignorePop) this.ignorePop = false;
      else if (this.surface.open) this.closeSurface(true);
      else if (this.system.open) this.closeSystem(true);
    });
    this.saver = new GameSaver(
      {
        world: () => this.world,
        baseRules,
        tracker: this.tracker,
        shop: this.shop,
        challenge: this.challenge,
        chronicle: this.chronicle,
        named: this.named,
        speedIndex: () => this.time.speedIndex,
        inWorkshop: () => this.editor.inWorkshop,
        beforeSave: () => this.editor.persist(),
      },
      !!bench,
    );
    // Al abrir el juego se empieza por el menú, salvo en la escena de referencia o si se acaba
    // de elegir universo en el propio menú (la recarga de replaceWorld).
    if (!bench && !takeFlag(STRAIGHT_TO_MAP)) this.openModal(() => (this.menu.open = true));
    // Se acaba de abrir un código de otra persona (logro Fan).
    if (takeFlag(OPENED_CODE)) this.extraEvent('scenario_opened');
    this.table.onRead = (z) => this.extraEvent('element_read', { z });
    if (workshop) this.editor.resume(workshop);
  }

  /** Guardado y cambio de universo (gameSave.ts). */
  private readonly saver: GameSaver;

  /** Guarda la partida y los logros en el navegador. */
  save(): void {
    this.saver.save();
  }

  /** Universo vacío con las leyes de ahora y el tamaño de mapa `sizeIndex` (los logros se quedan). */
  newGame(sizeIndex = this.mapSizeIndex()): void {
    const pick = sizePick(this.baseRules, sizeIndex, (r) => this.shop.owns(r));
    if (pick.locked) return this.notices.say(this.shop.lockedText(pick.locked));
    const laws = { ...this.world.laws, mapSize: pick.index };
    const fresh = createWorld(withLaws(this.baseRules, laws), Date.now() & 0x7fffffff);
    this.replaceWorld(fresh, `¿Empezar un universo nuevo ${pick.text}?`);
  }

  /** Universo nuevo desde un escenario incluido (si no tiene candado). */
  newScenario(id: string): void {
    const s = includedScenarios().find((c) => c.id === id);
    if (!s || (s.requires && !this.shop.owns(s.requires))) return;
    const fresh = worldFromScenario(s, this.baseRules, Date.now() & 0x7fffffff);
    this.replaceWorld(fresh, `¿Empezar el escenario «${s.name}»?`);
  }

  /** Pregunta y cambia de universo (`run`: el reto con el que empieza). */
  replaceWorld(fresh: World, question: string, run?: ChallengeRun, fromCode = false): void {
    this.saver.replaceWorld(fresh, question, run, fromCode);
  }

  /** Abre o cierra el panel de rendimiento (tecla `f`, tocar el FPS o `?perf=1`). */
  togglePerf(): void {
    this.perf.toggle();
  }

  /** Pasa la escena a otro render (Pixi). La interfaz sigue en el lienzo de siempre, encima. */
  setSceneRenderer(scene: SceneRenderer): void {
    this.scene = scene;
    this.bus.subscribe((e) => scene.onEvent(e));
  }

  /** Un fotograma: entrada, pasos de simulación, eventos, logros y dibujo. */
  frame(dtMs: number): void {
    const started = performance.now();
    const dtSec = Math.min(dtMs, 250) / 1000;
    this.clock += dtSec;

    if (!this.isModal()) this.input.update(dtSec);
    // En el editor el tiempo no corre (lo que pase al abrir o cerrar pantallas da igual).
    if (this.editor.active && !this.time.paused) this.time.togglePause();
    // De cerca, donde se ven las personas, manda el reloj cercano (días por segundo).
    if (this.time.setClose(this.surface.closeClock)) {
      this.notices.say(clockNotice(this.time));
    }
    const plan = this.time.advance(dtMs);
    // Lo que se ve decide qué trozos de gas se difunden (sim/chunkSleep.ts).
    const c = this.camera;
    this.world.watch = {
      x0: c.x,
      y0: c.y,
      x1: c.x + VIEW_W / c.cellPx,
      y1: c.y + VIEW_H / c.cellPx,
    };
    if (!this.time.paused) this.orbitClock += dtSec;
    const seconds = plan.steps > 0 ? dtSec / plan.steps : 0;
    const simStart = performance.now();
    for (let i = 0; i < plan.steps; i++) step(this.world, this.rules, plan.yearsPerStep, seconds);
    // Lo que tarda cada paso decide cuántos caben en el siguiente fotograma (sim.stepBudgetMs).
    this.time.recordSteps(plan.steps, performance.now() - simStart);
    // Los choques de planetas se ven en tiempo real, también en pausa.
    advanceImpacts(this.world, this.rules, dtSec);
    advanceBolides(this.world, this.rules, dtSec);
    if (!plan.stopped) this.realSpeed.tick(dtMs, plan.steps * plan.yearsPerStep);

    // Linajes (hito 8): con el año del reloj, también los años que aún no han dado un paso.
    updateLineages(this.world, this.rules, this.world.year + this.time.pendingYears);
    for (const e of drainEvents(this.world)) this.bus.publish(e);
    this.named.refresh(this.world);
    if (this.banner.flush()) {
      this.time.freeze(DISCOVERY_FREEZE_MS);
      this.sound.play('element');
    }
    if (this.earnsAwards) this.awards.check(this.world.year);
    if (!this.editor.inWorkshop) this.challenge.check();
    this.notices.holdMedals = this.isModal();
    this.notices.update(dtSec);
    this.banner.update(dtSec);
    this.effects.update(dtSec);
    this.fps.tick(dtMs);

    this.draw();
    this.perf.record(dtMs, performance.now() - started, plan.steps);
  }

  /** ¿Da logros lo que pasa en este universo? (no en escenarios ni en el taller). */
  private get earnsAwards(): boolean {
    return worldEarnsAwards(this.world, this.editor.inWorkshop);
  }

  private count(name: string): number {
    return countOf(this.world, name, this.rules);
  }

  /** Un evento para los logros que no sale de la simulación (compartir, leer una ficha...). */
  private extraEvent(type: string, data: Record<string, unknown> = {}): void {
    this.awards.extra(type, this.world.year, data);
  }

  private isLocked(p: Power): boolean {
    if (this.editor.active) return false;
    if (!p.requires) return false;
    return !this.shop.owns(p.requires) || this.challenge.locks(p.requires);
  }

  private sayLocked(p: Power): void {
    this.sayLockedReward(p.requires!);
  }

  private sayLockedReward(reward: string): void {
    if (this.challenge.locks(reward)) this.notices.say('Este reto no deja usarlo');
    else this.notices.say(this.shop.lockedText(reward));
  }

  private askName(body: Body): void {
    this.nameDialog.ask(body.name, (name) => nameBody(this.world, body.id, name));
  }

  private askPlanetName(planet: Planet): void {
    this.nameDialog.ask(planet.name, (name) => namePlanet(this.world, planet, name));
  }

  /** Entra con la Lupa en el sistema de una estrella. */
  /** Abre la vista de sistema de una estrella por su id (la escena de referencia, la consola). */
  showSystem(id: number): void {
    const body = findBody(this.world, id);
    if (body) this.openSystem(body);
  }

  /** Abre la superficie de un planeta por su id, con su sistema detrás (para volver con Atrás). */
  showSurface(planetId: number): void {
    const planet = findPlanet(this.world, planetId);
    const host = planet ? findBody(this.world, planet.hostId) : undefined;
    if (!planet || !host) return;
    this.openSystem(host);
    this.openSurface(planet);
  }

  /**
   * Zoom de la superficie (píxeles por casilla, dentro de rules.surface.lod) y casilla en el centro
   * de la vista, para la escena de referencia (null: lo deja como está); con `globe`, en globo.
   */
  setSurfaceView(zoom: number | null, col: number | null, row: number | null, globe = false): void {
    this.surface.globe = globe;
    const s = this.rules.surface;
    if (zoom !== null && Number.isFinite(zoom)) {
      this.surface.cell = Math.min(s.lod.maxCell, Math.max(s.lod.minCell, zoom));
    }
    const cell = this.surface.cell;
    if (col !== null && Number.isFinite(col)) this.surface.scroll = col - VIEW_W / (2 * cell);
    if (row !== null && Number.isFinite(row)) this.surface.panY = VIEW_H / 2 - row * cell;
  }

  private openSystem(body: Body): void {
    if (!this.system.open) {
      try {
        history.pushState({ fe: 'system' }, '');
      } catch {
        // Sin historial (p. ej. en un iframe raro): se sale con el botón Atrás de la vista.
      }
    }
    // En una pareja cerrada se entra por la mayor: los planetas de las dos son suyos.
    this.system.enter(systemViewHost(this.world, this.rules, body));
    this.sheet = null;
  }

  /** Entra en la superficie de un planeta (desde su ficha o con doble toque en el sistema). */
  private openSurface(planet: Planet): void {
    if (!this.surface.open) {
      try {
        history.pushState({ fe: 'surface' }, '');
      } catch {
        // Sin historial: se sale con el botón Atrás de la vista.
      }
    }
    this.surface.enter(planet);
    this.sheet = null;
    this.system.selectedPlanet = planet.id;
  }

  private closeSurface(fromPop = false): void {
    this.surface.leave();
    if (!fromPop && (history.state as { fe?: string } | null)?.fe === 'surface') {
      this.ignorePop = true;
      history.back();
    }
  }

  private closeSystem(fromPop = false): void {
    if (this.surface.open) this.closeSurface(fromPop);
    this.system.leave();
    if (this.sheet?.kind === 'planet') this.sheet = null;
    if (!fromPop && (history.state as { fe?: string } | null)?.fe === 'system') {
      this.ignorePop = true;
      history.back();
    }
  }

  private openPlanetSheet(planet: Planet): void {
    this.sheet = { kind: 'planet', id: planet.id };
    this.system.selectedPlanet = planet.id;
  }

  /** Toque sobre un planeta en la vista de sistema: actúa el poder o se abre la ficha. */
  private tapPlanet(planet: Planet): void {
    const p = this.bar.power;
    if (!p.tapPlanet) {
      this.openPlanetSheet(planet);
    } else if (this.isLocked(p)) {
      this.sayLocked(p);
    } else if (p.tapPlanet(this.env, planet) === false) {
      // «No era para mí» (Atraer sin cinturón elegido): se abre la ficha.
      this.openPlanetSheet(planet);
    }
  }

  /** Toque sobre un cinturón en la vista de sistema (Al agujero, Atraer). */
  private tapBelt(belt: Belt): void {
    const p = this.bar.power;
    if (!p.tapBelt) return;
    if (this.isLocked(p)) this.sayLocked(p);
    else p.tapBelt(this.env, belt);
  }

  private isModal(): boolean {
    return (
      this.table.open ||
      this.achievements.open ||
      this.shop.screen.open ||
      this.challenge.screen.open ||
      this.picker.open ||
      this.diary.open ||
      this.laws.open ||
      this.menu.open ||
      this.editor.elements.open
    );
  }

  /** Abre una pantalla encima del mapa: el tiempo se para mientras tanto. */
  private openModal(open: () => void): void {
    if (!this.isModal()) this.pausedBeforeModal = this.time.paused;
    open();
    if (!this.time.paused) this.time.togglePause();
  }

  /** Desde el diario: cierra lo que haya abierto y lleva la cámara a donde pasó. */
  private goTo(x: number, y: number): void {
    this.closeModals();
    if (this.surface.open) this.closeSurface();
    if (this.system.open) this.closeSystem();
    this.sheet = null;
    this.camera.centerOn(x, y);
  }

  /**
   * Desde el diario o el índice de nombrados: a un punto del mapa, a una estrella (con su ficha),
   * a la vista de su sistema o a la ficha del planeta en su sistema.
   */
  private goToNamed(t: NamedTarget): void {
    if (t.kind === 'point') {
      this.goTo(t.x, t.y);
      return;
    }
    const star = findBody(this.world, t.kind === 'planet' ? t.hostId : t.starId);
    if (!star) return;
    if (t.kind === 'star') {
      this.goTo(star.x, star.y);
      this.sheet = { kind: 'star', id: star.id };
      return;
    }
    const planet = t.kind === 'planet' ? findPlanet(this.world, t.planetId) : undefined;
    if (t.kind === 'planet' && !planet) return;
    this.closeModals();
    if (this.surface.open) this.closeSurface();
    // Al salir del sistema, el mapa queda mirando a esa estrella.
    this.camera.centerOn(star.x, star.y);
    this.openSystem(star);
    // En una pareja cerrada la vista es la de la mayor, que es la que lleva el planeta.
    if (planet) this.openPlanetSheet(planet);
    else this.system.selectedPlanet = null;
  }

  private closeModals(): void {
    this.table.open = false;
    this.achievements.open = false;
    this.shop.screen.open = false;
    this.challenge.screen.open = false;
    this.challenge.screen.selected = null;
    this.achievements.selected = null;
    this.picker.open = false;
    this.diary.open = false;
    this.laws.open = false;
    this.menu.close();
    this.editor.elements.open = false;
    if (this.pausedBeforeModal === false && this.time.paused) this.time.togglePause();
    this.pausedBeforeModal = null;
  }

  private key(e: KeyboardEvent): void {
    if (this.nameDialog.isOpen || this.codeDialog.isOpen) return;
    if (this.editor.active && (e.key === ' ' || (e.key >= '1' && e.key <= '9'))) return;
    if (e.key === ' ') {
      this.time.togglePause();
      e.preventDefault();
    } else if (e.key >= '1' && e.key <= '9') {
      // Las teclas eligen la velocidad del reloj que manda.
      if (this.time.close) this.time.setCloseSpeed(Number(e.key) - 1);
      else this.time.setSpeed(Number(e.key) - 1);
    } else if (e.key === 'Escape') {
      if (this.isModal()) this.closeModals();
      else if (this.sheet) this.sheet = null;
      else if (this.surface.open) this.closeSurface();
      else if (this.system.open) this.closeSystem();
    } else if (e.key === 't') {
      this.openModal(() => (this.table.open = true));
    } else if (e.key === 'm') {
      this.sound.muted = !this.sound.muted;
    } else if (e.key === 'f') {
      this.togglePerf();
    } else if (e.key === 'g' && !this.system.open && !this.surface.open) {
      this.grid.toggle();
    }
  }

  private draw(): void {
    const { ctx, world, rules } = this;
    this.ui.reset();
    const selected = this.sheet?.kind === 'star' ? findBody(world, this.sheet.id) : undefined;
    // Con Pixi, la escena va en su lienzo, debajo: este solo lleva la interfaz.
    if (this.scene.kind === 'pixi') ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    const inSystem = !this.isModal() && !this.surface.open && this.system.open;
    this.systemScene = inSystem
      ? this.system.prepare(world, rules, this.sheet !== null, this.clock, this.orbitClock)
      : null;
    // La estrella del sistema ya no existe: se vuelve al mapa.
    if (inSystem && !this.systemScene) this.closeSystem();
    const onMap = !this.isModal() && !this.surface.open && !this.system.open;
    // La gente de la superficie cuenta su edad con los años que aún no han dado un paso (como la
    // fecha del reloj cercano): world.year avanza a saltos de stepYears.
    this.surface.pendingYears = this.time.pendingYears;
    // En la superficie, con Pixi el suelo va con tiles debajo y el Canvas pinta solo lo de encima.
    const base =
      !this.isModal() && this.surface.open && this.scene.kind === 'pixi'
        ? this.surface.baseFrame(world, rules, this.clock, this.orbitClock)
        : null;
    this.surface.baseElsewhere = base !== null;
    this.scene.render(
      sceneFrame({
        world,
        rules,
        clock: this.clock,
        orbitClock: this.orbitClock,
        onMap,
        region: {
          camera: this.camera,
          selected,
          layers: this.regionLayers,
          shake: this.effects.shakeOffset(this.clock),
        },
        system: { view: this.system, scene: this.systemScene },
        surface: base,
        viewW: VIEW_W,
        viewH: VIEW_H,
        perf: this.perf.open,
      }),
    );
    // Las pantallas modales tapan todo con un fondo opaco: lo de debajo no se dibuja.
    if (!this.isModal()) {
      this.drawScene(selected);
      this.drawHud(selected);
    }

    if (this.table.open) {
      this.table.draw(ctx, this.ui, world, this.clock, () => this.closeModals());
    } else if (this.achievements.open) {
      this.achievements.draw(
        ctx,
        this.ui,
        this.tracker,
        () => this.closeModals(),
        {
          balance: this.shop.shop.balance,
          open: () => {
            this.achievements.open = false;
            this.shop.screen.open = true;
          },
        },
        this.awards.titles.bar(),
        this.earnsAwards || this.editor.inWorkshop ? undefined : SCENARIO_NO_AWARDS,
      );
    } else if (this.shop.screen.open) {
      const back = () => (this.achievements.open = true);
      this.shop.draw(ctx, this.ui, back, (t) => this.notices.say(t), this.awards.titles.bar());
    } else if (this.picker.open) {
      this.picker.draw(ctx, this.ui, world, () => this.closeModals());
    } else if (this.diary.open) {
      this.diary.draw(ctx, this.ui, this.chronicle, rules, () => this.closeModals(), {
        index: this.named,
        world,
        onTarget: (t) => this.goToNamed(t),
      });
    } else if (this.laws.open) {
      this.drawLaws();
    } else if (this.menu.open) {
      this.drawMenu();
    } else if (this.challenge.screen.open) {
      this.challenge.drawScreen(ctx, this.ui);
    } else {
      this.editor.drawElements(ctx, this.ui);
    }
    this.notices.draw(ctx);
    if (this.perf.open) {
      drawPerfOverlay(ctx, this.perf.numbers(this.scene.stats()));
    }
  }

  /** La vista de sistema o la superficie (el mapa ya lo ha dibujado `scene`), y encima del mapa
   * el anillo de la estrella elegida y la vista previa del poder. */
  private drawScene(selected: Body | undefined): void {
    const { ctx, camera, world, rules } = this;
    if (this.surface.open) {
      this.surface.draw(ctx, this.ui, world, rules, this.clock, this.orbitClock, {
        close: () => this.closeSurface(),
        ...surfaceEdits(
          world,
          rules,
          (text) => this.notices.say(text),
          (type, data) => this.extraEvent(type, data),
        ),
        isLocked: (reward) => !this.editor.active && !this.shop.owns(reward),
        sayLocked: (reward) => this.sayLockedReward(reward),
      });
    } else if (this.system.open) {
      this.drawSystem();
    }
    if (!this.surface.open && !this.system.open) {
      if (selected) {
        const [sx, sy] = camera.toScreen(selected.x, selected.y);
        drawRing(ctx, sx, sy, currentRadius(selected, rules) * camera.cellPx + 4, '#ffd65a');
      }
      const power = this.input.activePower ?? this.bar.power;
      power?.draw?.({ ctx, camera, env: this.env, timeSec: this.clock }, this.input.activeGesture);
    }
  }

  /** Lo que se toca de la vista de sistema y su columna de datos (la escena ya está pintada). */
  private drawSystem(): void {
    if (!this.systemScene) return;
    this.system.drawUi(
      this.ctx,
      this.ui,
      this.systemScene,
      this.world,
      this.rules,
      this.clock,
      this.orbitClock,
      {
        tapPlanet: (p) => this.tapPlanet(p),
        tapBelt: (b) => this.tapBelt(b),
        canTapBelt: () => !!this.bar.power.tapBelt,
        openSurface: (p) => this.openSurface(p),
        tapStar: (host) => {
          this.sheet = { kind: 'star', id: host.id };
          this.system.selectedPlanet = null;
        },
        openStar: (body) => {
          this.system.enter(systemViewHost(this.world, this.rules, body));
          this.sheet = null;
        },
        openSystemSheet: (host) => {
          this.sheet = { kind: 'system', id: host.id };
          this.systemSheetView.page = 0;
          this.system.selectedPlanet = null;
        },
        dropPlanet: (p, d) => this.bar.power.dropPlanet?.(this.env, p, d),
        canDrag: () => !!this.bar.power.dropPlanet && !this.isLocked(this.bar.power),
        dropMoon: (m, drop) => this.bar.power.dropMoon?.(this.env, m, drop),
        canDragMoon: () => !!this.bar.power.dropMoon && !this.isLocked(this.bar.power),
        close: () => this.closeSystem(),
      },
    );
  }

  private drawHud(selected: Body | undefined): void {
    const { ctx, world, rules } = this;
    const onMap = !this.surface.open && !this.system.open;
    if (this.editor.active) this.editor.drawBar(ctx, this.ui);
    else {
      drawTimeBar(
        ctx,
        this.ui,
        this.time,
        world.year,
        this.realSpeed.yearsPerSecond,
        onMap ? { on: this.grid.open, toggle: () => this.grid.toggle() } : undefined,
      );
      // Durante un reto, la franja ocupa el sitio de las misiones; acabado, va antes del botón.
      const missions = onMap && this.earnsAwards;
      if (missions) {
        this.awards.missions.draw(ctx, this.ui, this.clock, (def) => {
          this.openModal(() => (this.achievements.open = true));
          this.achievements.tab = def.category;
          this.achievements.selected = def.id;
        });
      }
      const right = missions ? missionsLayout(0).button.x - 2 : undefined;
      if (this.editor.testing) this.editor.drawTestStrip(ctx, this.ui);
      else if (!this.surface.open) this.challenge.drawStrip(ctx, this.ui, right);
    }
    drawSideButtons(ctx, this.ui, {
      table: () => this.openModal(() => (this.table.open = true)),
      achievements: () => this.openModal(() => (this.achievements.open = true)),
      diary: () => this.openModal(() => (this.diary.open = true)),
      laws: () => this.openModal(() => (this.laws.open = true)),
      menu: onMap ? () => this.openModal(() => (this.menu.open = true)) : undefined,
    });
    if (onMap) this.grid.drawLegend(ctx, this.ui, rules, !!selected);
    // Dentro de la superficie no hay poderes del mapa (llegarán sus pinceles).
    if (!this.surface.open) this.bar.draw(ctx, this.ui);
    // Infinito y lejos: minimapa y «volver al centro» (render/ui/minimap.ts).
    const cam = this.camera;
    const go = (x: number, y: number) => cam.centerOn(x, y);
    if (onMap) this.minimap.draw(ctx, this.ui, world, cam, this.clock, go, () => cam.home());

    const sheet = this.sheet;
    const shown =
      !sheet ||
      drawSheet(sheet, {
        ctx,
        ui: this.ui,
        world,
        rules,
        clock: this.clock,
        inSystem: this.system.open,
        systemSheetView: this.systemSheetView,
        close: () => (this.sheet = null),
        nameStar: (star) => this.askName(star),
        openSystem: (star) => this.openSystem(star),
        namePlanet: (planet) => {
          if (this.tracker.hasReward('name:planets')) this.askPlanetName(planet);
          else this.notices.say('Pon nombre a una estrella primero');
        },
        nameCiv: (planet) => {
          const civ = findCiv(this.world, planet.life?.civId);
          if (civ) this.nameDialog.ask(civ.name, (name) => nameCiv(this.world, civ, name));
        },
        openSurface: (planet) => this.openSurface(planet),
        closePlanet: () => {
          this.sheet = null;
          this.system.selectedPlanet = null;
        },
        focusMoon: this.system.open
          ? (moon) => {
              this.system.focusMoon(moon);
              this.sheet = { kind: 'planet', id: moon.id };
            }
          : undefined,
      });
    if (!shown) this.sheet = null;
    this.banner.draw(ctx, this.ui, () => this.openModal(() => (this.table.open = true)));
    drawDebug(ctx, VERSION, this.fps.rate);
    this.ui.button({ id: 'perf', ...debugRect(), onPress: () => this.togglePerf() });
  }

  /** Pantalla de leyes: cada cambio va al mundo (y por tanto a las reglas) al momento. */
  private drawLaws(): void {
    const { world, rules } = this;
    const normal = this.baseRules.laws;
    const close = () => this.closeModals();
    const actions = lawsActions(world, rules, normal, close, this.challenge.lawsWarning);
    this.laws.draw(this.ctx, this.ui, world.laws, normal, rules, actions);
  }

  /** Menú principal: continuar, universo nuevo, retos y códigos para compartir. */
  private drawMenu(): void {
    const actions = menuActions({
      world: this.world,
      baseRules: this.baseRules,
      codeUi: this.codeDialog,
      notify: (text) => this.notices.say(text),
      replaceWorld: (fresh, question, from) =>
        this.replaceWorld(fresh, question, from && this.challenge.runForCode(from, fresh), !!from),
      shared: () => this.extraEvent('scenario_shared'),
      newGame: (i) => this.newGame(i),
      newScenario: (id) => this.newScenario(id),
      challenges: () => {
        this.menu.close();
        this.challenge.screen.open = true;
      },
      close: () => this.closeModals(),
      editor: () => this.editor.enter(),
      backToEditor: () => this.editor.backToEditor(),
      exitEditor: () => this.editor.exit(),
    });
    const state = {
      mapSizes: sizeChoices(this.baseRules, (r) => this.shop.owns(r)),
      lockedText: (r: string) => this.shop.lockedText(r),
      currentSize: this.mapSizeIndex(),
      challengesReady: includedChallenges().length > 0,
      workshop: this.editor.mode,
      scenarios: scenarioChoices((r) => (this.shop.owns(r) ? null : this.shop.lockedText(r))),
    };
    this.menu.draw(this.ctx, this.ui, state, actions, this.clock);
  }

  /** Tamaño del mapa de esta partida (índice en rules.map.sizes). */
  private mapSizeIndex(): number {
    const g = this.world.gas;
    return Math.max(0, mapSizeIndexOf(this.rules, g.cols, g.rows, g.infinite));
  }

  /** Para depurar desde la consola del navegador. */
  describe(): string {
    return this.world.bodies
      .map((b) => `${b.id} ${b.name} ${b.type} ${b.phase} ${b.mass.toFixed(3)}`)
      .join('\n');
  }
}
