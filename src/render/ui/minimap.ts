// Minimapa del universo infinito (fase 8): abajo a la derecha, encima de la barra de poderes,
// cuando la cámara está lo bastante lejos (MINIMAP_ZOOM). Enseña todo lo creado de una vez: el gas
// (el color medio de cada trozo), las estrellas con el color de su tipo, las rutas de las
// civilizaciones, la cruz del centro y el recuadro dorado de lo que se ve. Tocarlo o arrastrar el
// dedo encima lleva la cámara allí. A su izquierda, el botón «volver al centro» (solo el icono).
import type { Chunk } from '../../sim/chunks';
import { shipPosition } from '../../sim/ships';
import type { World } from '../../sim/state';
import type { Camera } from '../camera';
import { civColor, civRoutes } from '../civLayer';
import { gasColor, gasIntensity } from '../gasLayer';
import { VIEW_W } from '../screen';
import { mixHex, starLook } from '../starColors';
import { barTop } from './hud';
import { drawIcon } from './icons';
import { MIN_BUTTON, THEME, drawButton, type Rect, type UiFrame } from './widgets';

/** Con este zoom o menos (más lejos) sale el minimapa. */
export const MINIMAP_ZOOM = 0.5;
export const MINIMAP_W = 100;
export const MINIMAP_H = 64;
/** Margen (en celdas, como parte del lado) alrededor de lo creado. */
const PAD = 0.12;
/** Lo mínimo que abarca el minimapa, en celdas (que una sola estrella no llene el recuadro). */
const MIN_SPAN = 400;
/** Trozos cuyo color medio se rehace por fotograma (el resto espera su turno). */
const GAS_PER_FRAME = 16;

const FRAME_BG = 'rgba(4, 5, 14, 0.92)';
/** Lo menos que se ve un trozo con gas en el minimapa. */
const MIN_GAS_ALPHA = 0.2;
const HOME_MARK = '#7d88c0';

/** ¿Se ve el minimapa? Solo en el infinito y con la cámara lejos. */
export function minimapShown(world: World, camera: Camera): boolean {
  return world.gas.infinite && camera.zoom <= MINIMAP_ZOOM + 1e-9;
}

/**
 * Dónde va: abajo a la derecha, encima de la barra y a la izquierda de la columna de botones de
 * la derecha (hud.ts `drawSideButtons`); el botón del centro, a su izquierda.
 */
export function minimapLayout(): { map: Rect; home: Rect } {
  const bottom = barTop() - 2;
  const right = VIEW_W - MIN_BUTTON - 4;
  const map = { x: right - MINIMAP_W, y: bottom - MINIMAP_H, w: MINIMAP_W, h: MINIMAP_H };
  const home = { x: map.x - MIN_BUTTON - 2, y: bottom - MIN_BUTTON, w: MIN_BUTTON, h: MIN_BUTTON };
  return { map, home };
}

/** Qué parte del universo enseña: celdas por píxel y la celda de la esquina. */
export interface MinimapView {
  x0: number;
  y0: number;
  /** Celdas por píxel del minimapa (igual en los dos ejes: no deforma). */
  scale: number;
}

/**
 * Lo que abarca: todo lo creado (gas y cuerpos), la zona del principio y lo que se ve, con un
 * margen, centrado y sin deformar en el recuadro de w × h.
 */
export function minimapView(world: World, camera: Camera, w: number, h: number): MinimapView {
  let x0 = 0;
  let y0 = 0;
  let x1 = camera.cols;
  let y1 = camera.rows;
  const grow = (ax: number, ay: number, bx: number, by: number) => {
    x0 = Math.min(x0, ax);
    y0 = Math.min(y0, ay);
    x1 = Math.max(x1, bx);
    y1 = Math.max(y1, by);
  };
  const s = world.gas.size;
  for (const c of world.gas.chunks.values()) grow(c.x0, c.y0, c.x0 + s, c.y0 + s);
  for (const b of world.bodies) grow(b.x, b.y, b.x, b.y);
  const v = camera.viewCells;
  grow(camera.x, camera.y, camera.x + v.w, camera.y + v.h);
  const spanX = Math.max(MIN_SPAN, (x1 - x0) * (1 + 2 * PAD));
  const spanY = Math.max(MIN_SPAN * (h / w), (y1 - y0) * (1 + 2 * PAD));
  const scale = Math.max(spanX / w, spanY / h);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return { x0: cx - (w * scale) / 2, y0: cy - (h * scale) / 2, scale };
}

/** Celda del universo → píxel dentro del minimapa (sin el origen del recuadro). */
export function toMinimap(v: MinimapView, x: number, y: number): [number, number] {
  return [(x - v.x0) / v.scale, (y - v.y0) / v.scale];
}

/** Píxel dentro del minimapa → celda del universo. */
export function fromMinimap(v: MinimapView, px: number, py: number): [number, number] {
  return [v.x0 + px * v.scale, v.y0 + py * v.scale];
}

/**
 * Adónde lleva tocar el minimapa en la celda (wx, wy). Cada píxel del minimapa puede abarcar
 * cientos de celdas, así que caer en el píxel de una estrella no basta para verla: si hay algo
 * creado a menos de `reach` celdas (un cuerpo o, si no, un trozo con gas), la vista se centra en
 * lo más cercano. Si no hay nada, en el punto tocado.
 */
export function minimapTarget(world: World, wx: number, wy: number, reach: number): [number, number] {
  let best: [number, number] = [wx, wy];
  let bestD = reach;
  for (const b of world.bodies) {
    const d = Math.hypot(b.x - wx, b.y - wy);
    if (d <= bestD) {
      bestD = d;
      best = [b.x, b.y];
    }
  }
  if (best[0] !== wx || best[1] !== wy) return best;
  const half = world.gas.size / 2;
  for (const c of world.gas.chunks.values()) {
    const cx = c.x0 + half;
    const cy = c.y0 + half;
    const d = Math.hypot(cx - wx, cy - wy);
    if (d > bestD || !c.density.some((v) => v > 0)) continue;
    bestD = d;
    best = [cx, cy];
  }
  return best;
}

/** Píxeles del minimapa alrededor del dedo en los que se busca algo creado. */
export const MINIMAP_SNAP_PX = 4;

interface GasDot {
  rgb: [number, number, number];
  alpha: number;
}

export class Minimap {
  /** Color medio de cada trozo (se rehace poco a poco). */
  private readonly gasDots = new WeakMap<Chunk, GasDot>();
  private turn = 0;
  /** La vista se recuerda mientras se arrastra el dedo, para que no se mueva bajo él. */
  private held: MinimapView | null = null;

  private gasDot(c: Chunk, redo: boolean): GasDot {
    const old = this.gasDots.get(c);
    if (old && !redo) return old;
    let d = 0;
    let light = 0;
    for (let j = 0; j < c.density.length; j++) {
      const v = c.density[j]!;
      if (v <= 0) continue;
      d += v;
      light += v - c.groups[0]![j]! - c.groups[1]![j]!;
    }
    const metal = d > 0 ? Math.max(0, light / d) : 0;
    const dot = {
      rgb: gasColor(metal),
      // Una nube pequeña tampoco desaparece: al menos MIN_GAS_ALPHA.
      alpha: d > 0 ? Math.min(0.9, Math.max(MIN_GAS_ALPHA, gasIntensity(d / c.density.length) * 1.3)) : 0,
    };
    this.gasDots.set(c, dot);
    return dot;
  }

  /**
   * Dibuja el minimapa y el botón (si toca) y apunta sus toques. `jump` lleva la cámara a una
   * celda; `home`, al centro.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    world: World,
    camera: Camera,
    clock: number,
    jump: (x: number, y: number) => void,
    home: () => void,
  ): void {
    if (!minimapShown(world, camera)) {
      this.held = null;
      return;
    }
    const { map, home: homeRect } = minimapLayout();
    const view = this.held ?? minimapView(world, camera, map.w - 2, map.h - 2);
    const ox = map.x + 1;
    const oy = map.y + 1;
    const inside = (px: number, py: number) => px >= 0 && py >= 0 && px < map.w - 2 && py < map.h - 2;

    // Marco: fondo casi opaco, borde de la interfaz y esquinas doradas.
    ctx.globalAlpha = 1;
    ctx.fillStyle = FRAME_BG;
    ctx.fillRect(map.x, map.y, map.w, map.h);
    ctx.fillStyle = THEME.border;
    ctx.fillRect(map.x, map.y, map.w, 1);
    ctx.fillRect(map.x, map.y + map.h - 1, map.w, 1);
    ctx.fillRect(map.x, map.y, 1, map.h);
    ctx.fillRect(map.x + map.w - 1, map.y, 1, map.h);
    ctx.fillStyle = THEME.gold;
    for (const [cx, cy, dx, dy] of [
      [map.x, map.y, 1, 1],
      [map.x + map.w - 1, map.y, -1, 1],
      [map.x, map.y + map.h - 1, 1, -1],
      [map.x + map.w - 1, map.y + map.h - 1, -1, -1],
    ] as const) {
      ctx.fillRect(Math.min(cx, cx + dx * 2), cy, 3, 1);
      ctx.fillRect(cx, Math.min(cy, cy + dy * 2), 1, 3);
    }

    // Gas: un cuadrado por trozo, del color medio (al menos un píxel).
    const s = world.gas.size;
    const side = Math.max(1, s / view.scale);
    const period = Math.max(1, Math.ceil(world.gas.chunks.size / GAS_PER_FRAME));
    let k = 0;
    for (const c of world.gas.chunks.values()) {
      const dot = this.gasDot(c, (k++ + this.turn) % period === 0);
      if (dot.alpha <= 0) continue;
      const [px, py] = toMinimap(view, c.x0, c.y0);
      if (!inside(px + side, py + side) && !inside(px, py)) continue;
      ctx.globalAlpha = dot.alpha;
      ctx.fillStyle = `rgb(${dot.rgb[0] | 0},${dot.rgb[1] | 0},${dot.rgb[2] | 0})`;
      const x0 = Math.max(0, Math.floor(px));
      const y0 = Math.max(0, Math.floor(py));
      const x1 = Math.min(map.w - 2, Math.max(x0 + 1, Math.ceil(px + side)));
      const y1 = Math.min(map.h - 2, Math.max(y0 + 1, Math.ceil(py + side)));
      ctx.fillRect(ox + x0, oy + y0, x1 - x0, y1 - y0);
    }
    this.turn++;
    ctx.globalAlpha = 1;

    // Rutas de las civilizaciones: puntos de su color entre sus sistemas.
    for (const civ of world.civs) {
      if (civ.systems.length < 2) continue;
      ctx.fillStyle = civColor(civ);
      ctx.globalAlpha = 0.75;
      for (const [a, b] of civRoutes(world, civ)) {
        const sa = world.bodies.find((x) => x.id === a);
        const sb = world.bodies.find((x) => x.id === b);
        if (!sa || !sb) continue;
        const [ax, ay] = toMinimap(view, sa.x, sa.y);
        const [bx, by] = toMinimap(view, sb.x, sb.y);
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
        for (let i = 0; i <= n; i += 2) {
          const px = Math.floor(ax + ((bx - ax) * i) / n);
          const py = Math.floor(ay + ((by - ay) * i) / n);
          if (inside(px, py)) ctx.fillRect(ox + px, oy + py, 1, 1);
        }
      }
    }
    // Naves interestelares en camino: un píxel blanco con el color de su civilización al lado.
    for (const ship of world.ships) {
      const civ = world.civs.find((c) => c.id === ship.civId);
      if (!civ) continue;
      const at = shipPosition(world, ship);
      const [px, py] = toMinimap(view, at.x, at.y);
      const x = Math.floor(px);
      const y = Math.floor(py);
      if (!inside(x, y)) continue;
      ctx.globalAlpha = 1;
      ctx.fillStyle = civColor(civ);
      if (inside(x - 1, y)) ctx.fillRect(ox + x - 1, oy + y, 1, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
    ctx.globalAlpha = 1;

    // La cruz del centro (adonde lleva el botón).
    const [hx, hy] = toMinimap(view, camera.cols / 2, camera.rows / 2);
    const hpx = Math.floor(hx);
    const hpy = Math.floor(hy);
    ctx.fillStyle = HOME_MARK;
    for (const [dx, dy] of [[-2, 0], [-1, 0], [1, 0], [2, 0], [0, -2], [0, -1], [0, 1], [0, 2]]) {
      if (inside(hpx + dx!, hpy + dy!)) ctx.fillRect(ox + hpx + dx!, oy + hpy + dy!, 1, 1);
    }

    // Estrellas: un píxel del color de su tipo; las grandes y las que brillan, con un halo.
    const civStars = new Map<number, string>();
    for (const civ of world.civs) for (const id of civ.systems) civStars.set(id, civColor(civ));
    for (const b of world.bodies) {
      const [px, py] = toMinimap(view, b.x, b.y);
      const x = Math.floor(px);
      const y = Math.floor(py);
      if (!inside(x, y)) continue;
      const dark = b.phase === 'black_hole';
      const base = dark ? '#9a7cff' : starLook(b.type).color;
      const twinkle = 0.8 + 0.2 * Math.sin(clock * 2 + b.id);
      if (!dark && b.mass >= 8) {
        ctx.globalAlpha = 0.35 * twinkle;
        ctx.fillStyle = base;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          if (inside(x + dx!, y + dy!)) ctx.fillRect(ox + x + dx!, oy + y + dy!, 1, 1);
        }
      }
      ctx.globalAlpha = b.adrift ? 0.45 : twinkle;
      ctx.fillStyle = civStars.get(b.id) ?? mixHex(base, '#ffffff', dark ? 0 : 0.25);
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
    ctx.globalAlpha = 1;

    // Lo que se ve: un recuadro dorado (al menos de 3 × 3 para no perderlo).
    const v = camera.viewCells;
    const [ax, ay] = toMinimap(view, camera.x, camera.y);
    const [bx, by] = toMinimap(view, camera.x + v.w, camera.y + v.h);
    const midX = (ax + bx) / 2;
    const midY = (ay + by) / 2;
    const w = Math.max(3, bx - ax);
    const h = Math.max(3, by - ay);
    const l = Math.round(midX - w / 2);
    const t = Math.round(midY - h / 2);
    const r = Math.round(midX + w / 2);
    const btm = Math.round(midY + h / 2);
    ctx.fillStyle = THEME.gold;
    const dot = (px: number, py: number) => {
      if (inside(px, py)) ctx.fillRect(ox + px, oy + py, 1, 1);
    };
    for (let x = l; x <= r; x++) {
      dot(x, t);
      dot(x, btm);
    }
    for (let y = t; y <= btm; y++) {
      dot(l, y);
      dot(r, y);
    }

    // Toques: tocar o arrastrar lleva allí (la vista no se mueve mientras el dedo está encima).
    // Al tocar o soltar, se centra en lo creado más cercano al dedo (minimapTarget).
    const go = (sx: number, sy: number, snap = false) => {
      this.held ??= view;
      const [wx, wy] = fromMinimap(this.held, sx - ox, sy - oy);
      const reach = MINIMAP_SNAP_PX * this.held.scale;
      const [tx, ty] = snap ? minimapTarget(world, wx, wy, reach) : [wx, wy];
      jump(tx, ty);
    };
    ui.draggable({
      ...map,
      id: 'minimap',
      onTap: (sx = map.x + map.w / 2, sy = map.y + map.h / 2) => {
        go(sx, sy, true);
        this.held = null;
      },
      onDrag: (sx, sy) => go(sx, sy),
      onDrop: (sx, sy) => {
        go(sx, sy, true);
        this.held = null;
      },
    });
    ui.panel(map);

    drawButton(ctx, homeRect, {});
    const glow = mixHex(THEME.text, THEME.gold, 0.5 + 0.5 * Math.sin(clock * 3));
    const far = Math.hypot(camera.center[0] - camera.cols / 2, camera.center[1] - camera.rows / 2);
    drawIcon(ctx, 'center', homeRect.x + 8, homeRect.y + 8, far > v.w ? glow : THEME.text, 2);
    ui.button({ ...homeRect, id: 'minimap:home', onPress: home });
  }
}

