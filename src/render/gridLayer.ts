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
import { THEME, drawPanel, type UiFrame } from './ui/widgets';

const FILL_ALPHA = 0.22;
const EDGE_ALPHA = 0.9;
const GRID_LINE = '#8090ff';
const ROW_H = 13;

export class GridOverlay {
  open = false;
  /** Leyenda plegada: solo una barrita con los colores de los rangos encendidos. */
  collapsed = false;
  private readonly on = new Set(RANGES.filter((r) => r.on).map((r) => r.id));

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
    const { cols, rows } = rules.map;
    const bodies = focus ? [focus] : world.bodies;
    const [wx0, wy0] = camera.toWorld(0, 0);
    const [wx1, wy1] = camera.toWorld(VIEW_W, VIEW_H);
    const view = {
      x0: Math.max(0, Math.floor(wx0)),
      y0: Math.max(0, Math.floor(wy0)),
      x1: Math.min(cols - 1, Math.ceil(wx1)),
      y1: Math.min(rows - 1, Math.ceil(wy1)),
    };
    const cell = camera.cellPx;
    for (const def of RANGES) {
      if (!this.on.has(def.id)) continue;
      const mask = rangeMask(def, bodies, rules, cols, rows);
      for (let y = view.y0; y <= view.y1; y++) {
        for (let x = view.x0; x <= view.x1; x++) {
          if (!mask[y * cols + x]) continue;
          const [sx, sy] = camera.toScreen(x, y);
          if (def.style === 'fill') {
            const s = Math.ceil(cell);
            p.rect(Math.round(sx), Math.round(sy), s, s, def.color, FILL_ALPHA);
            continue;
          }
          const out = (dx: number, dy: number) => {
            const nx = x + dx;
            const ny = y + dy;
            return nx < 0 || ny < 0 || nx >= cols || ny >= rows || !mask[ny * cols + nx];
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
      Math.max(...labels.map((l) => measureText(l) + 14), ...lines.map((l) => measureText(l))) + 8;
    const h = 12 + RANGES.length * ROW_H + lines.length * 8 + 4;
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
    lines.forEach((line, i) => {
      drawText(ctx, line, x + 4, y + 14 + RANGES.length * ROW_H + i * 8, THEME.dim);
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
