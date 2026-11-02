// Vista de superficie (fase 5, sección 7 del GDD): el planeta de cerca, como un mapa plano de
// casillas que da la vuelta en horizontal. Se arrastra para girarlo, tiene dos zooms y un
// terminador día/noche que avanza con el tiempo. El mapa se pinta en un lienzo aparte que solo se
// rehace cuando cambian sus casillas; cada fotograma solo se copia y se oscurece la noche.
import type { Rules } from '../../rules/config';
import { SURFACE, latitude, seaShare, tileTemp, type SurfaceMap } from '../../rules/surface';
import { findCiv } from '../../sim/civ';
import { findPlanet, planetClimate, planetName, type Planet } from '../../sim/planets';
import { findBody, type World } from '../../sim/state';
import { drawText, measureText } from '../font';
import { cityName } from '../../rules/surfaceLife';
import { drawCities, sceneOf, type SurfaceScene } from '../surfaceScene';
import { formatTemp } from '../format';
import { planetLook } from '../planetLook';
import { VIEW_H, VIEW_W } from '../screen';
import { MIN_BUTTON, THEME, drawButton, type UiFrame } from '../ui/widgets';

/** Lo que la vista necesita del juego. */
export interface SurfaceActions {
  /** Atrás: vuelve a la vista de sistema. */
  close(): void;
}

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
  /** Una casilla = un píxel; se amplía al copiarla. Null si no hay lienzos. */
  image: OffscreenCanvas | HTMLCanvasElement | null;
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
  private tip: { k: number; at: number } | null = null;

  get open(): boolean {
    return this.planetId !== null;
  }

  enter(p: Planet): void {
    if (this.planetId !== p.id) {
      this.scroll = 0;
      this.panY = 0;
      this.zoom = 0;
    }
    this.planetId = p.id;
    this.dragLast = null;
    this.tip = null;
  }

  leave(): void {
    this.planetId = null;
    this.dragLast = null;
    this.tip = null;
  }

  /** El mapa del planeta, repintado solo si ha cambiado algo que se ve. */
  mapFor(world: World, rules: Rules, p: Planet): Painted | null {
    const scene = sceneOf(world, rules, p);
    if (!scene) return null;
    if (this.painted?.key === scene.key) return this.painted;
    surfacePaints++;
    const { map, colors } = scene;
    const image = offscreen(map.cols, map.rows);
    const c = image?.getContext('2d') as Canvas2D | null | undefined;
    if (c) paintTiles(c, colors, map.cols, 0, 0, 1);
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
      actions.close();
      return;
    }
    const { map } = painted;
    const cells = rules.surface.zoomCells;
    const layout = surfaceLayout(cells[this.zoom] ?? cells[0] ?? 4, map.cols, map.rows, this.panY);
    this.panY = layout.top;

    ctx.fillStyle = '#04050c';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ui.panel({ x: 0, y: 0, w: VIEW_W, h: VIEW_H });
    const prevSmoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    if (map.banded) this.drawBands(ctx, painted, layout, rules, dayClock);
    else this.drawWrapped(ctx, painted, layout, 0, map.rows, this.scroll);
    ctx.imageSmoothingEnabled = prevSmoothing;
    const night = nightStart(dayClock, rules, map.cols);
    this.drawNight(ctx, layout, map, night);
    drawCities(
      ctx,
      painted.scene,
      { x: 0, y: layout.top, cw: layout.cell, ch: layout.cell, scroll: this.scroll, width: VIEW_W },
      dayClock,
      (col) => isNightAt(col, night, map.cols),
    );

    // Todo el mapa se arrastra para girarlo; un toque dice qué hay en la casilla.
    ui.draggable({
      x: 0,
      y: 0,
      w: VIEW_W,
      h: VIEW_H,
      id: 'surface:map',
      onTap: (sx = 0, sy = 0) => {
        const k = tileAt(sx, sy, layout, this.scroll, map.cols, map.rows);
        this.tip = k === null ? null : { k, at: clock };
      },
      onDrag: (sx, sy) => {
        if (this.dragLast) {
          this.scroll = wrapCols(this.scroll - (sx - this.dragLast[0]) / layout.cell, map.cols);
          this.panY += sy - this.dragLast[1];
        }
        this.dragLast = [sx, sy];
      },
      onDrop: () => (this.dragLast = null),
    });

    this.drawInfo(ctx, world, rules, planet, map);
    this.drawTip(ctx, world, painted, rules, planet, clock);

    const back = { x: 2, y: VIEW_H - 2 * MIN_BUTTON - 6, w: 50, h: MIN_BUTTON };
    drawButton(ctx, back, { icon: 'back', label: 'Atrás' });
    ui.button({ ...back, id: 'surface:back', onPress: () => actions.close() });
    const zoom = { x: back.x + back.w + 2, y: back.y, w: 36, h: MIN_BUTTON };
    drawButton(ctx, zoom, { icon: 'lens', label: `×${this.zoom + 1}` });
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
          j0,
          map.cols,
          j1 - j0,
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
    map: SurfaceMap,
  ): void {
    const host = findBody(world, planet.hostId);
    const x = 4;
    const y = 50;
    const lines = [planetLook(planet.type).label];
    if (host) lines.push(formatTemp(planetClimate(planet, host, rules).tempK));
    if (!map.banded) lines.push(`Mar ${Math.round(seaShare(map) * 100)} %`);
    const w = Math.max(measureText(planetName(planet)), ...lines.map((l) => measureText(l))) + 6;
    ctx.fillStyle = 'rgba(4, 5, 12, 0.7)';
    ctx.fillRect(x - 2, y - 2, w, 10 + lines.length * 8);
    drawText(ctx, planetName(planet), x, y, THEME.gold);
    lines.forEach((line, i) => drawText(ctx, line, x, y + 10 + i * 8, THEME.text));
  }

  /** El nombre de la casilla tocada, junto al borde de abajo. */
  private drawTip(
    ctx: CanvasRenderingContext2D,
    world: World,
    painted: Painted,
    rules: Rules,
    planet: Planet,
    clock: number,
  ): void {
    if (!this.tip || clock - this.tip.at > TIP_SECONDS) return;
    const { map } = painted;
    const k = this.tip.k;
    const lat = latitude(Math.floor(k / map.cols), map.rows);
    const temp = formatTemp(tileTemp(map.tempK, lat, map.rel[k]!, rules.surface));
    const { layer } = painted.scene;
    const grown = layer.growth[k]!;
    const biome = SURFACE.biomes[grown >= 0 ? grown : map.biome[k]!]?.label ?? '?';
    const city = layer.cities.find((c) => c.tile === k);
    const owner = findCiv(world, layer.owner[k] || null)?.name;
    let text = `${biome} · ${temp}`;
    if (map.banded) text = `${planetLook(planet.type).label}: nubes`;
    else if (city) {
      const name = cityName(world.mapSeed, planet.id, k);
      text = `${name}${city.capital ? ' (capital)' : ''} · ${owner ?? '?'}`;
    } else if (owner) text = `${biome} · ${owner}`;
    else if (layer.microbes[k]) text = `${biome} con microbios · ${temp}`;
    const w = measureText(text) + 8;
    const x = Math.round(VIEW_W / 2 - w / 2);
    const y = VIEW_H - 2 * MIN_BUTTON - 18;
    ctx.fillStyle = THEME.panelBorder;
    ctx.fillRect(x - 1, y - 1, w + 2, 11);
    ctx.fillStyle = '#0a0c1c';
    ctx.fillRect(x, y, w, 9);
    drawText(ctx, text, x + 4, y + 2, THEME.gold);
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
