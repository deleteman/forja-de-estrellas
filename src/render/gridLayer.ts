// Modo grilla del mapa: las celdas a la vista (una línea más clara cada 10) y, encima, los rangos
// de RANGES pintados con colores semitransparentes, con su leyenda. Cada fila de la leyenda
// enciende o apaga su rango. Si hay una estrella seleccionada, los rangos son solo los suyos.
import type { Rules } from '../rules/config';
import type { Body } from '../sim/bodies';
import type { World } from '../sim/state';
import type { Camera } from './camera';
import { drawText, measureText } from './font';
import {
  RANGES,
  insideGravity,
  rangeLabel,
  rangeMask,
  stableDistance,
  type RangeDef,
} from './ranges';
import type { Painter } from './painter';
import { VIEW_H, VIEW_W } from './screen';
import { paintRing } from './starLayer';
import { THEME, drawPanel, type UiFrame } from './ui/widgets';

const FILL_ALPHA = 0.22;
const EDGE_ALPHA = 0.9;
const GRID_LINE = '#8090ff';
const ROW_H = 13;
/** Con celdas de menos de estos píxeles, los rangos se dibujan como anillos (no celda a celda). */
export const RING_BELOW_PX = 2;

/**
 * Las celdas que se ven con la cámara. Con bordes (`map`), solo las del mapa; en el infinito
 * (`map` null), todas: la grilla sigue a la cámara adonde vaya.
 */
export function gridView(
  camera: Camera,
  map: { cols: number; rows: number } | null,
): { x0: number; y0: number; x1: number; y1: number } {
  const [wx0, wy0] = camera.toWorld(0, 0);
  const [wx1, wy1] = camera.toWorld(VIEW_W, VIEW_H);
  const view = { x0: Math.floor(wx0), y0: Math.floor(wy0), x1: Math.ceil(wx1), y1: Math.ceil(wy1) };
  if (!map) return view;
  return {
    x0: Math.max(0, view.x0),
    y0: Math.max(0, view.y0),
    x1: Math.min(map.cols - 1, view.x1),
    y1: Math.min(map.rows - 1, view.y1),
  };
}

export class GridOverlay {
  open = false;
  /** Leyenda plegada: solo una barrita con los colores de los rangos encendidos. */
  collapsed = false;
  private readonly on = new Set(RANGES.filter((r) => r.on).map((r) => r.id));
  /** La vista geopolítica como una capa más (render/geoLayer.ts); apagada al abrir. */
  geoOn = false;

  toggle(): void {
    this.open = !this.open;
  }

  isOn(id: string): boolean {
    return this.on.has(id);
  }

  toggleLegend(): void {
    this.collapsed = !this.collapsed;
  }

  toggleRange(id: string): void {
    if (!this.on.delete(id)) this.on.add(id);
  }

  /** Celdas y rangos, debajo de las estrellas. `focus`: solo los rangos de esa estrella. */
  draw(p: Painter, camera: Camera, world: World, rules: Rules, focus?: Body) {
    if (!this.open) return;
    const bodies = focus ? [focus] : world.bodies;
    const view = gridView(camera, world.gas.infinite ? null : rules.map);
    // Los rangos se calculan solo en lo que se ve: sigue a la cámara (también en el infinito).
    const mw = view.x1 - view.x0 + 1;
    const mh = view.y1 - view.y0 + 1;
    const cell = camera.cellPx;
    if (cell < RING_BELOW_PX) {
      // De lejos, celda a celda serían millones: cada rango es un anillo alrededor de su cuerpo.
      this.drawRings(p, camera, bodies, rules);
      return;
    }
    for (const def of RANGES) {
      if (!this.on.has(def.id) || mw <= 0 || mh <= 0) continue;
      const mask = rangeMask(def, bodies, rules, mw, mh, view.x0, view.y0);
      const at = (x: number, y: number) => mask[(y - view.y0) * mw + (x - view.x0)];
      for (let y = view.y0; y <= view.y1; y++) {
        for (let x = view.x0; x <= view.x1; x++) {
          if (!at(x, y)) continue;
          const [sx, sy] = camera.toScreen(x, y);
          if (def.style === 'fill') {
            const s = Math.ceil(cell);
            p.rect(Math.round(sx), Math.round(sy), s, s, def.color, FILL_ALPHA);
            continue;
          }
          const out = (dx: number, dy: number) => {
            const nx = x + dx;
            const ny = y + dy;
            return nx < view.x0 || ny < view.y0 || nx > view.x1 || ny > view.y1 || !at(nx, ny);
          };
          const l = Math.round(sx);
          const t = Math.round(sy);
          const s = Math.ceil(cell);
          if (out(-1, 0)) p.rect(l, t, 1, s, def.color, EDGE_ALPHA);
          if (out(1, 0)) p.rect(l + s - 1, t, 1, s, def.color, EDGE_ALPHA);
          if (out(0, -1)) p.rect(l, t, s, 1, def.color, EDGE_ALPHA);
          if (out(0, 1)) p.rect(l, t + s - 1, s, 1, def.color, EDGE_ALPHA);
        }
      }
    }
    // Líneas de las celdas: tenues, y una más clara cada 10 para medir (de lejos no caben).
    if (cell < 3) return;
    for (let x = view.x0; x <= view.x1 + 1; x++) {
      const alpha = x % 10 === 0 ? 0.35 : 0.1;
      p.rect(Math.round(camera.toScreen(x, 0)[0]), 0, 1, VIEW_H, GRID_LINE, alpha);
    }
    for (let y = view.y0; y <= view.y1 + 1; y++) {
      const alpha = y % 10 === 0 ? 0.35 : 0.1;
      p.rect(0, Math.round(camera.toScreen(0, y)[1]), VIEW_W, 1, GRID_LINE, alpha);
    }
  }

  /** Los rangos encendidos como anillos punteados (sus dos bordes), para verlos de lejos. */
  private drawRings(p: Painter, camera: Camera, bodies: readonly Body[], rules: Rules): void {
    for (const def of RANGES) {
      if (!this.on.has(def.id)) continue;
      for (const b of bodies) {
        if (!def.from(b)) continue;
        const [sx, sy] = camera.toScreen(b.x, b.y);
        for (const r of def.cells(rules, b)) {
          const px = r * camera.cellPx;
          if (px < 2) continue;
          if (sx + px < 0 || sy + px < 0 || sx - px > VIEW_W || sy - px > VIEW_H) continue;
          paintRing(p, sx, sy, px, def.color, 24);
        }
      }
    }
  }

  /** Leyenda arriba a la izquierda: una fila por rango (tocarla lo enciende o apaga). */
  drawLegend(ctx: CanvasRenderingContext2D, ui: UiFrame, rules: Rules, focused: boolean): void {
    if (!this.open) return;
    const x = 2;
    const y = 46;
    if (this.collapsed) {
      this.drawCollapsed(ctx, ui, x, y);
      return;
    }
    const lines = legendLines(rules, focused);
    const labels = RANGES.map(
      (def) => (insideGravity(def, rules) ? '* ' : '') + rangeLabel(def, rules),
    );
    const w =
      Math.max(
        ...[...labels, GEO_LABEL].map((l) => measureText(l) + 14),
        ...lines.map((l) => measureText(l)),
      ) + 8;
    const h = 12 + (RANGES.length + 1) * ROW_H + lines.length * 8 + 4;
    drawPanel(ctx, { x, y, w, h });
    ui.panel({ x, y, w, h });
    drawText(ctx, 'Rangos (celdas)', x + 4, y + 4, THEME.gold);
    // Tocar la cabecera pliega la leyenda.
    drawText(ctx, '-', x + w - 8, y + 4, THEME.gold);
    ui.button({ x, y, w, h: 12, id: 'grid:legend', onPress: () => this.toggleLegend() });
    RANGES.forEach((def, i) => {
      const ry = y + 12 + i * ROW_H;
      const on = this.on.has(def.id);
      drawSwatch(ctx, def, x + 4, ry + 3, on);
      drawText(ctx, labels[i]!, x + 14, ry + 4, on ? THEME.text : THEME.dim);
      ui.button({
        x,
        y: ry,
        w,
        h: ROW_H,
        id: `grid:${def.id}`,
        onPress: () => this.toggleRange(def.id),
      });
    });
    // Una fila más: las fronteras de las civilizaciones (vista geopolítica).
    const gy = y + 12 + RANGES.length * ROW_H;
    drawGeoSwatch(ctx, x + 4, gy + 3, this.geoOn);
    drawText(ctx, GEO_LABEL, x + 14, gy + 4, this.geoOn ? THEME.text : THEME.dim);
    ui.button({ x, y: gy, w, h: ROW_H, id: 'grid:geo', onPress: () => (this.geoOn = !this.geoOn) });
    lines.forEach((line, i) => {
      drawText(ctx, line, x + 4, y + 14 + (RANGES.length + 1) * ROW_H + i * 8, THEME.dim);
    });
  }

  /** Plegada: «Rangos +» y un cuadradito por rango encendido; tocarla la despliega. */
  private drawCollapsed(ctx: CanvasRenderingContext2D, ui: UiFrame, x: number, y: number): void {
    const shown = RANGES.filter((d) => this.on.has(d.id));
    const title = 'Rangos +';
    const w = measureText(title) + 8 + shown.length * 9;
    const h = ROW_H;
    drawPanel(ctx, { x, y, w, h });
    drawText(ctx, title, x + 4, y + 4, THEME.gold);
    shown.forEach((def, i) =>
      drawSwatch(ctx, def, x + measureText(title) + 7 + i * 9, y + 3, true),
    );
    ui.button({ x, y, w, h, id: 'grid:legend', onPress: () => this.toggleLegend() });
  }
}

/** Notas al pie de la leyenda. */
export function legendLines(rules: Rules, focused: boolean): string[] {
  const out: string[] = [];
  if (RANGES.some((d) => insideGravity(d, rules))) {
    // Dos estrellas sueltas más cerca que esto se atraen hasta chocar o ligarse.
    out.push(`* no llega a otra estrella suelta: a menos`);
    out.push(`  de ${stableDistance(rules)} celdas caen una sobre otra`);
  }
  out.push(focused ? 'solo la estrella elegida' : 'toca una estrella: solo la suya');
  return out;
}

function drawSwatch(
  ctx: CanvasRenderingContext2D,
  def: RangeDef,
  x: number,
  y: number,
  on: boolean,
) {
  ctx.globalAlpha = on ? 1 : 0.35;
  ctx.fillStyle = def.color;
  if (def.style === 'fill') {
    ctx.globalAlpha *= 0.6;
    ctx.fillRect(x, y, 7, 7);
  } else {
    ctx.fillRect(x, y, 7, 1);
    ctx.fillRect(x, y + 6, 7, 1);
    ctx.fillRect(x, y, 1, 7);
    ctx.fillRect(x + 6, y, 1, 7);
  }
  ctx.globalAlpha = 1;
}

/** Fila de la leyenda de la vista geopolítica. */
export const GEO_LABEL = 'fronteras de las civilizaciones';

/** Muestra de la capa geopolítica: dos colores en diagonal (como las zonas disputadas). */
function drawGeoSwatch(ctx: CanvasRenderingContext2D, x: number, y: number, on: boolean) {
  ctx.globalAlpha = on ? 0.8 : 0.3;
  for (let j = 0; j < 7; j++) {
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = (i + j) % 3 === 0 ? '#5ab0ff' : '#ff8a5a';
      ctx.fillRect(x + i, y + j, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}
