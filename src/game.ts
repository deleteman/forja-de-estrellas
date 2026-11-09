// Une simulación, entrada, logros, guardado y dibujo. La simulación no sabe nada de lo demás:
// aquí se le piden pasos y se reparten sus eventos por el bus.
import { NamedIndex } from './journal/named';
import type { NamedTarget } from './render/screens/namedList';
import { systemViewHost } from './render/screens/systemCompanions';
import achievementsJson from '../data/achievements.json';
import type { Rules } from './rules/config';
import { lawsAltered, mapSizeIndexOf, withLaws } from './rules/laws';
import { STRAIGHT_TO_MAP, lawsActions, menuActions, setFlag, takeFlag } from './gameScreens';
import { discoverInitialElements } from './sim/laws';
import { AchievementTracker, type AchievementDef, type Unlock } from './achievements/tracker';
import { currentRadius, type Body } from './sim/bodies';
import { findCiv, nameCiv } from './sim/civ';
import { countOf, stateOf } from './sim/counts';
import { advanceImpacts } from './sim/impacts';
import { advanceBolides } from './sim/bolides';
import { EventBus, type SimEvent } from './sim/events';
import { findPlanet, namePlanet, type Planet } from './sim/planets';
import { paintSurface } from './sim/surfaceEdit';
import { strikeSurface } from './sim/surfaceDisasters';
import { SURFACE_BUTTONS } from './input/surfaceTools';
import { placeLife, type PlaceOptions } from './sim/placeLife';
import { planetSurface } from './sim/surface';
import { planetLook } from './render/planetLook';
import { touchBody } from './sim/star';
import { RealSpeedMeter, TimeControl } from './sim/time';
import { createWorld, drainEvents, findBody, nameBody, step, type World } from './sim/world';
import { CATEGORIES, POWERS, powerById, powersIn } from './input/powers/registry';
import type { Power, PowerCategory, PowerEnv } from './input/powers/types';
import { PointerInput } from './input/pointer';
import { Background } from './render/background';
import { Camera } from './render/camera';
import { onViewResize } from './render/screen';
import { Effects } from './render/fx/Effects';
import { RateMeter } from './render/fps';
import type { SceneRenderer } from './render/Renderer';
import { PerfMonitor } from './render/perf/perfMonitor';
import { drawPerfOverlay } from './render/perf/perfOverlay';
import { VIEW_H, VIEW_W } from './render/screen';
import { CanvasRenderer } from './render/canvas/CanvasRenderer';
import type { RegionLayers } from './render/region/drawRegion';
import { GridOverlay } from './render/gridLayer';
import { Sound, vibrate } from './render/sound';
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
import { debugRect, drawDebug, drawPowerBar, drawSideButtons, drawTimeBar } from './render/ui/hud';
import { NameDialog } from './render/ui/nameDialog';
import { Notices } from './render/ui/notices';
import {
  COLONY_NOTICE_SECONDS,
  birthNotice,
  colonyNotice,
  exodusNotice,
  placeLifeText,
  strikeText,
} from './render/ui/lifeNotices';
import { chaosNotice } from './render/ui/chaosNotices';
import { drawPortrait } from './render/portrait/portrait';
import { UiFrame } from './render/ui/widgets';
import { deserialize, serialize } from './save/serialize';
import { clearSave, readSave, startAutosave, writeSave } from './save/storage';
import { drawSheet, type Sheet as SheetKind } from './render/ui/sheets';
import { VERSION } from './version';

type Sheet = SheetKind | null;

/** Medio segundo de pausa al forjar un elemento nuevo (sección 5 del GDD). */
const DISCOVERY_FREEZE_MS = 500;

export class Game {
  readonly world: World;
  readonly time: TimeControl;
  readonly camera: Camera;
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
  /** Diario del dios: escucha el bus y se guarda con la partida. */
  readonly chronicle = new Chronicle();
  readonly named = new NamedIndex();
  private readonly system = new SystemView();
  /** Superficie del planeta (se entra desde la vista de sistema; Atrás vuelve a ella). */
  private readonly surface = new SurfaceView();
  /** Modo grilla del mapa: celdas y rangos con su leyenda. */
  private readonly grid = new GridOverlay();
  private readonly input: PointerInput;
  private readonly nameDialog: NameDialog;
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
  private powerId = 'brush';
  private category: PowerCategory = 'create';
  /** Página de la barra de poderes (si la pestaña tiene más poderes de los que caben). */
  private powerPage = 0;
  private brushSize = 1;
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
    this.noSave = !!bench;
    const saved = bench ? null : readSave();
    const loaded = saved ? deserialize(saved, baseRules) : null;
    this.world = bench ?? loaded?.world ?? createWorld(baseRules, Date.now() & 0x7fffffff);
    const rules = withLaws(baseRules, this.world.laws, this.world.gas);
    this.rules = rules;
    if (!bench && !loaded) discoverInitialElements(this.world, rules);
    this.time = new TimeControl(rules.sim);
    if (loaded) this.time.setSpeed(loaded.speedIndex);
    this.camera = new Camera(rules.map.cols, rules.map.rows);
    // Al girar o cambiar el tamaño de la pantalla, la cámara se reencuadra.
    onViewResize(() => this.camera.clamp());
    this.effects = new Effects(rules);
    this.scene = new CanvasRenderer(ctx, this.world.gas);
    this.regionLayers = { background: new Background(), grid: this.grid, effects: this.effects };
    this.nameDialog = new NameDialog(document.body);

    this.tracker = new AchievementTracker(achievementsJson as AchievementDef[], {
      count: (name) => this.count(name),
      state: (name) => stateOf(this.world, name),
      lawsAltered: () => lawsAltered(this.world.laws, baseRules.laws),
    });
    if (loaded?.tracker) this.tracker.restore(loaded.tracker);
    if (loaded) this.chronicle.restore(loaded.chronicle);
    if (loaded) this.named.restore(loaded.named);
    this.bus.subscribe((e) => this.chronicle.add(e));
    this.bus.subscribe((e) => this.named.onEvent(e));
    this.bus.subscribe((e) => this.announce(this.tracker.onEvent(e)));
    this.bus.subscribe((e) => this.effects.onEvent(e));
    this.bus.subscribe((e) => this.system.onEvent(e, this.clock));
    this.bus.subscribe((e) => this.react(e));

    this.env = {
      world: this.world,
      rules,
      brushRadius: () => rules.gas.brushRadii[this.brushSize] ?? 1,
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
      hasReward: (reward) => this.tracker.hasReward(reward),
      confirm: (text) => window.confirm(text),
    };

    this.input = new PointerInput(canvas, {
      ui: this.ui,
      camera: this.camera,
      env: this.env,
      power: () => powerById(this.powerId) ?? POWERS[0]!,
      canUse: (p) => !this.isLocked(p),
      onPointerDown: () => this.sound.unlock(),
      onBodyTap: (body) => touchBody(this.world, rules, body),
      onBodyDoubleTap: (body) => this.openSystem(body),
      modal: () => this.isModal() || this.system.open || this.surface.open,
      zoomTarget: () => {
        if (this.isModal() || this.surface.open) return null;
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
    if (!this.noSave) this.stopAutosave = startAutosave(() => this.save());
    // Al abrir el juego se empieza por el menú, salvo en la escena de referencia o si se acaba
    // de elegir universo en el propio menú (la recarga de replaceWorld).
    if (!bench && !takeFlag(STRAIGHT_TO_MAP)) this.openModal(() => (this.menu.open = true));
  }

  private stopAutosave: () => void = () => {};
  /** Con la escena de referencia no se guarda: no debe pisar la partida de verdad. */
  private readonly noSave: boolean;
  /** Mientras se reinicia el universo no se guarda nada (si no, el viejo pisaría al nuevo). */
  private resetting = false;

  /** Guarda la partida y los logros en el navegador. */
  save(): void {
    if (this.resetting || this.noSave) return;
    writeSave(
      serialize(
        this.world,
        this.tracker.toState(),
        this.time.speedIndex,
        Date.now(),
        this.chronicle.toState(),
        this.named.toState(),
      ),
    );
  }

  /** Universo vacío con las leyes de ahora y el tamaño de mapa `sizeIndex` (los logros se quedan). */
  newGame(sizeIndex = this.mapSizeIndex()): void {
    const fresh = createWorld(
      withLaws(this.baseRules, { ...this.world.laws, mapSize: sizeIndex }),
      Date.now() & 0x7fffffff,
    );
    const size = this.rules.map.sizes[sizeIndex]?.join(' × ') ?? '';
    this.replaceWorld(fresh, `¿Empezar un universo nuevo de ${size} celdas?`);
  }

  /** Pregunta y cambia de universo: lo guarda en lugar del actual y recarga el juego. */
  replaceWorld(fresh: World, question: string): void {
    if (!window.confirm(`${question} El actual se borrará (los logros se quedan).`)) return;
    // Primero se apaga el guardado automático: al recargar, el guardado «al salir» volvería a
    // escribir el universo viejo encima del nuevo.
    this.resetting = true;
    this.stopAutosave();
    discoverInitialElements(fresh, withLaws(this.baseRules, fresh.laws, fresh.gas));
    clearSave();
    writeSave(serialize(fresh, this.tracker.toState(), 0));
    setFlag(STRAIGHT_TO_MAP);
    window.location.reload();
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
    const plan = this.time.advance(dtMs);
    if (!this.time.paused) this.orbitClock += dtSec;
    const seconds = plan.steps > 0 ? dtSec / plan.steps : 0;
    for (let i = 0; i < plan.steps; i++) step(this.world, this.rules, plan.yearsPerStep, seconds);
    // Los choques de planetas se ven en tiempo real, también en pausa.
    advanceImpacts(this.world, this.rules, dtSec);
    advanceBolides(this.world, this.rules, dtSec);
    if (!plan.stopped) this.realSpeed.tick(dtMs, plan.steps * plan.yearsPerStep);

    for (const e of drainEvents(this.world)) this.bus.publish(e);
    this.named.refresh(this.world);
    if (this.banner.flush()) {
      this.time.freeze(DISCOVERY_FREEZE_MS);
      this.sound.play('element');
    }
    this.announce(this.tracker.check(this.world.year));
    this.notices.holdMedals = this.isModal();
    this.notices.update(dtSec);
    this.banner.update(dtSec);
    this.effects.update(dtSec);
    this.fps.tick(dtMs);

    this.draw();
    this.perf.record(dtMs, performance.now() - started, plan.steps);
  }

  private count(name: string): number {
    return countOf(this.world, name);
  }

  /** Sonido, vibración y avisos que dependen de los eventos. */
  private react(e: SimEvent): void {
    switch (e.type) {
      case 'element_discovered':
        this.banner.add(Number(e.z));
        this.table.markFresh(Number(e.z), this.clock);
        break;
      case 'star_born':
        this.sound.play('ignite');
        break;
      case 'supernova':
      case 'supernova_ia':
        this.sound.play('supernova');
        vibrate([80, 40, 160]);
        break;
      case 'kilonova':
        this.sound.play('kilonova');
        vibrate([60, 30, 60, 30, 200]);
        break;
      case 'black_hole_merge':
        vibrate(400);
        break;
      case 'civ_born': {
        // Aviso con el retrato de la nueva civilización.
        const text = birthNotice(this.world, this.rules, e);
        const civ = findCiv(this.world, Number(e.id));
        if (text && civ) {
          this.notices.say(text, COLONY_NOTICE_SECONDS, (c, x, y) => drawPortrait(c, civ, x, y));
        }
        break;
      }
      case 'civ_claimed': {
        // Aviso general, en cualquier pantalla.
        const text = colonyNotice(this.world, e);
        if (text) this.notices.say(text, COLONY_NOTICE_SECONDS);
        break;
      }
      case 'chaos_event': {
        const text = chaosNotice(e);
        if (text) this.notices.say(text, COLONY_NOTICE_SECONDS);
        break;
      }
      case 'planet_steered':
      case 'civ_exodus': {
        const text = exodusNotice(e);
        if (text) this.notices.say(text, COLONY_NOTICE_SECONDS);
        break;
      }
    }
  }

  private announce(unlocks: Unlock[]): void {
    for (const u of unlocks) {
      this.notices.medal(u.def.name, u.def.lesson);
      this.sound.play('medal');
      for (const reward of u.def.unlocks) {
        const power =
          POWERS.find((p) => p.requires === reward) ??
          SURFACE_BUTTONS.find((b) => b.requires === reward);
        if (power) this.notices.say(`Nuevo poder: ${power.label}`);
      }
    }
  }

  private isLocked(p: Power): boolean {
    return !!p.requires && !this.tracker.hasReward(p.requires);
  }

  private sayLocked(p: Power): void {
    this.sayLockedReward(p.requires!);
  }

  private sayLockedReward(reward: string): void {
    const source = this.tracker.sourceOf(reward);
    this.notices.say(source ? `Se desbloquea con «${source.name}»` : 'Todavía no disponible');
  }

  private get power(): Power {
    return powerById(this.powerId) ?? POWERS[0]!;
  }

  private selectPower(p: Power): void {
    if (this.isLocked(p)) {
      this.sayLocked(p);
      return;
    }
    if (p.id === this.powerId) {
      // Tocar otra vez Pincel, Borrar o Sembrar cambia el tamaño del pincel.
      if (p.id === 'brush' || p.id === 'eraser') {
        this.brushSize = (this.brushSize + 1) % this.rules.gas.brushRadii.length;
      }
      p.onReselect?.(this.env);
    } else if (p.needsElement && this.picker.selected === null) {
      this.env.openElementPicker();
    }
    this.powerId = p.id;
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
   * Zoom de la superficie (índice en rules.surface.zoomCells) y casilla en el centro de la vista,
   * para la escena de referencia (null: lo deja como está); con `globe`, en vista de globo.
   */
  setSurfaceView(zoom: number | null, col: number | null, row: number | null, globe = false): void {
    this.surface.globe = globe;
    const cells = this.rules.surface.zoomCells;
    if (zoom !== null && Number.isFinite(zoom)) {
      this.surface.zoom = Math.max(0, Math.min(cells.length - 1, Math.round(zoom)));
    }
    const cell = cells[this.surface.zoom] ?? 4;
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
    const p = this.power;
    if (!p.tapPlanet) {
      this.openPlanetSheet(planet);
    } else if (this.isLocked(p)) {
      this.sayLocked(p);
    } else {
      p.tapPlanet(this.env, planet);
    }
  }

  private isModal(): boolean {
    return (
      this.table.open ||
      this.achievements.open ||
      this.picker.open ||
      this.diary.open ||
      this.laws.open ||
      this.menu.open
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
    this.achievements.selected = null;
    this.picker.open = false;
    this.diary.open = false;
    this.laws.open = false;
    this.menu.close();
    if (this.pausedBeforeModal === false && this.time.paused) this.time.togglePause();
    this.pausedBeforeModal = null;
  }

  private key(e: KeyboardEvent): void {
    if (this.nameDialog.isOpen) return;
    if (e.key === ' ') {
      this.time.togglePause();
      e.preventDefault();
    } else if (e.key >= '1' && e.key <= '9') {
      this.time.setSpeed(Number(e.key) - 1);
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

  /** Un pincel de terreno: pinta y cuenta lo que cambió en el planeta. */
  /** Un pincel de vida: Microbios, Animales o Tribu en esa casilla, y lo que pasó. */
  private placeLife(planet: Planet, kind: string, tile: number, opts: PlaceOptions): void {
    const host = findBody(this.world, planet.hostId);
    if (!host) return;
    const map = planetSurface(this.world, this.rules, planet, host);
    this.notices.say(
      placeLifeText(kind, placeLife(this.world, this.rules, planet, map, kind, tile, opts)),
    );
  }

  /** Un desastre de superficie: lo suelta y cuenta lo que hizo. */
  private strikeSurface(planet: Planet, kind: string, tile: number): void {
    this.notices.say(strikeText(kind, strikeSurface(this.world, this.rules, planet, kind, tile)));
  }

  private paintSurface(planet: Planet, tool: string, tiles: number[]): void {
    const result = paintSurface(this.world, this.rules, planet, tool, tiles);
    if (result.flooded) this.notices.say('¡Sin tierra! La civilización se ahoga');
    else if (result.typeChanged) this.notices.say(`Ahora es ${planetLook(planet.type).label}`);
  }

  private draw(): void {
    const { ctx, world, rules } = this;
    this.ui.reset();
    const selected = this.sheet?.kind === 'star' ? findBody(world, this.sheet.id) : undefined;
    // Con Pixi, la escena va en su lienzo, debajo: este solo lleva la interfaz.
    if (this.scene.kind === 'pixi') ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    const inSystem = !this.isModal() && !this.surface.open && this.system.open;
    this.systemScene = inSystem
      ? this.system.prepare(world, rules, this.sheet !== null, this.clock)
      : null;
    // La estrella del sistema ya no existe: se vuelve al mapa.
    if (inSystem && !this.systemScene) this.closeSystem();
    const onMap = !this.isModal() && !this.surface.open && !this.system.open;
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
      this.achievements.draw(ctx, this.ui, this.tracker, () => this.closeModals());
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
        paint: (planet, tool, tiles) => this.paintSurface(planet, tool, tiles),
        placeLife: (planet, kind, tile, opts) => this.placeLife(planet, kind, tile, opts),
        strike: (planet, kind, tile) => this.strikeSurface(planet, kind, tile),
        isLocked: (reward) => !this.tracker.hasReward(reward),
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
      const power = this.input.activePower ?? powerById(this.powerId);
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
        dropPlanet: (p, d) => this.power.dropPlanet?.(this.env, p, d),
        canDrag: () => !!this.power.dropPlanet && !this.isLocked(this.power),
        close: () => this.closeSystem(),
      },
    );
  }

  private drawPowers(): void {
    drawPowerBar(this.ctx, this.ui, {
      categories: CATEGORIES,
      activeCategory: this.category,
      powers: powersIn(this.category),
      activeId: this.powerId,
      brushSize: this.brushSize,
      brushSizes: this.rules.gas.brushRadii.length,
      isLocked: (p) => this.isLocked(p),
      onSelect: (p) => this.selectPower(p),
      onCategory: (id) => {
        this.category = id as PowerCategory;
        this.powerPage = 0;
      },
      page: this.powerPage,
      onPage: (page) => (this.powerPage = page),
    });
  }

  private drawHud(selected: Body | undefined): void {
    const { ctx, world, rules } = this;
    const onMap = !this.surface.open && !this.system.open;
    drawTimeBar(
      ctx,
      this.ui,
      this.time,
      world.year,
      this.realSpeed.yearsPerSecond,
      onMap ? { on: this.grid.open, toggle: () => this.grid.toggle() } : undefined,
    );
    drawSideButtons(ctx, this.ui, {
      table: () => this.openModal(() => (this.table.open = true)),
      achievements: () => this.openModal(() => (this.achievements.open = true)),
      diary: () => this.openModal(() => (this.diary.open = true)),
      laws: () => this.openModal(() => (this.laws.open = true)),
      menu: onMap ? () => this.openModal(() => (this.menu.open = true)) : undefined,
    });
    if (onMap) this.grid.drawLegend(ctx, this.ui, rules, !!selected);
    // Dentro de la superficie no hay poderes del mapa (llegarán sus pinceles).
    if (!this.surface.open) this.drawPowers();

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
    const actions = lawsActions(world, rules, normal, () => this.closeModals());
    this.laws.draw(this.ctx, this.ui, world.laws, normal, rules, actions);
  }

  /** Menú principal: continuar, universo nuevo, retos y códigos para compartir. */
  private drawMenu(): void {
    const actions = menuActions({
      world: this.world,
      baseRules: this.baseRules,
      notify: (text) => this.notices.say(text),
      replaceWorld: (fresh, question) => this.replaceWorld(fresh, question),
      newGame: (i) => this.newGame(i),
      close: () => this.closeModals(),
    });
    const state = {
      mapSizes: this.rules.map.sizes,
      currentSize: this.mapSizeIndex(),
      challengesReady: false,
    };
    this.menu.draw(this.ctx, this.ui, state, actions);
  }

  /** Tamaño del mapa de esta partida (índice en rules.map.sizes). */
  private mapSizeIndex(): number {
    return mapSizeIndexOf(this.rules, this.world.gas.cols, this.world.gas.rows);
  }

  /** Para depurar desde la consola del navegador. */
  describe(): string {
    return this.world.bodies
      .map((b) => `${b.id} ${b.name} ${b.type} ${b.phase} ${b.mass.toFixed(3)}`)
      .join('\n');
  }
}
