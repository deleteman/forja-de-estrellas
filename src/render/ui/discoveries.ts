// Aviso de elementos nuevos: las casillas aparecen una a una con el color de su familia.
// Si es un solo elemento se ve su nombre y su dato curioso. Tocarlo abre la tabla periódica.
import familiesJson from '../../../data/families.json';
import { elementByZ } from '../../rules/elements';
import { drawText, wrapText } from '../font';
import { VIEW_H, VIEW_W } from '../screen';
import { THEME, drawPanel, type UiFrame } from './widgets';

const FAMILIES = familiesJson as Record<string, { color: string }>;
const TILE = 12;
const PER_TILE = 0.06;

export class DiscoveryBanner {
  private queue: number[][] = [];
  private current: { zs: number[]; t: number } | null = null;
  private incoming: number[] = [];

  /** Junta los elementos de un mismo fotograma en un solo aviso. */
  add(z: number): void {
    this.incoming.push(z);
  }

  /** Cierra el lote del fotograma. Devuelve true si empieza un aviso nuevo. */
  flush(): boolean {
    if (this.incoming.length === 0) return false;
    this.queue.push(this.incoming);
    this.incoming = [];
    return true;
  }

  private duration(zs: number[]): number {
    return 2.5 + zs.length * PER_TILE;
  }

  update(dt: number): void {
    if (!this.current && this.queue.length) this.current = { zs: this.queue.shift()!, t: 0 };
    if (!this.current) return;
    this.current.t += dt;
    if (this.current.t > this.duration(this.current.zs)) this.current = null;
  }

  draw(ctx: CanvasRenderingContext2D, ui: UiFrame, onTap: () => void): void {
    const c = this.current;
    if (!c) return;
    const w = 228;
    const perRow = Math.floor((w - 12) / (TILE + 1));
    const single = c.zs.length === 1 ? elementByZ(c.zs[0]!) : undefined;
    const factLines = single?.fact ? wrapText(single.fact, w - 12) : [];
    const rows = single ? 0 : Math.ceil(c.zs.length / perRow);
    const h = 16 + (single ? 22 + factLines.length * 7 : rows * (TILE + 1)) + 4;
    const x = Math.round((VIEW_W - w) / 2);
    const y = VIEW_H - 38 - h - 26;
    drawPanel(ctx, { x, y, w, h });
    ui.button({ x, y, w, h, id: 'discoveries', onPress: onTap });
    const title = single ? '¡Nuevo elemento!' : `¡${c.zs.length} elementos nuevos!`;
    drawText(ctx, title, x + 6, y + 5, THEME.gold);

    if (single) {
      const color = FAMILIES[single.family]?.color ?? '#888';
      ctx.fillStyle = color;
      ctx.fillRect(x + 6, y + 15, 20, 18);
      drawText(ctx, single.symbol, x + 16, y + 21, '#0a0c1c', 1, 'center');
      drawText(ctx, single.name, x + 32, y + 18, THEME.text, 2);
      factLines.forEach((l, i) => drawText(ctx, l, x + 6, y + 38 + i * 7, THEME.dim));
      return;
    }
    const shown = Math.min(c.zs.length, Math.floor(c.t / PER_TILE) + 1);
    for (let i = 0; i < shown; i++) {
      const el = elementByZ(c.zs[i]!);
      if (!el) continue;
      const tx = x + 6 + (i % perRow) * (TILE + 1);
      const ty = y + 15 + Math.floor(i / perRow) * (TILE + 1);
      ctx.fillStyle = FAMILIES[el.family]?.color ?? '#888';
      ctx.fillRect(tx, ty, TILE, TILE);
      drawText(ctx, el.symbol, tx + TILE / 2, ty + 4, '#0a0c1c', 1, 'center');
    }
  }
}
