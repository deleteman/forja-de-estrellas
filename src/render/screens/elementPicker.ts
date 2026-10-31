// Selector de elemento para Sembrar: solo aparecen los que ya existen en este universo.
import familiesJson from '../../../data/families.json';
import { elementByZ } from '../../rules/elements';
import type { World } from '../../sim/state';
import { drawText } from '../font';
import { VIEW_H, VIEW_W } from '../screen';
import { THEME, drawButton, drawScreen, type UiFrame } from '../ui/widgets';

const FAMILIES = familiesJson as Record<string, { color: string }>;
const TILE = 32;

export class ElementPicker {
  open = false;
  selected: number | null = null;

  draw(ctx: CanvasRenderingContext2D, ui: UiFrame, world: World, onClose: () => void) {
    drawScreen(ctx, ui, VIEW_W, VIEW_H);
    drawText(ctx, '¿Qué elemento siembras?', 8, 10, THEME.gold, 2);
    const close = { x: VIEW_W - 34, y: 2, w: 32, h: 32 };
    drawButton(ctx, close, { icon: 'close' });
    ui.button({ ...close, id: 'picker:close', onPress: onClose });

    const zs = Object.keys(world.discovered)
      .map(Number)
      .sort((a, b) => a - b);
    const perRow = Math.floor((VIEW_W - 8) / (TILE + 1));
    zs.forEach((z, i) => {
      const el = elementByZ(z);
      if (!el) return;
      const r = {
        x: 4 + (i % perRow) * (TILE + 1),
        y: 40 + Math.floor(i / perRow) * (TILE + 1),
        w: TILE,
        h: TILE,
      };
      if (r.y + r.h > VIEW_H) return;
      ctx.fillStyle = FAMILIES[el.family]?.color ?? '#888';
      ctx.globalAlpha = this.selected === z ? 1 : 0.6;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.globalAlpha = 1;
      drawText(ctx, el.symbol, r.x + r.w / 2, r.y + 8, '#0a0c1c', 2, 'center');
      drawText(ctx, String(z), r.x + r.w / 2, r.y + 24, '#0a0c1c', 1, 'center');
      ui.button({
        ...r,
        id: `picker:${z}`,
        onPress: () => {
          this.selected = z;
          onClose();
        },
      });
    });
  }
}
