// Pantalla de elementos del editor: la tabla periódica, y cada casilla se toca para decidir si el
// elemento ya existe en el escenario. El hidrógeno y el helio están siempre.
import familiesJson from '../../../data/families.json';
import { ELEMENTS } from '../../rules/elements';
import { isFixedElement } from '../../sim/editor';
import type { World } from '../../sim/state';
import { drawText } from '../font';
import { VIEW_H, VIEW_W } from '../screen';
import { THEME, drawButton, drawScreen, type UiFrame } from '../ui/widgets';
import { cellRect } from './periodicTable';

const FAMILIES = familiesJson as Record<string, { color: string }>;

export class EditorElementsScreen {
  open = false;

  draw(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    world: World,
    toggle: (z: number) => void,
    onClose: () => void,
  ): void {
    drawScreen(ctx, ui, VIEW_W, VIEW_H);
    const count = Object.keys(world.discovered).length;
    drawText(ctx, 'Elementos del escenario', 8, 8, THEME.gold, 2);
    drawText(ctx, `${count} de 118 · toca para poner o quitar`, 8, 22, THEME.text);
    const close = { x: VIEW_W - 34, y: 2, w: 32, h: 28 };
    drawButton(ctx, close, { icon: 'close' });
    ui.button({ ...close, id: 'editorEl:close', onPress: onClose });

    for (const el of ELEMENTS) {
      const r = cellRect(el.z);
      const on = !!world.discovered[el.z];
      ctx.fillStyle = on ? (FAMILIES[el.family]?.color ?? '#888888') : '#14162a';
      ctx.globalAlpha = on ? 0.85 : 1;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.globalAlpha = 1;
      drawText(ctx, el.symbol, r.x + r.w / 2, r.y + 7, on ? '#0a0c1c' : '#4a4e70', 1, 'center');
      if (isFixedElement(el.z)) continue;
      ui.button({ ...r, id: `editorEl:${el.z}`, onPress: () => toggle(el.z) });
    }
  }
}
