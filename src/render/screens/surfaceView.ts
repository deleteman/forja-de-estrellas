// Vista de superficie (fase 5, sección 7 del GDD): el planeta de cerca, como un mapa plano de
// casillas que da la vuelta en horizontal. Se arrastra para girarlo, tiene dos zooms y un
// terminador día/noche que avanza con el tiempo. El mapa se pinta en un lienzo aparte que solo se
// rehace cuando cambian sus casillas; cada fotograma solo se copia y se oscurece la noche.
import type { Rules } from '../../rules/config';
import { biomeIndex, brushTiles, seaShare, type SurfaceMap } from '../../rules/surface';
import { PAN_TOOL, isDisasterTool, isLifeTool } from '../../input/surfaceTools';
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
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { sceneOf, type SurfaceScene } from '../surfaceScene';
import { TEXTURE_PX, paintScene } from '../surfaceTexture';
import { drawLifeDetails } from '../surfaceCreatures';
import { drawClouds, drawSeasons } from '../surfaceWeather';
import { drawGlobe, globeFrame, globePoint, globeTile } from '../surfaceGlobe';
import { cloudCover } from '../../rules/weather';
import { drawTipLabel, drawTipPortrait, tipText } from '../surfaceTip';
import { findCiv } from '../../sim/civ';
import { formatTemp } from '../format';
import { planetLook } from '../planetLook';
import { VIEW_H, VIEW_W } from '../screen';
import { MIN_BUTTON, THEME, drawButton, type UiFrame } from '../ui/widgets';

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
  /** ¿Falta el logro de esta recompensa? Y avisar de cuál es. */
  isLocked?(reward: string): boolean;
  sayLocked?(reward: string): void;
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

/** Dónde va el mapa en pantalla con `cell` píxeles por casilla. */
export interface SurfaceLayout {
  cell: number;
  mapW: number;
  mapH: number;
  /** Fila de pantalla de la parte de arriba del mapa. */
  top: number;
}

/**
 * Si el mapa cabe de alto, va centrado; si no (zoom ×2), `panY` lo mueve sin dejar ver por
 * encima ni por debajo.
 */
export function surfaceLayout(cell: number, cols: number, rows: number, panY = 0): SurfaceLayout {
  const mapW = cols * cell;
  const mapH = rows * cell;
  const top =
    mapH <= VIEW_H
      ? Math.floor((VIEW_H - mapH) / 2)
      : Math.round(Math.max(VIEW_H - mapH, Math.min(0, panY)));
  return { cell, mapW, mapH, top };
}

/** Lleva un desplazamiento horizontal (en casillas) a [0, cols). */
export function wrapCols(x: number, cols: number): number {
  return ((x % cols) + cols) % cols;
}

/** Primera columna de la noche: medio planeta a oscuras que da una vuelta cada daySeconds. */
export function nightStart(time: number, rules: Rules, cols: number): number {
  return wrapCols((time / Math.max(1e-6, rules.surface.daySeconds)) * cols, cols);
}

/** ¿Es de noche en la columna i? */
export function isNightAt(i: number, start: number, cols: number): boolean {
  return wrapCols(i - start, cols) < cols / 2;
}

/** El punto del mapa (casillas con decimales) bajo un punto de la pantalla, o null si fuera. */
export function tilePoint(
  sx: number,
  sy: number,
  layout: SurfaceLayout,
  scroll: number,
  cols: number,
  rows: number,
): [number, number] | null {
  const y = (sy - layout.top) / layout.cell;
  if (y < 0 || y >= rows) return null;
  return [wrapCols(sx / layout.cell + scroll, cols), y];
}

/** La casilla bajo un punto de la pantalla (null si cae fuera del mapa). */
export function tileAt(
  sx: number,
  sy: number,
  layout: SurfaceLayout,
  scroll: number,
  cols: number,
  rows: number,
): number | null {
  const j = Math.floor((sy - layout.top) / layout.cell);
  if (j < 0 || j >= rows) return null;
  const i = Math.floor(wrapCols(sx / layout.cell + scroll, cols));
  return j * cols + i;
}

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
  /** Casillas de cráter (se calculan la primera vez que hacen falta). */
  craters?: number[];
}

/** Veces que se ha repintado un mapa (para comprobar que no se rehace en cada fotograma). */
export let surfacePaints = 0;

export class SurfaceView {
  planetId: number | null = null;
  /** Índice en rules.surface.zoomCells. */
  zoom = 0;
  /** Columna que queda en el borde izquierdo (decimal: gira suave). */
  scroll = 0;
  panY = 0;
  private dragLast: [number, number] | null = null;
  private painted: Painted | null = null;
  /** Lo que se tocó con Mover y qué es (se calcula al tocar: lo que se mueve sigue su camino). */
  private tip: { at: number; text: string; civId?: number } | null = null;
  /** Herramienta elegida en la barra (Mover o un pincel) y tamaño del pincel. */
  tool = PAN_TOOL;
  brush = 1;
  /** Personalidad para el pincel Tribu (RANDOM_PERSONALITY: al azar). Se recuerda. */
  personality = RANDOM_PERSONALITY;
  toolPage = 0;
  /** Se ve como globo (proyección ortográfica) en vez de como mapa plano. */
  globe = false;
  /** Casilla central de la última pincelada (para no repintar la misma al arrastrar). */
  private lastBrush: number | null = null;
  /** Casillas ya pintadas en esta pasada: Subir y Hundir mueven cada una un solo nivel. */
  private stroke = new Set<number>();
  private cursor: { k: number; at: number } | null = null;
  /** Efectos de los cambios bruscos, el mapa de antes mientras se funde y la historia abierta. */
  private fx = new SurfaceFx();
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

  get open(): boolean {
    return this.planetId !== null;
  }

  enter(p: Planet): void {
    if (this.planetId !== p.id) {
      this.scroll = 0;
      this.panY = 0;
      this.zoom = 0;
    }
    if (this.planetId !== p.id) {
      this.painted = null;
      this.previous = null;
      this.fading = null;
      this.historyOpen = false;
      this.historyView = { page: 0 };
      this.lifeOpen = false;
      this.lifeView = { page: 0 };
    }
    this.planetId = p.id;
    this.dragLast = null;
    this.tip = null;
    this.lastBrush = null;
    this.ending = null;
  }

  leave(): void {
    this.planetId = null;
    this.dragLast = null;
    this.tip = null;
    this.ending = null;
    this.fading = null;
    this.historyOpen = false;
    this.lifeOpen = false;
  }

  /**
   * Lo que necesita otro render para dibujar el suelo en este fotograma, o null si no hay (sin
   * planeta, gigante de bandas o globo: esos los sigue pintando el Canvas).
   */
  baseFrame(
    world: World,
    rules: Rules,
    clock: number,
  ): {
    scene: SurfaceScene;
    planetId: number;
    cell: number;
    top: number;
    scroll: number;
    shake: [number, number];
  } | null {
    const planet = this.planetId === null ? undefined : findPlanet(world, this.planetId);
    if (!planet || this.globe) return null;
    const painted = this.mapFor(world, rules, planet);
    if (!painted || painted.map.banded) return null;
    const cells = rules.surface.zoomCells;
    const cell = cells[this.zoom] ?? cells[0] ?? 4;
    const layout = surfaceLayout(cell, painted.map.cols, painted.map.rows, this.panY);
    return {
      scene: painted.scene,
      planetId: planet.id,
      cell,
      top: layout.top,
      scroll: this.scroll,
      shake: this.fx.shake(clock),
    };
  }

  /** El mapa del planeta, repintado solo si ha cambiado algo que se ve. */
  mapFor(world: World, rules: Rules, p: Planet): Painted | null {
    const scene = sceneOf(world, rules, p);
    if (!scene) return null;
    if (this.painted?.key === scene.key) return this.painted;
    surfacePaints++;
    const { map, colors } = scene;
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
    const planet = this.planetId === null ? undefined : findPlanet(world, this.planetId);
    const host = planet ? findBody(world, planet.hostId) : undefined;
    const painted = planet ? this.mapFor(world, rules, planet) : null;
    if (!planet || !host || !painted) {
      if (!this.drawEnding(ctx, ui, world, rules, clock, dayClock)) actions.close();
      return;
    }
    const { map } = painted;
    const cells = rules.surface.zoomCells;
    const layout = surfaceLayout(cells[this.zoom] ?? cells[0] ?? 4, map.cols, map.rows, this.panY);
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
    const onGlobe =
      this.globe &&
      drawGlobe(ctx, painted.scene.colors, map.cols, map.rows, g, center, (i) =>
        isNightAt(i, night, map.cols),
      );
    if (!onGlobe) this.drawMap(ctx, painted, layout, rules, clock, dayClock, world.mapSeed);
    ctx.restore();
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
          const k = under(sx, sy);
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
        },
      });
    if (!onGlobe) this.drawCursor(ctx, layout, map, rules, clock);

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
    if (!map.banded && actions.paint) {
      drawSurfaceToolbar(ctx, ui, {
        tool: this.tool,
        brush: this.brush,
        brushSizes: radii.length,
        page: this.toolPage,
        onTool: (id) => (this.tool = id),
        onBrush: (i) => (this.brush = i),
        onPage: (page) => (this.toolPage = page),
        ...(actions.isLocked && { isLocked: (r: string) => actions.isLocked!(r) }),
        ...(actions.sayLocked && { onLocked: (r: string) => actions.sayLocked!(r) }),
      });
    }
    const zoom = { x: back.x + back.w + 2, y: back.y, w: 36, h: MIN_BUTTON };
    const factor = (cells[this.zoom] ?? 1) / (cells[0] ?? 1);
    drawButton(ctx, zoom, { icon: 'lens', label: `×${factor}` });
    ui.button({
      ...zoom,
      id: 'surface:zoom',
      onPress: () => {
        // Al cambiar de zoom se mantiene la columna del centro de la pantalla.
        const center = this.scroll + VIEW_W / 2 / layout.cell;
        this.zoom = (this.zoom + 1) % Math.max(1, cells.length);
        const cell = cells[this.zoom] ?? layout.cell;
        this.scroll = wrapCols(center - VIEW_W / 2 / cell, map.cols);
        this.panY = (VIEW_H - map.rows * cell) / 2;
      },
    });
    // Globo/Plano junto al zoom, en la fila de Atrás: en la columna de la izquierda tapaba la
    // última línea de los datos del planeta.
    const sphere = { x: zoom.x + zoom.w + 2, y: back.y, w: 50, h: MIN_BUTTON };
    drawButton(ctx, sphere, {
      icon: this.globe ? 'grid' : 'planet',
      label: this.globe ? 'Plano' : 'Globo',
    });
    ui.button({ ...sphere, id: 'surface:globe', onPress: () => (this.globe = !this.globe) });
    if (this.tool === 'tribe' && !map.banded && actions.placeLife) {
      drawTribeOptions(ctx, ui, rules, sphere.x + sphere.w + 4, this.personality, (id) => {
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
    else if (!this.baseElsewhere) this.drawWrapped(ctx, painted, layout, 0, map.rows, this.scroll);
    // Con el suelo en otro render (Pixi), el mapa de antes se funde allí, con tiles: aquí sería
    // el mapa de colores encima de los tiles.
    const fade = this.fading && !this.baseElsewhere ? (clock - this.fading.at) / FADE_SECONDS : 1;
    if (this.fading && fade < 1 && this.fading.painted.map.cols === map.cols) {
      ctx.globalAlpha = 1 - fade;
      this.drawWrapped(ctx, this.fading.painted, layout, 0, map.rows, this.scroll);
      ctx.globalAlpha = 1;
    } else this.fading = null;
    ctx.imageSmoothingEnabled = prevSmoothing;
    const night = nightStart(dayClock, rules, map.cols);
    const frame = {
      x: 0,
      y: layout.top,
      cw: layout.cell,
      ch: layout.cell,
      scroll: this.scroll,
      width: VIEW_W,
    };
    const isNight = (col: number) => isNightAt(col, night, map.cols);
    const shimmerShare = rules.surface.life.shimmerShare;
    // Lo que vive y se mueve bajo la noche; las luces y las ciudades encima.
    const details = (layer: 'under' | 'over', night: (col: number) => boolean) =>
      drawLifeDetails(ctx, painted.scene, frame, dayClock, night, {
        layer,
        creatures: true,
        shimmerShare,
      });
    // Las estaciones: el invierno de cada hemisferio agranda sus casquetes.
    if (!map.banded) drawSeasons(ctx, painted.scene, frame, dayClock, rules);
    details('under', () => false);
    // Las nubes pasan por encima de todo menos de las luces; con un pincel se ven tenues para
    // ver lo que se pinta.
    if (!map.banded) {
      const cover = cloudCover(map.water, rules.surface);
      const painting = this.tool !== PAN_TOOL;
      drawClouds(ctx, frame, seed, this.planetId ?? 0, cover, dayClock, rules, painting);
    }
    this.drawNight(ctx, layout, map, night);
    details('over', isNight);
    const fxFrame = {
      top: layout.top,
      cell: layout.cell,
      cols: map.cols,
      scroll: this.scroll,
      mapW: layout.mapW,
    };
    if (painted.scene.fallout) this.drawCraterGlow(ctx, painted, layout, clock);
    this.fx.drawRuins(ctx, fxFrame, clock);
    this.fx.drawBlasts(ctx, fxFrame, clock);
  }

  /** Mientras dura la radiación, los cráteres brillan con un verde que late. */
  private drawCraterGlow(
    ctx: CanvasRenderingContext2D,
    painted: Painted,
    layout: SurfaceLayout,
    clock: number,
  ): void {
    const { map } = painted;
    if (!painted.craters) {
      const crater = biomeIndex('crater');
      painted.craters = [];
      for (let k = 0; k < map.biome.length; k++) {
        if (map.biome[k] === crater) painted.craters.push(k);
      }
    }
    if (painted.craters.length === 0) return;
    ctx.globalAlpha = 0.25 + 0.2 * Math.sin(clock * 3);
    ctx.fillStyle = LIFE_LOOK.craterGlow;
    const inset = Math.max(1, Math.round(layout.cell / 4));
    for (const k of painted.craters) {
      const i = k % map.cols;
      const y = layout.top + Math.floor(k / map.cols) * layout.cell;
      const x0 = wrapCols(i - this.scroll, map.cols) * layout.cell;
      for (let x = Math.round(x0); x < VIEW_W; x += layout.mapW) {
        ctx.fillRect(x + inset, y + inset, layout.cell - 2 * inset, layout.cell - 2 * inset);
      }
    }
    ctx.globalAlpha = 1;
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
    const cells = rules.surface.zoomCells;
    const { map } = painted;
    const layout = surfaceLayout(cells[this.zoom] ?? cells[0] ?? 4, map.cols, map.rows, this.panY);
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
      const y = layout.top + j0 * layout.cell;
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

  /** Un gigante: cada banda corre a su velocidad, unas hacia un lado y otras hacia el otro. */
  private drawBands(
    ctx: CanvasRenderingContext2D,
    painted: Painted,
    layout: SurfaceLayout,
    rules: Rules,
    time: number,
  ): void {
    const s = rules.surface;
    const rowsPerBand = Math.max(1, s.bandRows);
    for (let j = 0; j < painted.map.rows; j += rowsPerBand) {
      const band = Math.floor(j / rowsPerBand);
      const speed = s.bandSpeed * (1 + (band % 3) * 0.5) * (band % 2 ? -1 : 1);
      const end = Math.min(painted.map.rows, j + rowsPerBand);
      this.drawWrapped(ctx, painted, layout, j, end, this.scroll + time * speed * painted.map.cols);
    }
  }

  /** Medio planeta a oscuras, con una franja de penumbra a cada lado. */
  private drawNight(
    ctx: CanvasRenderingContext2D,
    layout: SurfaceLayout,
    map: SurfaceMap,
    start: number,
  ): void {
    const half = map.cols / 2;
    const shade = (from: number, width: number, alpha: number) => {
      ctx.fillStyle = `rgba(0, 0, 16, ${alpha})`;
      const x0 = (wrapCols(from - this.scroll, map.cols) - map.cols) * layout.cell;
      for (let x = x0; x < VIEW_W; x += layout.mapW) {
        ctx.fillRect(Math.round(x), layout.top, Math.round(width * layout.cell), layout.mapH);
      }
    };
    shade(start - 1, 1, 0.3);
    shade(start, half, 0.62);
    shade(start + half, 1, 0.3);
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
    const y = 50;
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
    ctx.fillRect(x - 2, y - 2, w, 10 + lines.length * 8);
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
