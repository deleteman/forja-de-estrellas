// La barra de poderes dentro del juego (aparte de game.ts para que no crezca): qué poder y qué
// pestaña están elegidos, la página, el tamaño del pincel, elegir un poder (o decir por qué tiene
// candado) y dibujar la barra con las opciones del poder elegido.
import type { Rules } from './rules/config';
import { POWERS, categoriesFor, powerById, powersIn } from './input/powers/registry';
import type { Power, PowerCategory, PowerEnv } from './input/powers/types';
import { drawPowerBar } from './render/ui/hud';
import { drawPowerOptions } from './render/ui/powerOptions';
import type { UiFrame } from './render/ui/widgets';

export interface PowerBarHost {
  env(): PowerEnv;
  rules(): Rules;
  isLocked(p: Power): boolean;
  /** Dice por qué tiene candado (y cómo conseguirlo). */
  sayLocked(p: Power): void;
  /** No hay elemento elegido para los poderes que lo necesitan. */
  noElement(): boolean;
  /** En el editor (sale su pestaña). */
  editing(): boolean;
  /** En la vista de sistema (las opciones del poder no se enseñan). */
  inSystem(): boolean;
}

export class PowerBarMode {
  powerId = 'brush';
  category: PowerCategory = 'create';
  page = 0;
  brushSize = 1;

  constructor(private readonly host: PowerBarHost) {}

  get power(): Power {
    return powerById(this.powerId) ?? POWERS[0]!;
  }

  /** Radio del pincel en celdas. */
  get brushRadius(): number {
    return this.host.rules().gas.brushRadii[this.brushSize] ?? 1;
  }

  setTool(category: PowerCategory, powerId: string): void {
    this.category = category;
    this.powerId = powerId;
    this.page = 0;
  }

  /** Si la pestaña o el poder de ahora son del editor, vuelve a los normales. */
  leaveEditorTools(): void {
    if (this.category === 'editor') this.category = 'create';
    if (this.power.category === 'editor') this.powerId = 'brush';
    this.page = 0;
  }

  select(p: Power): void {
    const h = this.host;
    if (h.isLocked(p)) {
      h.sayLocked(p);
      return;
    }
    if (p.id === this.powerId) {
      // Tocar otra vez Pincel, Borrar o Sembrar cambia el tamaño del pincel.
      if (p.id === 'brush' || p.id === 'eraser') {
        this.brushSize = (this.brushSize + 1) % h.rules().gas.brushRadii.length;
      }
      p.onReselect?.(h.env());
    } else if (p.needsElement && h.noElement()) {
      h.env().openElementPicker();
    }
    this.powerId = p.id;
  }

  draw(ctx: CanvasRenderingContext2D, ui: UiFrame): void {
    const h = this.host;
    drawPowerBar(ctx, ui, {
      categories: categoriesFor(h.editing()),
      activeCategory: this.category,
      powers: powersIn(this.category),
      activeId: this.powerId,
      brushSize: this.brushSize,
      brushSizes: h.rules().gas.brushRadii.length,
      isLocked: (p) => h.isLocked(p),
      onSelect: (p) => this.select(p),
      onCategory: (id) => {
        this.category = id as PowerCategory;
        this.page = 0;
      },
      page: this.page,
      onPage: (page) => (this.page = page),
    });
    // Las opciones del poder elegido (la masa de la Estrella del editor...) siempre a la vista.
    const p = this.power;
    if (p.options && !h.inSystem() && !h.isLocked(p)) {
      const env = h.env();
      const choose = (id: string) => p.choose?.(env, id);
      drawPowerOptions(
        ctx,
        ui,
        p.options(env),
        p.chosen?.(env) ?? '',
        p.detail?.(env) ?? '',
        choose,
      );
    }
  }
}
