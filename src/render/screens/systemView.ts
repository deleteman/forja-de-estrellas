// Vista de sistema (Lupa): la estrella en el centro, sus planetas en órbitas circulares, el anillo
// verde de la zona templada y la línea de hielo punteada. Los planetas se tocan (ficha o poder)
// y, con Empujar, se arrastran a otra órbita. El tiempo sigue corriendo.
// Cada fotograma va en tres pasos: `prepare` (qué hay que enseñar), `paint` (la escena, con un
// Painter: la misma para Canvas y Pixi) y `drawUi` (lo que se toca y la columna de datos, en el
// lienzo de la interfaz). `draw` hace los tres sobre un mismo contexto 2D.
import { moonsOf } from '../../sim/moons';
import type { Rules } from '../../rules/config';
import { habitableZone, iceLineAU, luminosityForPhase } from '../../rules/planets';
import { orbitAllowed, type OrbitLimits } from '../../rules/multiples';
import { currentRadius, shinesOnPlanets, type Body } from '../../sim/bodies';
import type { SimEvent } from '../../sim/events';
import { planetsOf, type Belt, type Planet } from '../../sim/planets';
import { findBody, type World } from '../../sim/state';
import { drawBolides } from '../bolideLayer';
import type { Camera } from '../camera';
import { CanvasPainter } from '../canvas/CanvasPainter';
import { FlareFx } from '../flareLayer';
import { formatAU } from '../format';
import { BeltFx } from '../beltFx';
import { drawBelts, drawImpact, drawRings, isTravelling } from '../impactLayer';
import { drawLifeMarks, lifeLegend } from '../lifeMarks';
import type { Painter } from '../painter';
import { PlanetAlarms } from '../planetAlarms';
import { drawPlanet } from '../planetLook';
import { GLOBE_FROM_R, type GlobeSurface } from '../planetGlobe';
import { lastScene, sceneOf } from '../surfaceScene';
import { occludersFor, type Light, type Occluder } from '../planetShading';
import { VIEW_H, VIEW_W } from '../screen';
import { drawStar, paintRing } from '../starLayer';
import {
  EJECT_MARGIN_PX,
  distanceForRadius,
  planetPx,
  planetPosition,
  radiusForDistance,
  type SystemFrame,
} from '../systemGeometry';
import { SystemZoom } from '../systemZoom';
import { drawIcon } from '../ui/icons';
import { MIN_BUTTON, THEME, drawButton, type UiFrame } from '../ui/widgets';
import {
  companionView,
  drawFarCompanions,
  drawForbidden,
  farCompanionTargets,
  pairOffsets,
  type CompanionView,
} from './systemCompanions';
import { drawSystemInfo } from './systemInfo';
import { OrbitPhases } from '../orbitPhases';
import {
  MOON_FOCUS_ZOOM,
  moonsTappable,
  moonDrop,
  paintMoons,
  placeMoons,
  type MoonDrop,
  type PlacedMoon,
} from '../moonView';

export { starInfoLines, starKindLabel } from './systemInfo';

/** Lo que la vista necesita del juego para reaccionar a los toques. */
export interface SystemActions {
  tapPlanet(p: Planet): void;
  /** Doble toque sobre un planeta: entra en su superficie. */
  openSurface?(p: Planet): void;
  /** Tocar la estrella del centro (o su pareja cerrada): abre su ficha. */
  tapStar(host: Body): void;
  /** Tocar una compañera lejana: su vista de sistema. */
  openStar(body: Body): void;
  /** Tocar los datos del sistema (la pareja): abre la ficha del sistema. */
  openSystemSheet?(host: Body): void;
  /** Soltar un planeta arrastrado a `distanceAU` (Infinity = fuera del sistema). */
  dropPlanet(p: Planet, distanceAU: number): void;
  /** Toque sobre un cinturón (Al agujero, Atraer); solo si `canTapBelt`. */
  tapBelt?(belt: Belt): void;
  canTapBelt?(): boolean;
  /** ¿Arrastra planetas el poder activo? */
  canDrag(): boolean;
  /** Soltar una luna arrastrada (contra su planeta o fuera de él); solo si `canDragMoon`. */
  dropMoon?(moon: Planet, drop: MoonDrop): void;
  canDragMoon?(): boolean;
  close(): void;
}

/** Lo que se enseña en un fotograma de la vista de sistema (sale de `prepare`). */
export interface SystemScene {
  host: Body;
  planets: Planet[];
  f: SystemFrame;
  view: CompanionView;
  sheetOpen: boolean;
}

const STAR_PX = 6;
const HIT = 8;
/** Dos toques al mismo planeta en menos de esto (segundos) son un doble toque. */
const DOUBLE_TAP_S = 0.35;
/** Escenas de superficie que se rehacen como mucho por fotograma para los globos. */
const SCENES_PER_FRAME = 1;
/** Cada cuántos fotogramas se pone al día la superficie de un globo que ya tiene escena. */
const REFRESH_FRAMES = 20;
const BACKGROUND = '#04050c';
const ORBIT = '#1c2244';
const ZONE = '#3aff6a';
const ICE = '#7ab8ff';

export class SystemView {
  private alarms = new PlanetAlarms();
  /** Giro de cada planeta: al cambiar su velocidad sigue desde donde estaba (orbitPhases.ts). */
  private readonly phases = new OrbitPhases();
  private flares = new FlareFx();
  /** Zoom de la vista (pellizco o rueda; arrastrar el fondo la mueve). */
  readonly zoom = new SystemZoom();

  /** Eventos que se ven en esta vista (los fogonazos). */
  onEvent(e: SimEvent, clock: number): void {
    this.flares.onEvent(e, clock);
    this.beltFx.onEvent(e, clock);
  }
  private beltFx = new BeltFx();
  hostId: number | null = null;
  selectedPlanet: number | null = null;
  /** Última fase vista de la estrella y cuándo cambió (reloj real), para resaltarla. */
  private seenPhase: string | null = null;
  private phaseChangedAt = -Infinity;
  /** Lo que se arrastra; con `planet`, una luna sobre (o fuera de) ese disco y sus órbitas. */
  private drag: {
    id: number;
    sx: number;
    sy: number;
    planet?: { x: number; y: number; r: number; ring: number };
  } | null = null;
  private lastTap = { id: -1, at: -Infinity };
  /** Escenas de superficie que aún se pueden hacer en este fotograma (globeOf). */
  private sceneBudget = 0;
  private paints = 0;

  get open(): boolean {
    return this.hostId !== null;
  }

  enter(host: Body): void {
    this.hostId = host.id;
    this.selectedPlanet = null;
    this.drag = null;
    this.seenPhase = host.phase;
    this.phaseChangedAt = -Infinity;
    this.zoom.reset();
  }

  leave(): void {
    this.hostId = null;
    this.selectedPlanet = null;
    this.drag = null;
    this.zoom.reset();
  }

  /** Marco de la vista: se aparta a la izquierda si hay una ficha abierta a la derecha. */
  frame(host: Body, rules: Rules, sheetOpen: boolean, planets: Planet[]): SystemFrame {
    const baseL =
      planets[0]?.baseLuminosity ??
      luminosityForPhase('main_sequence', host.mass, rules) + (host.companionL ?? 0);
    return {
      cx: sheetOpen ? 104 : 186,
      cy: 134,
      rMin: STAR_PX + 6,
      rMax: 82,
      scale: Math.sqrt(Math.max(baseL, 1e-9)),
      mass: host.mass,
      phases: this.phases,
    };
  }

  /**
   * Lo que hay que enseñar en este fotograma, y lo que la vista recuerda de un fotograma a otro
   * (alarmas de los planetas, cambio de fase). null si la estrella ya no existe.
   */
  prepare(
    world: World,
    rules: Rules,
    sheetOpen: boolean,
    clock: number,
    orbitClock = 0,
  ): SystemScene | null {
    const host = this.hostId === null ? undefined : findBody(world, this.hostId);
    if (!host) return null;
    const planets = planetsOf(world, host.id);
    this.phases.keep(world.planets.map((p) => p.id));
    const base = this.frame(host, rules, sheetOpen, planets);
    let f = this.zoom.apply(base);
    // Tocar una luna en la ficha: la vista se acerca y sigue a su planeta mientras gira.
    const followed = planets.find((q) => q.id === this.zoom.follow);
    if (followed) {
      const [sx, sy] = planetPosition(followed, orbitClock, f, rules);
      this.zoom.centerOn(sx, sy);
      f = this.zoom.apply(base);
    } else if (this.zoom.follow !== null) this.zoom.follow = null;
    this.alarms.observe(planets, clock);
    if (this.seenPhase !== host.phase) {
      this.seenPhase = host.phase;
      this.phaseChangedAt = clock;
    }
    return { host, planets, f, view: companionView(world, rules, host), sheetOpen };
  }

  /** La escena: fondo, zonas, órbitas, estrellas, planetas y todo lo que se mueve. */
  paint(
    p: Painter,
    s: SystemScene,
    world: World,
    rules: Rules,
    clock: number,
    orbitClock: number,
  ): void {
    const { host, planets, f, view } = s;
    p.rect(0, 0, VIEW_W, VIEW_H, BACKGROUND);
    this.paintZones(p, host, rules, f, view.partner !== null);
    drawForbidden(p, view.limits, f, rules);
    for (const planet of planets) {
      paintRing(p, f.cx, f.cy, radiusForDistance(planet.distance, f, rules), ORBIT, 40);
    }
    const starPx = STAR_PX * (f.bodyScale ?? 1);
    for (const [star, ox, oy] of this.stars(s)) {
      this.paintHost(p, star, rules, f, clock, ox, oy);
      const flare = this.flares.current(star.id, clock);
      if (flare) {
        const reach = radiusForDistance(flare.reachAU, f, rules);
        this.flares.draw(p.pixels(), star.id, f.cx + ox, f.cy + oy, starPx, reach, clock);
        this.flares.drawWarning(p, star.id, f.cx + ox, f.cy + oy + starPx + 4, clock);
      }
    }
    drawFarCompanions(p, view, f, clock);
    const ctx = p.pixels();
    this.paintDisk(p, world, host, rules, f, clock);
    const belts = world.belts.filter((b) => b.hostId === host.id);
    drawBelts(ctx, belts, orbitClock, f, rules);
    // La luz sale de la estrella central; los planetas más cercanos a ella pueden tapar a otros.
    const [, hx, hy] = this.stars(s)[0]!;
    const light: Light = {
      x: f.cx + hx,
      y: f.cy + hy,
      radius: starPx,
      shines: shinesOnPlanets(host),
    };
    const placed = planets
      // El que va de camino a chocar se dibuja en su viaje (abajo), no en su órbita.
      .filter((planet) => !isTravelling(world, planet))
      .map((planet) => {
        const [sx, sy] = planetPosition(planet, orbitClock, f, rules);
        const r = planetPx(planet, f);
        return { planet, sx, sy, r, disc: { x: Math.round(sx), y: Math.round(sy), r } };
      });
    const discs = placed.map((q) => q.disc);
    this.sceneBudget = SCENES_PER_FRAME;
    this.paints++;
    for (const { planet, sx, sy, r, disc } of placed) {
      // Con zoom, lo que queda fuera de la pantalla no se pinta (sus lunas sí, que giran lejos).
      const onScreen =
        sx + r * 2 >= 0 && sx - r * 2 <= VIEW_W && sy + r * 2 >= 0 && sy - r * 2 <= VIEW_H;
      const moons = this.moonsAt(world, planet, sx, sy, r, orbitClock);
      if (onScreen) {
        // Lo que puede taparle la estrella: los planetas más cercanos a ella y sus propias lunas
        // (la sombra de una luna cae sobre su planeta, como las de las lunas de Júpiter).
        const moonDiscs: Occluder[] = moons.map((m) => ({
          x: Math.round(m.x),
          y: Math.round(m.y),
          r: Math.max(0.5, m.px / 2),
        }));
        const occluders = occludersFor(disc, [...discs, ...moonDiscs], light);
        const globe = r >= GLOBE_FROM_R ? this.globeOf(world, rules, planet) : null;
        drawPlanet(ctx, planet, sx, sy, r, clock, { light, occluders, color: BACKGROUND }, globe);
        if (planet.rings) drawRings(ctx, sx, sy, r);
      }
      drawLifeMarks(ctx, world, rules, planet, sx, sy, r, f.cx, f.cy, clock);
      const host = { x: Math.round(sx), y: Math.round(sy), r };
      paintMoons(p, moons, sx, sy, this.zoom.zoom, this.selectedPlanet, {
        light,
        host,
        color: BACKGROUND,
        clock,
      });
      if (planet.fallout !== undefined) this.alarms.drawFallout(ctx, sx, sy, r, clock);
      const nuke = this.alarms.nuke(planet.id, clock);
      if (nuke !== null) this.alarms.drawNuke(ctx, sx, sy, r, nuke);
      if (planet.bombardment === 'on') {
        this.alarms.drawBombardment(ctx, planet.id, sx, sy, r, clock);
      }
      const spark = this.alarms.beltSpark(planet.id, clock);
      const deflect = this.alarms.deflection(planet.id, clock);
      if ((spark !== null || deflect !== null) && belts.length > 0) {
        // Sale del cinturón más cercano a su órbita, por el lado del planeta.
        const belt = belts.reduce((a, b) =>
          Math.abs(b.distance - planet.distance) < Math.abs(a.distance - planet.distance) ? b : a,
        );
        const br = radiusForDistance(belt.distance, f, rules);
        const a = Math.atan2(sy - f.cy, sx - f.cx) + 0.35;
        const fromX = f.cx + Math.cos(a) * br;
        const fromY = f.cy + Math.sin(a) * br;
        if (spark !== null) this.alarms.drawBeltSpark(ctx, fromX, fromY, sx, sy, r, spark);
        if (deflect !== null) this.alarms.drawDeflection(ctx, fromX, fromY, sx, sy, r, deflect);
      }
      if (planet.radioactive || planet.fallout !== undefined) {
        drawIcon(ctx, 'radiation', Math.round(sx + r + 1), Math.round(sy - r - 7), '#ffe04a');
      }
      if (planet.id === this.selectedPlanet) paintRing(p, sx, sy, r + 3, THEME.gold, 12);
      const alarm = this.alarms.alarm(planet.id, clock);
      if (alarm !== null) this.alarms.draw(ctx, sx, sy, r, alarm, clock);
    }
    for (const impact of world.impacts) {
      if (impact.hostId === host.id) drawImpact(ctx, world, impact, orbitClock, clock, f, rules);
    }
    drawBolides(ctx, world, host.id, orbitClock, clock, f, rules);
    if (this.beltFx.active(host.id, clock)) {
      this.beltFx.draw(ctx, host.id, f, rules, clock, (id) => {
        const q = placed.find((x) => x.planet.id === id);
        return q ? [q.sx, q.sy] : null;
      });
    }
    this.paintDrag(p, rules, f, view.limits);
  }

  /** Lo que se toca (estrellas, compañeras, planetas, fondo), la columna de datos y los botones. */
  drawUi(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    s: SystemScene,
    world: World,
    rules: Rules,
    clock: number,
    orbitClock: number,
    actions: SystemActions,
  ): void {
    const { host, planets, f, view } = s;
    // Arrastrar el fondo mueve la vista (solo con zoom). Va primero: lo demás se toca antes.
    ui.panel({ x: 0, y: 0, w: VIEW_W, h: VIEW_H, onPan: (dx, dy) => this.zoom.panBy(dx, dy) });
    const starPx = STAR_PX * (f.bodyScale ?? 1);
    for (const [star, ox, oy, id] of this.stars(s)) {
      const hit = Math.max(view.partner ? HIT : HIT + 4, starPx + 2);
      ui.draggable({
        x: f.cx + ox - hit,
        y: f.cy + oy - hit,
        w: hit * 2,
        h: hit * 2,
        id,
        onTap: () => actions.tapStar(star),
      });
    }
    farCompanionTargets(ui, view, f, (b) => actions.openStar(b));
    // Los cinturones solo se tocan con un poder que hace algo con ellos: zonas a lo largo del anillo.
    if (actions.tapBelt && actions.canTapBelt?.()) {
      for (const belt of world.belts) {
        if (belt.hostId !== host.id) continue;
        const r = radiusForDistance(belt.distance, f, rules);
        const n = Math.max(8, Math.round((2 * Math.PI * r) / (2 * HIT)));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          ui.draggable({
            x: f.cx + Math.cos(a) * r - HIT,
            y: f.cy + Math.sin(a) * r - HIT,
            w: HIT * 2,
            h: HIT * 2,
            id: `belt:${belt.id}:${i}`,
            onTap: () => actions.tapBelt!(belt),
          });
        }
      }
    }
    for (const p of planets) {
      if (isTravelling(world, p)) continue;
      const [sx, sy] = planetPosition(p, orbitClock, f, rules);
      const hit = Math.max(HIT, planetPx(p, f) + 2);
      ui.draggable({
        x: sx - hit,
        y: sy - hit,
        w: hit * 2,
        h: hit * 2,
        id: `planet:${p.id}`,
        onTap: () => this.tapBody(p, clock, actions),
        onDrag: (dx, dy) => {
          if (actions.canDrag()) this.drag = { id: p.id, sx: dx, sy: dy };
        },
        onDrop: (dx, dy) => {
          this.drag = null;
          if (!actions.canDrag()) return;
          actions.dropPlanet(p, distanceForRadius(Math.hypot(dx - f.cx, dy - f.cy), f, rules));
        },
      });
    }
    // Con zoom, las lunas se tocan como un planeta más (después de los planetas: gana la más cercana).
    if (moonsTappable(this.zoom.zoom)) {
      for (const p of planets) {
        if (isTravelling(world, p)) continue;
        const [sx, sy] = planetPosition(p, orbitClock, f, rules);
        const r = planetPx(p, f);
        const moons = this.moonsAt(world, p, sx, sy, r, orbitClock);
        const planet = { x: sx, y: sy, r, ring: Math.max(r, ...moons.map((m) => m.ring)) };
        const canDrag = () => !!actions.dropMoon && !!actions.canDragMoon?.();
        for (const m of moons) {
          const hit = Math.max(HIT / 2 + 1, m.px + 2);
          ui.draggable({
            x: m.x - hit,
            y: m.y - hit,
            w: hit * 2,
            h: hit * 2,
            id: `moon:${m.moon.id}`,
            onTap: () => this.tapBody(m.moon, clock, actions),
            onDrag: (dx, dy) => {
              if (canDrag()) this.drag = { id: m.moon.id, sx: dx, sy: dy, planet };
            },
            onDrop: (dx, dy) => {
              this.drag = null;
              if (!canDrag()) return;
              const drop = moonDrop(dx, dy, planet, planet.ring, f, rules);
              if (drop.kind !== 'stay') actions.dropMoon!(m.moon, drop);
            },
          });
        }
      }
    }
    drawSystemInfo(ctx, {
      host,
      rules,
      count: planets.length,
      compact: s.sheetOpen,
      sincePhase: clock - this.phaseChangedAt,
      systemLines: view.lines,
      legend: lifeLegend(world, rules, planets),
      clock,
      ui,
      onSystem: actions.openSystemSheet && (() => actions.openSystemSheet!(host)),
    });

    // Abajo a la izquierda: arriba a la derecha lo tapan los avisos de medalla.
    const back = { x: 2, y: VIEW_H - 2 * MIN_BUTTON - 6, w: 50, h: MIN_BUTTON };
    drawButton(ctx, back, { icon: 'back', label: 'Atrás' });
    ui.button({ ...back, id: 'system:back', onPress: () => actions.close() });
    if (this.zoom.zoom > 1.01) {
      // Con zoom: un botón para volver a verlo entero, con el aumento actual.
      const reset = { x: back.x + back.w + 2, y: back.y, w: 40, h: MIN_BUTTON };
      const label = `×${this.zoom.zoom.toFixed(1).replace('.', ',')}`;
      drawButton(ctx, reset, { icon: 'lens', label });
      ui.button({ ...reset, id: 'system:zoom', onPress: () => this.zoom.reset() });
    }
  }

  /** Los tres pasos sobre un mismo contexto 2D (el render de Canvas y las pruebas). */
  draw(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    world: World,
    rules: Rules,
    clock: number,
    orbitClock: number,
    sheetOpen: boolean,
    actions: SystemActions,
  ): void {
    const scene = this.prepare(world, rules, sheetOpen, clock, orbitClock);
    if (!scene) {
      actions.close();
      return;
    }
    this.paint(new CanvasPainter(ctx), scene, world, rules, clock, orbitClock);
    this.drawUi(ctx, ui, scene, world, rules, clock, orbitClock, actions);
  }

  /**
   * La superficie de un planeta para dibujarlo como globo: la última escena hecha y, como mucho
   * SCENES_PER_FRAME por fotograma, una al día (hacer una escena cuesta; así acercarse no da tirones).
   */
  private globeOf(world: World, rules: Rules, planet: Planet): GlobeSurface | null {
    let scene = lastScene(planet.id);
    // Sin escena, en cuanto haya hueco; con ella, se pone al día por turnos (cada REFRESH_FRAMES).
    const due = !scene || (this.paints + planet.id) % REFRESH_FRAMES === 0;
    if (due && this.sceneBudget > 0) {
      this.sceneBudget--;
      scene = sceneOf(world, rules, planet) ?? scene;
    }
    return scene ? { colors: scene.colors, cols: scene.map.cols, rows: scene.map.rows } : null;
  }

  /** Toque corto: ficha (o el poder); dos seguidos sobre el mismo: su superficie. */
  private tapBody(p: Planet, clock: number, actions: SystemActions): void {
    const double = this.lastTap.id === p.id && clock - this.lastTap.at < DOUBLE_TAP_S;
    this.lastTap = double ? { id: -1, at: -Infinity } : { id: p.id, at: clock };
    if (double && actions.openSurface) actions.openSurface(p);
    else actions.tapPlanet(p);
  }

  /** Las lunas de un planeta donde se ven ahora. */
  private moonsAt(
    world: World,
    planet: Planet,
    sx: number,
    sy: number,
    r: number,
    orbitClock: number,
  ): PlacedMoon[] {
    // La que va de camino a chocar se dibuja en su viaje (impactLayer), no en su órbita.
    return placeMoons(moonsOf(world, planet.id), sx, sy, r, this.zoom.zoom, orbitClock).filter(
      (m) => !isTravelling(world, m.moon),
    );
  }

  /** Tocar una luna en la ficha de su planeta: acerca la vista, sigue al planeta y la elige. */
  focusMoon(moon: Planet): void {
    if (moon.hostPlanetId === undefined) return;
    this.zoom.focus(moon.hostPlanetId, MOON_FOCUS_ZOOM);
    this.selectedPlanet = moon.id;
  }

  /** La estrella del centro y, con pareja cerrada, las dos bailando: [cuerpo, dx, dy, id]. */
  private stars(s: SystemScene): Array<[Body, number, number, string]> {
    const { host, view } = s;
    const [hx, hy, px, py] = view.partner ? pairOffsets(host, view.partner) : [0, 0, 0, 0];
    const out: Array<[Body, number, number, string]> = [[host, hx, hy, 'system:star']];
    if (view.partner) out.push([view.partner, px, py, 'system:partner']);
    return out;
  }

  private paintZones(p: Painter, host: Body, rules: Rules, f: SystemFrame, twoSuns: boolean) {
    // Con pareja cerrada la zona templada sale del brillo de las dos.
    const L =
      luminosityForPhase(host.phase, host.mass, rules, host.phaseYears) +
      (twoSuns ? (host.companionL ?? 0) : 0);
    if (L <= 0) return;
    const [inner, outer] = habitableZone(L, rules);
    const r0 = radiusForDistance(inner, f, rules);
    const r1 = radiusForDistance(outer, f, rules);
    if (r1 > f.rMin) {
      p.annulus(f.cx, f.cy, r0, Math.max(r1, r0 + 2), ZONE, 0.22);
      paintRing(p, f.cx, f.cy, r0, ZONE, 48);
      paintRing(p, f.cx, f.cy, r1, ZONE, 48);
    }
    const ice = radiusForDistance(iceLineAU(L, rules), f, rules);
    if (ice > f.rMin) paintRing(p, f.cx, f.cy, ice, ICE, 20);
  }

  private paintHost(
    p: Painter,
    host: Body,
    rules: Rules,
    f: SystemFrame,
    t: number,
    ox = 0,
    oy = 0,
  ) {
    const base = STAR_PX * (f.bodyScale ?? 1);
    const px = host.phase === 'red_giant' ? base * 1.6 : base;
    // Una cámara fija que pone la estrella en el centro con el tamaño de la vista.
    const camera = {
      toScreen: () => [f.cx + ox, f.cy + oy] as [number, number],
      cellPx: px / Math.max(currentRadius(host, rules), 1e-3),
    } as unknown as Camera;
    drawStar(p, camera, host, rules, t);
  }

  private paintDisk(p: Painter, world: World, host: Body, rules: Rules, f: SystemFrame, t: number) {
    const disk = world.disks.find((d) => d.hostId === host.id);
    if (!disk) return;
    const k = Math.min(1, disk.seconds / rules.planets.diskSeconds);
    const n = 160;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * (1 + (i % 3));
      const r = f.rMin + (((i * 37) % 100) / 100) * (f.rMax - f.rMin);
      p.rect(
        Math.round(f.cx + Math.cos(a) * r),
        Math.round(f.cy + Math.sin(a) * r * 0.9),
        1,
        1,
        i % 4 ? '#c8a070' : '#fff0c0',
        0.8 - 0.5 * k,
      );
    }
  }

  private paintDrag(p: Painter, rules: Rules, f: SystemFrame, limits: OrbitLimits) {
    if (!this.drag) return;
    const planet = this.drag.planet;
    if (planet) {
      const drop = moonDrop(this.drag.sx, this.drag.sy, planet, planet.ring, f, rules);
      if (drop.kind === 'planet') {
        paintRing(p, planet.x, planet.y, planet.r + 2, THEME.warn, 24);
        p.text('Contra su planeta', this.drag.sx, this.drag.sy - 10, THEME.warn, 'center');
        return;
      }
      if (drop.kind === 'stay') {
        paintRing(p, planet.x, planet.y, planet.ring, THEME.gold, 24);
        return;
      }
    }
    const r = Math.hypot(this.drag.sx - f.cx, this.drag.sy - f.cy);
    const d = distanceForRadius(r, f, rules);
    if (d === Infinity) {
      p.text('¡Fuera del sistema!', this.drag.sx, this.drag.sy - 10, THEME.warn, 'center');
      paintRing(p, f.cx, f.cy, f.rMax + EJECT_MARGIN_PX, THEME.warn, 60);
      return;
    }
    // En un sistema múltiple, fuera de las órbitas estables sale despedido.
    const ok = orbitAllowed(d, limits);
    const color = ok ? THEME.gold : THEME.warn;
    paintRing(p, f.cx, f.cy, radiusForDistance(d, f, rules), color, 60);
    const label = ok ? formatAU(d) : `${formatAU(d)}: inestable`;
    p.text(label, this.drag.sx, this.drag.sy - 10, color, 'center');
  }
}
