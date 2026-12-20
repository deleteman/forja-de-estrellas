// Vista de superficie (fase 5, sección 7 del GDD): el planeta de cerca, como un mapa plano de
// casillas que da la vuelta en horizontal. Se arrastra para girarlo, el pellizco y la rueda acercan
// sin pasos (fase 11, render/surfaceLod.ts) y tiene un terminador día/noche que avanza con el tiempo. El mapa se pinta en un lienzo aparte que solo se
// rehace cuando cambian sus casillas; cada fotograma solo se copia y se oscurece la noche.
import { rules as RULES, type Rules } from '../../rules/config';
import { moonSurfaceSize } from '../../rules/moonSurfaces/registry';
import { brushTiles, seaShare, tileLevel, type SurfaceMap } from '../../rules/surface';
import {
  PAN_TOOL,
  SUPERVOLCANO_HOLD_SECONDS,
  SUPERVOLCANO_TOOL,
  isDisasterTool,
  isLifeTool,
} from '../../input/surfaceTools';
import { disasterRadius } from '../../sim/surfaceDisasters';
import { drawSurfaceToolbar } from './surfaceToolbar';
import { RANDOM_PERSONALITY, drawTribeOptions } from './tribeOptions';
import type { PlaceOptions } from '../../sim/placeLife';
import { FADE_SECONDS, SurfaceFx } from '../surfaceFx';
import { drawHistorySheet, type HistoryView } from '../ui/planetHistory';
import { drawLifeSheet, type LifeView } from '../ui/lifeTab';
import { POP_COUNTER } from '../ui/popCounter';
import { populationOf } from '../../sim/population';
import { findPlanet, planetClimate, planetName, type Planet } from '../../sim/planets';
import { findBody, type World } from '../../sim/state';
import { drawText, measureText } from '../font';
import { sceneOf, type SurfaceScene } from '../surfaceScene';
import { TEXTURE_PX, paintScene } from '../surfaceTexture';
import { paintSurfaceOverlay, townsEnv, type OverlayDraw } from '../surfaceOverlay';
import { CanvasDetail } from '../canvas/CanvasDetail';
import { CanvasPainter } from '../canvas/CanvasPainter';
import { frozenTiles } from '../surfaceWeather';
import { drawGlobe, globeFrame, globePoint, globeTile, type Globe } from '../surfaceGlobe';
import {
  bandScroll,
  isNightAt,
  nightStart,
  surfaceLayout,
  tileAt,
  tilePoint,
  wrapCols,
  type SurfaceLayout,
} from '../surfaceLayout';
import { cellRange, clampCell, closeClockOn, lodAlpha, startCell, zoomCamAt } from '../surfaceLod';
import type { Zoomable } from '../../input/pointer';
import { drawTipLabel, drawTipPortrait, tipText } from '../surfaceTip';
import { findCiv } from '../../sim/civ';
import { formatTemp } from '../format';
import { planetLook } from '../planetLook';
import { EclipseWatch, drawEclipse, drawGiantSky, skyGiant } from '../moonSky';
import { eclipseShade } from '../../rules/moons';
import { VIEW_H, VIEW_W } from '../screen';
import { MIN_BUTTON, THEME, contains, drawButton, type UiFrame } from '../ui/widgets';
import { BELOW_PAD, belowTimeBar } from '../ui/hud';
import type { Notable } from '../../sim/people/notables';
import { personNear } from '../surface/people';
import { animalNear } from '../surface/fauna';
import { ReactionFeed } from '../../sim/people/reactionFeed';
import type { SimEvent } from '../../sim/events';
import { drawAurora } from '../auroraFx';
import { drawPersonCard, PersonCard, personCardRect } from '../ui/personCard';

/** Lo que la vista necesita del juego. */
export interface SurfaceActions {
  /** Atrás: vuelve a la vista de sistema. */
  close(): void;
  /** Pinta con un pincel de terreno esas casillas del planeta. */
  paint?(planet: Planet, tool: string, tiles: number[]): void;
  /** Pone vida (Microbios, Animales, Tribu) en la casilla tocada, con lo elegido en la barra. */
  placeLife?(planet: Planet, kind: string, tile: number, opts: PlaceOptions): void;
  /** Suelta un desastre (Meteorito, Plaga, Sequía) con centro en la casilla tocada. */
  strike?(planet: Planet, kind: string, tile: number): void;
  /** Pincel Volcán pulsado SUPERVOLCANO_HOLD_SECONDS sobre una montaña: un supervolcán. */
  supervolcano?(planet: Planet, tile: number): void;
  /** ¿Falta el logro de esta recompensa? Y avisar de cuál es. */
  isLocked?(reward: string): boolean;
  sayLocked?(reward: string): void;
  /** Se ha visto un eclipse del gigante en la superficie de su luna (una vez por eclipse). */
  eclipseSeen?(planet: Planet): void;
  /**
   * Algo para los logros que solo se sabe en la vista: `person_opened` (se abre la ficha de
   * alguien) y `tame_seen` (se toca un animal domesticado de un pueblo).
   */
  extra?(type: string, data?: Record<string, unknown>): void;
}

/** Segundos que se sigue viendo un planeta que ya no está, y lo que se funde un cambio grande. */
const ENDING_SECONDS = 2.5;
/** Qué le pasó a un planeta que ya no está, mirando el diario. */
export function endingText(world: World, planetId: number): string {
  for (let i = world.journal.length - 1; i >= 0; i--) {
    const e = world.journal[i]!;
    if (e.id !== planetId) continue;
    if (e.type === 'planet_destroyed') return 'El planeta ha sido destruido';
    if (e.type === 'planet_ejected') return 'El planeta sale despedido de su sistema';
  }
  return 'El planeta se ha perdido';
}

/** Segundos que se ve el contorno del pincel tras pintar. */
const CURSOR_SECONDS = 0.4;

/** Segundos que se ve el nombre de la casilla tocada. */
const TIP_SECONDS = 2.5;

export {
  isNightAt,
  nightStart,
  surfaceLayout,
  tileAt,
  tilePoint,
  wrapCols,
  type SurfaceLayout,
} from '../surfaceLayout';

type Canvas2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Un lienzo fuera de pantalla (null en Node, como en las pruebas). */
function offscreen(w: number, h: number): OffscreenCanvas | HTMLCanvasElement | null {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

interface Painted {
  key: string;
  map: SurfaceMap;
  scene: SurfaceScene;
  colors: string[];
  /** TEXTURE_PX píxeles por casilla (con árboles, campos y casas); se amplía al copiarla. */
  image: OffscreenCanvas | HTMLCanvasElement | null;
}

/** Veces que se ha repintado un mapa (para comprobar que no se rehace en cada fotograma). */
export let surfacePaints = 0;

export class SurfaceView implements Zoomable {
  planetId: number | null = null;
  /** Píxeles por casilla en pantalla (continuo, de rules.surface.lod). */
  cell = RULES.surface.lod.startCell;
  /** Columnas y filas del mapa abierto (para el zoom, que llega entre fotogramas). */
  private size = { cols: RULES.surface.cols, rows: RULES.surface.rows };
  /** Columna que queda en el borde izquierdo (decimal: gira suave). */
  scroll = 0;
  panY = 0;
  private dragLast: [number, number] | null = null;
  private painted: Painted | null = null;
  /** La gente que el jugador cambió (world.notables), para poblar los pueblos con ella. */
  private notables: readonly Notable[] = [];
  /** Año del mundo en este fotograma (edad de la gente): world.year + pendingYears. */
  private year = 0;
  /**
   * Años acumulados que aún no han dado un paso del mundo (TimeControl.pendingYears, lo pone
   * game.ts): world.year va a saltos de stepYears y sin ellos la edad no se movería de cerca.
   */
  pendingYears = 0;
  /** La ficha de la persona tocada con Mover (fase 11, hito 5). */
  private person: PersonCard | null = null;
  /** Lo que se tocó con Mover y qué es (se calcula al tocar: lo que se mueve sigue su camino). */
  private tip: { at: number; text: string; civId?: number } | null = null;
  /** El último botón de la barra tocado (su nombre sale en un globo). */
  private toolTip: { id: string; at: number } | null = null;
  /** Herramienta elegida en la barra (Mover o un pincel) y tamaño del pincel. */
  tool = PAN_TOOL;
  brush = 1;
  /** Personalidad para el pincel Tribu (RANDOM_PERSONALITY: al azar). Se recuerda. */
  personality = RANDOM_PERSONALITY;
  toolPage = 0;
  /** Se ve como globo (proyección ortográfica) en vez de como mapa plano. */
  globe = false;
  /** Lo que se ha alejado de más bajo el zoom mínimo (camino del globo); null si nada. */
  private pulled: number | null = null;
  /** Casilla central de la última pincelada (para no repintar la misma al arrastrar). */
  private lastBrush: number | null = null;
  /** Casillas ya pintadas en esta pasada: Subir y Hundir mueven cada una un solo nivel. */
  private stroke = new Set<number>();
  private cursor: { k: number; at: number } | null = null;
  /** Pincel Volcán pulsado sobre una montaña: casilla, lo que lleva (0–1) y si ya estalló. */
  private charge: { k: number; share: number; fired: boolean } | null = null;
  /** Efectos de los cambios bruscos, el mapa de antes mientras se funde y la historia abierta. */
  private fx = new SurfaceFx();
  private eclipses = new EclipseWatch();
  /** Lo que pasa en el planeta y le llega a la gente de los pueblos (fase 11, hito 6). */
  private reactions = new ReactionFeed();
  private previous: Painted | null = null;
  private fading: { painted: Painted; at: number } | null = null;
  /** El planeta ya no está (destruido, expulsado): se ve unos segundos antes de salir. */
  private ending: { at: number } | null = null;
  historyOpen = false;
  /**
   * El suelo lo dibuja otro render debajo (Pixi, con tiles): aquí no se pinta ni el fondo ni el
   * mapa de colores, solo lo que va encima (lo que se mueve, nubes, noche, efectos, interfaz).
   */
  baseElsewhere = false;
  private historyView: HistoryView = { page: 0 };
  /** Pestaña Vida abierta (estadísticas y población del planeta). */
  lifeOpen = false;
  private lifeView: LifeView = { page: 0 };
  /** El suelo de cerca a 48 px cuando el mapa lo pinta el Canvas (con Pixi lo hace PixiSurface). */
  private detail = new CanvasDetail();

  get open(): boolean {
    return this.planetId !== null;
  }

  /** Cada evento del diario (lo suscribe game.ts): los que son reacciones llegan a la gente. */
  onEvent(e: SimEvent): void {
    if (this.open) this.reactions.onEvent(e);
  }

  enter(p: Planet): void {
    if (this.planetId !== p.id) {
      this.scroll = 0;
      this.panY = 0;
      const s = RULES.surface;
      this.size = p.moon ? moonSurfaceSize() : { cols: s.cols, rows: s.rows };
      this.cell = startCell(this.size.cols, s.cols, s.lod);
      this.pulled = null;
    }
    if (this.planetId !== p.id) {
      this.painted = null;
      this.previous = null;
      this.fading = null;
      this.historyOpen = false;
      this.historyView = { page: 0 };
      this.lifeOpen = false;
      this.lifeView = { page: 0 };
      this.person = null;
      this.detail.reset();
    }
    this.planetId = p.id;
    this.dragLast = null;
    this.tip = null;
    this.lastBrush = null;
    this.ending = null;
  }

  /**
   * El zoom del pellizco y la rueda: el tamaño de la casilla. Al alejar más allá del mínimo, lo que
   * se tira de más (`pulled`) se acumula y al pasar `lod.globeBelow` × el mínimo se pasa al globo;
   * en el globo, acercar vuelve al plano (con la casilla mínima).
   */
  get zoom(): number {
    if (this.globe) return this.minCell() * RULES.surface.lod.globeBelow;
    return this.pulled ?? this.cell;
  }

  private minCell(): number {
    return cellRange(this.size.cols, RULES.surface.cols, RULES.surface.lod).min;
  }

  /** Acerca o aleja dejando quieto el punto del mapa que hay bajo (sx, sy). */
  zoomAt(sx: number, sy: number, zoom: number): void {
    const lod = RULES.surface.lod;
    const min = this.minCell();
    if (this.globe) {
      if (zoom > this.zoom) {
        this.globe = false;
        this.pulled = null;
      }
      return;
    }
    this.pulled = zoom < min ? zoom : null;
    if (this.pulled !== null && this.pulled <= min * lod.globeBelow) {
      this.globe = true;
      this.pulled = null;
    }
    const { cols, rows } = this.size;
    const cell = clampCell(zoom, cols, RULES.surface.cols, lod);
    const cam = zoomCamAt(this, sx, sy, cell, cols, rows);
    this.cell = cam.cell;
    this.scroll = cam.scroll;
    this.panY = cam.panY;
  }

  /** Mueve la vista (dos dedos o botón derecho): gira en horizontal y baja o sube. */
  panBy(dsx: number, dsy: number): void {
    const { cols, rows } = this.size;
    this.scroll = wrapCols(this.scroll - dsx / this.cell, cols);
    // En el globo solo gira.
    if (this.globe) return;
    this.panY = surfaceLayout(this.cell, cols, rows, this.panY + dsy).top;
  }

  /** ¿Manda el reloj cercano? Con el mapa de cerca, no en el globo ni mientras acaba. */
  get closeClock(): boolean {
    if (!this.open || this.globe || this.ending) return false;
    return closeClockOn(this.cell, RULES.surface.lod);
  }

  /** Lo que recibe el pellizco y la rueda ahora (null con una ficha abierta). */
  zoomable(): Zoomable | null {
    if (!this.open || this.historyOpen || this.lifeOpen || this.ending) return null;
    return this;
  }

  leave(): void {
    this.planetId = null;
    this.pulled = null;
    this.dragLast = null;
    this.tip = null;
    this.ending = null;
    this.fading = null;
    this.historyOpen = false;
    this.lifeOpen = false;
    this.person = null;
  }

  /**
   * Lo que necesita otro render para dibujar el suelo en este fotograma, o null si no hay (sin
   * planeta, gigante de bandas o globo: esos los sigue pintando el Canvas).
   */
  baseFrame(
    world: World,
    rules: Rules,
    clock: number,
    dayClock: number,
  ): {
    scene: SurfaceScene;
    planetId: number;
    cell: number;
    top: number;
    scroll: number;
    shake: [number, number];
    globe: { frame: Globe; center: number; night: number } | null;
    overlay: OverlayDraw;
  } | null {
    const planet = this.planetId === null ? undefined : findPlanet(world, this.planetId);
    if (!planet) return null;
    this.notables = world.notables;
    this.year = world.year + this.pendingYears;
    this.reactions.world = world;
    this.reactions.rules = rules;
    this.reactions.now = dayClock;
    const painted = this.mapFor(world, rules, planet);
    if (!painted) return null;
    const { cols, rows } = painted.map;
    const cell = this.cell;
    const layout = surfaceLayout(cell, cols, rows, this.panY);
    // Lo que se funde tras un cambio grande lo lleva el otro render con sus tiles.
    this.fx.observe(planet, painted.scene, clock);
    return {
      scene: painted.scene,
      planetId: planet.id,
      cell,
      top: layout.top,
      scroll: this.scroll,
      shake: this.fx.shake(clock),
      globe: this.globe
        ? {
            frame: globeFrame(),
            center: wrapCols(this.scroll + VIEW_W / (2 * cell), cols),
            night: nightStart(dayClock, rules, cols),
          }
        : null,
      overlay: this.overlayDraw(
        painted.scene,
        layout,
        rules,
        clock,
        dayClock,
        world.mapSeed,
        lodAlpha('tiles', cell, rules.surface.lod) >= 0.5 && !painted.map.banded,
      ),
    };
  }

  /** El mapa del planeta, repintado solo si ha cambiado algo que se ve. */
  mapFor(world: World, rules: Rules, p: Planet): Painted | null {
    const scene = sceneOf(world, rules, p);
    if (!scene) return null;
    if (this.painted?.key === scene.key) return this.painted;
    surfacePaints++;
    const { map, colors } = scene;
    this.size = { cols: map.cols, rows: map.rows };
    const image = offscreen(map.cols * TEXTURE_PX, map.rows * TEXTURE_PX);
    const c = image?.getContext('2d') as Canvas2D | null | undefined;
    if (c) paintScene(c, scene, TEXTURE_PX);
    this.previous = this.painted;
    this.painted = { key: scene.key, map, scene, colors, image: c ? image : null };
    return this.painted;
  }

  draw(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    world: World,
    rules: Rules,
    clock: number,
    dayClock: number,
    actions: SurfaceActions,
  ): void {
    this.notables = world.notables;
    this.year = world.year + this.pendingYears;
    this.reactions.world = world;
    this.reactions.rules = rules;
    this.reactions.now = dayClock;
    const planet = this.planetId === null ? undefined : findPlanet(world, this.planetId);
    const host = planet ? findBody(world, planet.hostId) : undefined;
    const painted = planet ? this.mapFor(world, rules, planet) : null;
    if (!planet || !host || !painted) {
      if (!this.drawEnding(ctx, ui, world, rules, clock, dayClock)) actions.close();
      return;
    }
    const { map } = painted;
    const layout = surfaceLayout(this.cell, map.cols, map.rows, this.panY);
    this.panY = layout.top;
    if (this.fx.observe(planet, painted.scene, clock) && this.previous && !map.banded) {
      this.fading = { painted: this.previous, at: clock };
    }

    if (!this.baseElsewhere) {
      ctx.fillStyle = '#04050c';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    ui.panel({ x: 0, y: 0, w: VIEW_W, h: VIEW_H });
    const [shx, shy] = this.fx.shake(clock);
    // En el globo, la columna de frente es la que estaría en medio del mapa plano.
    const g = globeFrame();
    const center = wrapCols(this.scroll + VIEW_W / (2 * layout.cell), map.cols);
    ctx.save();
    ctx.translate(shx, shy);
    const night = nightStart(dayClock, rules, map.cols);
    // Con el suelo en otro render, también el globo lo dibuja él.
    const onGlobe =
      this.globe &&
      (this.baseElsewhere ||
        drawGlobe(ctx, painted.scene.colors, map.cols, map.rows, g, center, (i) =>
          isNightAt(i, night, map.cols),
        ));
    // Con el suelo en otro render (Pixi), lo de encima lo pinta también él (baseFrame).
    if (!onGlobe && !this.baseElsewhere) {
      this.drawMap(ctx, painted, layout, rules, clock, dayClock, world.mapSeed);
    }
    ctx.restore();
    // Luna de un gigante: el gigante en el cielo del globo y, una vez por vuelta, su eclipse.
    const giant = skyGiant(world, planet);
    if (giant) {
      if (this.globe) drawGiantSky(ctx, g, planetLook(giant.type).color, VIEW_W, VIEW_H);
      const mapArea = { x: 0, y: layout.top, w: VIEW_W, h: map.rows * layout.cell };
      drawEclipse(ctx, eclipseShade(dayClock, rules.surface.daySeconds), this.globe ? g : mapArea);
      if (this.eclipses.fresh(planet.id, dayClock, rules.surface.daySeconds)) {
        actions.eclipseSeen?.(planet);
      }
    }
    // La aurora de un fogonazo que llega a este planeta.
    const sky = this.reactions.skyAt(planet.id, dayClock);
    if (sky) drawAurora(ctx, sky, { x: 0, y: 0, w: VIEW_W, h: VIEW_H }, dayClock);
    this.fx.drawFlash(ctx, VIEW_W, VIEW_H, clock);
    // Casilla y punto bajo el dedo, en el globo o en el mapa plano.
    const under = (sx: number, sy: number) =>
      this.globe
        ? globeTile(sx, sy, g, center, map.cols, map.rows)
        : tileAt(sx, sy, layout, this.scroll, map.cols, map.rows);
    const pointUnder = (sx: number, sy: number) =>
      this.globe
        ? globePoint(sx, sy, g, center, map.cols, map.rows)
        : tilePoint(sx, sy, layout, this.scroll, map.cols, map.rows);

    // Con Mover, todo el mapa se arrastra para girarlo y un toque dice qué hay en la casilla; con
    // un pincel, tocar o arrastrar pinta. Los gigantes no tienen suelo: solo se giran.
    // Los de vida se ponen con un toque en una casilla; arrastrar con ellos no hace nada.
    const placing = isLifeTool(this.tool) && !map.banded && !!actions.placeLife;
    const striking = isDisasterTool(this.tool) && !map.banded && !!actions.strike;
    const painting =
      this.tool !== PAN_TOOL && !placing && !striking && !map.banded && !!actions.paint;
    const radii = rules.surface.brushRadii;
    const paintAt = (k: number | null) => {
      if (k === null || k === this.lastBrush) return;
      this.lastBrush = k;
      this.cursor = { k, at: clock };
      const radius = radii[Math.min(this.brush, radii.length - 1)] ?? 0;
      const tiles = brushTiles(k, radius, map.cols, map.rows).filter((t) => !this.stroke.has(t));
      for (const t of tiles) this.stroke.add(t);
      if (tiles.length > 0) actions.paint?.(planet, this.tool, tiles);
    };
    if (!this.historyOpen && !this.lifeOpen)
      ui.draggable({
        x: 0,
        y: 0,
        w: VIEW_W,
        h: VIEW_H,
        id: 'surface:map',
        onTap: (sx = 0, sy = 0) => {
          // Lo que cae sobre la ficha de una persona es de la ficha, no del mapa de detrás.
          if (this.person && contains(personCardRect(), sx, sy)) return;
          const k = under(sx, sy);
          // Si la pulsación larga ya hizo estallar la montaña, soltar no pinta además un volcán.
          const fired = this.charge?.fired === true;
          this.charge = null;
          if (fired) return;
          if (striking) {
            if (k !== null) {
              this.cursor = { k, at: clock };
              actions.strike?.(planet, this.tool, k);
            }
          } else if (placing) {
            if (k !== null) {
              this.cursor = { k, at: clock };
              const chosen = this.personality;
              actions.placeLife?.(planet, this.tool, k, {
                ...(chosen !== RANDOM_PERSONALITY ? { personality: chosen } : {}),
              });
            }
          } else if (painting) {
            this.lastBrush = null;
            this.stroke.clear();
            paintAt(k);
            this.lastBrush = null;
            this.stroke.clear();
          } else {
            const pt = pointUnder(sx, sy);
            // Una ciudad tocada enseña además el retrato de su gente.
            const town = k !== null ? painted.scene.decor.urban[k] : 0;
            // Una persona tocada abre su ficha.
            const near =
              pt && !this.globe
                ? personNear(painted.scene, pt[0], pt[1], Math.max(0.8, 8 / layout.cell))
                : null;
            if (near) {
              const civId = painted.scene.decor.urban[near.crowd.tile] ?? 0;
              this.person = new PersonCard(near.crowd, near.person, civId);
              this.historyOpen = false;
              this.lifeOpen = false;
              actions.extra?.('person_opened', { planetId: planet.id });
              // Su ficha ya lo dice todo: sin el globo de la casilla (retrato, nombre y oficio).
              this.tip = null;
              return;
            }
            const animal =
              pt && !this.globe
                ? animalNear(painted.scene, pt[0], pt[1], Math.max(0.8, 8 / layout.cell))
                : null;
            if (animal?.group.tame) {
              actions.extra?.('tame_seen', { planetId: planet.id, species: animal.species.id });
            }
            this.tip = pt && {
              ...(town ? { civId: town } : {}),
              at: clock,
              text: tipText(
                world,
                rules,
                painted.scene,
                planet,
                pt[0],
                pt[1],
                dayClock,
                layout.cell,
              ),
            };
          }
        },
        onDrag: (sx, sy) => {
          if (painting) {
            paintAt(under(sx, sy));
            return;
          }
          if (placing) return;
          if (this.dragLast) {
            // En el globo, arrastrar de un borde al otro da media vuelta.
            const perPx = this.globe ? map.cols / (2 * g.r) / 2 : 1 / layout.cell;
            this.scroll = wrapCols(this.scroll - (sx - this.dragLast[0]) * perPx, map.cols);
            if (!this.globe) this.panY += sy - this.dragLast[1];
          }
          this.dragLast = [sx, sy];
        },
        onDrop: () => {
          this.dragLast = null;
          this.lastBrush = null;
          this.stroke.clear();
          this.charge = null;
        },
        onHold: (sx, sy, heldSec) => {
          if (!painting || this.tool !== SUPERVOLCANO_TOOL || !actions.supervolcano) return;
          if (this.charge?.fired) return;
          const k = under(sx, sy);
          if (k === null || tileLevel(map.rel[k]!, rules.surface) !== 'mountain') {
            this.charge = null;
            return;
          }
          const share = Math.min(1, heldSec / SUPERVOLCANO_HOLD_SECONDS);
          this.charge = { k, share, fired: share >= 1 };
          if (share >= 1) actions.supervolcano(planet, k);
        },
      });
    if (!onGlobe) this.drawCursor(ctx, layout, map, rules, clock);
    if (!onGlobe && this.charge && !this.charge.fired) this.drawCharge(ctx, layout, map);

    this.drawInfo(ctx, world, rules, planet, painted.scene, clock);
    this.drawTip(ctx, world, clock);

    const back = { x: 2, y: VIEW_H - 2 * MIN_BUTTON - 6, w: 50, h: MIN_BUTTON };
    drawButton(ctx, back, { icon: 'back', label: 'Atrás' });
    ui.button({ ...back, id: 'surface:back', onPress: () => actions.close() });
    const openHistory = () => {
      this.historyOpen = true;
      this.lifeOpen = false;
      this.historyView.page = 0;
    };
    const history = { x: 2, y: back.y - MIN_BUTTON - 2, w: 50, h: MIN_BUTTON };
    drawButton(ctx, history, { icon: 'book', label: 'Historia', active: this.historyOpen });
    ui.button({
      ...history,
      id: 'surface:history',
      onPress: () => (this.historyOpen ? (this.historyOpen = false) : openHistory()),
    });
    const life = { x: 2, y: history.y - MIN_BUTTON - 2, w: 50, h: MIN_BUTTON };
    drawButton(ctx, life, { icon: 'leaf', label: 'Vida', active: this.lifeOpen });
    ui.button({
      ...life,
      id: 'surface:life',
      onPress: () => {
        this.lifeOpen = !this.lifeOpen;
        this.historyOpen = false;
        this.lifeView.page = 0;
      },
    });
    this.fx.drawBanner(ctx, ui, clock, 46, openHistory);
    // Con la ficha de una persona abierta no hay barra: quedaría debajo de la ficha.
    if (!map.banded && actions.paint && !this.person) {
      drawSurfaceToolbar(ctx, ui, {
        tool: this.tool,
        brush: this.brush,
        brushSizes: radii.length,
        page: this.toolPage,
        onTool: (id) => (this.tool = id),
        onBrush: (i) => (this.brush = i),
        onPage: (page) => (this.toolPage = page),
        tip: this.toolTip,
        now: clock,
        onTip: (id) => (this.toolTip = { id, at: clock }),
        ...(actions.isLocked && { isLocked: (r: string) => actions.isLocked!(r) }),
        ...(actions.sayLocked && { onLocked: (r: string) => actions.sayLocked!(r) }),
      });
    }
    // Sin botón Globo (20 dic): alejarse del todo pasa al globo y acercarse vuelve al plano.
    if (this.tool === 'tribe' && !map.banded && actions.placeLife) {
      drawTribeOptions(ctx, ui, rules, back.x + back.w + 4, this.personality, (id) => {
        this.personality = id;
      });
    }
    if (this.historyOpen) {
      drawHistorySheet(ctx, ui, planet, this.historyView, () => (this.historyOpen = false));
    }
    if (this.lifeOpen) {
      drawLifeSheet(ctx, ui, world, rules, planet, painted.scene, this.lifeView, clock, () => {
        this.lifeOpen = false;
      });
    }
    if (this.person && !this.historyOpen && !this.lifeOpen) {
      drawPersonCard(ctx, ui, world, this.person, clock, () => (this.person = null));
    }
  }

  /** El mapa con su noche, sus ciudades, las ruinas y, si cambió mucho, el de antes fundiéndose. */
  private drawMap(
    ctx: CanvasRenderingContext2D,
    painted: Painted,
    layout: SurfaceLayout,
    rules: Rules,
    clock: number,
    dayClock: number,
    seed = 0,
  ): void {
    const { map } = painted;
    const prevSmoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    if (map.banded) this.drawBands(ctx, painted, layout, rules, dayClock);
    else this.drawWrapped(ctx, painted, layout, 0, map.rows, this.scroll);
    const fade = this.fading ? (clock - this.fading.at) / FADE_SECONDS : 1;
    if (this.fading && fade < 1 && this.fading.painted.map.cols === map.cols) {
      ctx.globalAlpha = 1 - fade;
      this.drawWrapped(ctx, this.fading.painted, layout, 0, map.rows, this.scroll);
      ctx.globalAlpha = 1;
    } else this.fading = null;
    ctx.imageSmoothingEnabled = prevSmoothing;
    const overlay = this.overlayDraw(painted.scene, layout, rules, clock, dayClock, seed, false);
    // De cerca, el suelo a 48 px con las hojas de art/terreno/ (y el de los pueblos dentro).
    const townBaked = this.detail.draw(ctx, {
      scene: painted.scene,
      seed,
      planetId: this.planetId ?? 0,
      view: {
        cell: layout.cell,
        top: layout.top,
        scroll: this.scroll,
        viewW: VIEW_W,
        viewH: VIEW_H,
      },
      surface: rules.surface,
      towns: townsEnv(overlay),
      frozen: frozenTiles(painted.scene, dayClock, rules),
    });
    paintSurfaceOverlay(new CanvasPainter(ctx), {
      ...overlay,
      townBaked,
      seasonsInGround: townBaked,
    });
  }

  /** Lo que necesita paintSurfaceOverlay en este fotograma. */
  private overlayDraw(
    scene: SurfaceScene,
    layout: SurfaceLayout,
    rules: Rules,
    clock: number,
    dayClock: number,
    seed: number,
    tiled: boolean,
  ): OverlayDraw {
    return {
      scene,
      rules,
      top: layout.top,
      cell: layout.cell,
      scroll: this.scroll,
      viewW: VIEW_W,
      dayClock,
      clock,
      seed,
      planetId: this.planetId ?? 0,
      painting: this.tool !== PAN_TOOL,
      tiled,
      fx: this.fx,
      notables: this.notables,
      year: this.year,
      reactions: this.reactions,
    };
  }

  /**
   * El planeta ya no está: se sigue viendo su último mapa unos segundos, con el destello y el
   * aviso de lo que le pasó, y se oscurece. Devuelve false cuando hay que salir.
   */
  private drawEnding(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    world: World,
    rules: Rules,
    clock: number,
    dayClock: number,
  ): boolean {
    const painted = this.painted;
    if (!painted || this.planetId === null) return false;
    if (!this.ending) {
      this.ending = { at: clock };
      this.historyOpen = false;
      this.fx.announce(endingText(world, this.planetId), true, clock);
    }
    const t = (clock - this.ending.at) / ENDING_SECONDS;
    if (t >= 1) return false;
    const { map } = painted;
    const layout = surfaceLayout(this.cell, map.cols, map.rows, this.panY);
    if (!this.baseElsewhere) {
      ctx.fillStyle = '#04050c';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    ui.panel({ x: 0, y: 0, w: VIEW_W, h: VIEW_H });
    const [shx, shy] = this.fx.shake(clock);
    ctx.save();
    ctx.translate(shx, shy);
    this.drawMap(ctx, painted, layout, rules, clock, dayClock);
    ctx.restore();
    // Se va apagando hasta el negro.
    ctx.fillStyle = `rgba(4, 5, 12, ${Math.min(1, t * 1.2).toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    this.fx.drawFlash(ctx, VIEW_W, VIEW_H, clock);
    this.fx.drawBanner(ctx, ui, clock, 46, () => undefined);
    return true;
  }

  /** Copia las filas [j0, j1) del mapa, repitiéndolas a lo ancho para que dé la vuelta. */
  private drawWrapped(
    ctx: CanvasRenderingContext2D,
    painted: Painted,
    layout: SurfaceLayout,
    j0: number,
    j1: number,
    scroll: number,
  ): void {
    const { map } = painted;
    const x0 = -Math.round(wrapCols(scroll, map.cols) * layout.cell);
    for (let x = x0; x < VIEW_W; x += layout.mapW) {
      const y = Math.round(layout.top + j0 * layout.cell);
      if (painted.image) {
        ctx.drawImage(
          painted.image,
          0,
          j0 * TEXTURE_PX,
          map.cols * TEXTURE_PX,
          (j1 - j0) * TEXTURE_PX,
          x,
          y,
          layout.mapW,
          (j1 - j0) * layout.cell,
        );
      } else {
        paintTiles(
          ctx,
          painted.colors.slice(j0 * map.cols, j1 * map.cols),
          map.cols,
          x,
          y,
          layout.cell,
        );
      }
    }
  }

  /** El contorno del pincel donde se acaba de pintar (se apaga enseguida). */
  private drawCursor(
    ctx: CanvasRenderingContext2D,
    layout: SurfaceLayout,
    map: SurfaceMap,
    rules: Rules,
    clock: number,
  ): void {
    if (!this.cursor || clock - this.cursor.at > CURSOR_SECONDS) return;
    const radii = rules.surface.brushRadii;
    // Los de vida marcan una sola casilla.
    const r = isLifeTool(this.tool)
      ? 0
      : (disasterRadius(this.tool, rules) ?? radii[Math.min(this.brush, radii.length - 1)] ?? 0);
    const i = this.cursor.k % map.cols;
    const j = Math.floor(this.cursor.k / map.cols);
    const size = (2 * r + 1) * layout.cell;
    const x0 = (wrapCols(i - r - this.scroll, map.cols) - map.cols) * layout.cell;
    const y = layout.top + (j - r) * layout.cell;
    ctx.globalAlpha = 1 - (clock - this.cursor.at) / CURSOR_SECONDS;
    ctx.fillStyle = THEME.gold;
    for (let x = Math.round(x0); x < VIEW_W; x += layout.mapW) {
      ctx.fillRect(x, y, size, 1);
      ctx.fillRect(x, y + size - 1, size, 1);
      ctx.fillRect(x, y, 1, size);
      ctx.fillRect(x + size - 1, y, 1, size);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Lo que lleva cargado el supervolcán: un anillo de puntos alrededor de la montaña que se va
   * completando y se pone al rojo, para que se sepa que hay que seguir apretando.
   */
  private drawCharge(ctx: CanvasRenderingContext2D, layout: SurfaceLayout, map: SurfaceMap): void {
    const c = this.charge!;
    const i = c.k % map.cols;
    const j = Math.floor(c.k / map.cols);
    const cy = layout.top + (j + 0.5) * layout.cell;
    const radius = Math.max(6, layout.cell * 2);
    const n = 24;
    const lit = Math.ceil(n * c.share);
    for (
      let x0 = (wrapCols(i - this.scroll, map.cols) + 0.5) * layout.cell - layout.mapW;
      x0 < VIEW_W + radius;
      x0 += layout.mapW
    ) {
      for (let s = 0; s < n; s++) {
        const a = -Math.PI / 2 + (s / n) * Math.PI * 2;
        ctx.fillStyle =
          s < lit ? (c.share > 0.75 ? '#ff4a1a' : '#ff9a3a') : 'rgba(255,255,255,0.35)';
        ctx.fillRect(
          Math.round(x0 + Math.cos(a) * radius),
          Math.round(cy + Math.sin(a) * radius),
          1,
          1,
        );
      }
    }
  }

  /** Un gigante: cada banda corre a su velocidad, unas hacia un lado y otras hacia el otro. */
  private drawBands(
    ctx: CanvasRenderingContext2D,
    painted: Painted,
    layout: SurfaceLayout,
    rules: Rules,
    time: number,
  ): void {
    const s = rules.surface;
    const { cols, rows } = painted.map;
    const rowsPerBand = Math.max(1, s.bandRows);
    for (let j = 0; j < rows; j += rowsPerBand) {
      const band = Math.floor(j / rowsPerBand);
      const end = Math.min(rows, j + rowsPerBand);
      this.drawWrapped(ctx, painted, layout, j, end, bandScroll(band, this.scroll, time, cols, s));
    }
  }

  private drawInfo(
    ctx: CanvasRenderingContext2D,
    world: World,
    rules: Rules,
    planet: Planet,
    scene: SurfaceScene,
    clock: number,
  ): void {
    const { map } = scene;
    const host = findBody(world, planet.hostId);
    const x = 4;
    const y = belowTimeBar();
    const lines: Array<{ text: string; color: string }> = [
      { text: planetLook(planet.type).label, color: THEME.text },
    ];
    const add = (text: string, color: string = THEME.text) => lines.push({ text, color });
    if (host) add(formatTemp(planetClimate(planet, host, rules).tempK));
    if (!map.banded) add(`Mar ${Math.round(seaShare(map) * 100)} %`);
    // Población: inteligentes si hay; si no, animales.
    if (planet.life && !map.banded) {
      const pop = populationOf(world, rules, planet, scene.layer);
      const who = pop.intelligent > 0 ? 'Pobl.' : 'Animales';
      const n = POP_COUNTER.read(
        `surface:${planet.id}`,
        pop.intelligent > 0 ? pop.intelligent : pop.animals,
        clock,
        rules,
      );
      if (pop.intelligent > 0 || pop.animals > 0) add(`${who} ${n.text}`, n.color);
    }
    const w =
      Math.max(measureText(planetName(planet)), ...lines.map((l) => measureText(l.text))) + 6;
    ctx.fillStyle = 'rgba(4, 5, 12, 0.7)';
    ctx.fillRect(x - BELOW_PAD, y - BELOW_PAD, w, 10 + lines.length * 8);
    drawText(ctx, planetName(planet), x, y, THEME.gold);
    lines.forEach((line, i) => drawText(ctx, line.text, x, y + 10 + i * 8, line.color));
  }

  /** El nombre de la casilla tocada, junto al borde de abajo. */
  private drawTip(ctx: CanvasRenderingContext2D, world: World, clock: number): void {
    if (!this.tip || clock - this.tip.at > TIP_SECONDS) return;
    drawTipLabel(ctx, this.tip.text);
    const civ = findCiv(world, this.tip.civId);
    if (civ) drawTipPortrait(ctx, civ);
  }
}

/** Pinta casillas de `cell` píxeles a partir de (x, y), fila a fila de `cols`. */
function paintTiles(
  ctx: Canvas2D,
  colors: readonly string[],
  cols: number,
  x: number,
  y: number,
  cell: number,
): void {
  for (let k = 0; k < colors.length; k++) {
    ctx.fillStyle = colors[k]!;
    ctx.fillRect(x + (k % cols) * cell, y + Math.floor(k / cols) * cell, cell, cell);
  }
}
