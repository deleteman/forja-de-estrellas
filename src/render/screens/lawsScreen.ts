// Pantalla de las leyes del universo (sección 9 del GDD): deslizadores a la izquierda;
// interruptores y la explicación de la última ley tocada a la derecha. Los cambios se aplican en
// caliente. El tamaño del mapa se elige en el menú, al empezar un universo nuevo.
import type { Rules } from '../../rules/config';
import {
  SLIDERS,
  SWITCHES,
  clampLaw,
  withLaws,
  type Laws,
  type SliderLaw,
  type SwitchLaw,
} from '../../rules/laws';
import { dustFactor, dustPercentText, lawDustCut } from '../../rules/stardust';
import { drawText, measureText, wrapText } from '../font';
import { LAWS_INTRO, NORMAL_LABEL, NOW_LABEL, lawEffect, lawText } from '../ui/lawText';
import { VIEW_H, VIEW_W } from '../screen';
import {
  MIN_BUTTON,
  THEME,
  drawButton,
  drawScreen,
  fitLabel,
  type Rect,
  type UiFrame,
} from '../ui/widgets';

export interface LawsActions {
  /** Suelta un deslizador en un valor (ya ajustado a su paso). */
  setSlider(id: SliderLaw, value: number): void;
  toggle(id: SwitchLaw): void;
  /** Todas las leyes (menos el tamaño del mapa) a su valor normal. */
  reset(): void;
  close(): void;
  /** Aviso en lugar de la nota del asterisco (con un reto en marcha). */
  warning?: string;
}

const TOP = 40;
const MARGIN = 8;
const LABEL_H = 9;
const BAR_H = 30;
const SLIDER_ROW = LABEL_H + BAR_H + 3;
const SWITCH_ROW = MIN_BUTTON + 2;
const LINE_H = 8;

/** Dónde va cada cosa, según el tamaño de la pantalla. */
export interface LawsLayout {
  sliders: Array<{ label: { x: number; y: number }; bar: Rect }>;
  switches: Rect[];
  /** Panel con la explicación de la ley elegida. */
  info: Rect;
  reset: Rect;
  close: Rect;
}

export function lawsLayout(w = VIEW_W, h = VIEW_H): LawsLayout {
  const colW = Math.floor((w - 3 * MARGIN) / 2);
  const left = MARGIN;
  const right = 2 * MARGIN + colW;
  const sliders = SLIDERS.map((_, i) => {
    const y = TOP + i * SLIDER_ROW;
    return { label: { x: left, y }, bar: { x: left, y: y + LABEL_H, w: colW, h: BAR_H } };
  });
  // Interruptores de dos en dos, para dejar sitio a la explicación.
  const halfW = Math.floor((colW - 2) / 2);
  const switches = SWITCHES.map((_, i) => ({
    x: right + (i % 2) * (halfW + 2),
    y: TOP + Math.floor(i / 2) * SWITCH_ROW,
    w: halfW,
    h: MIN_BUTTON,
  }));
  const infoY = TOP + Math.ceil(SWITCHES.length / 2) * SWITCH_ROW + 2;
  const info = { x: right, y: infoY, w: colW, h: Math.max(0, h - infoY - 4) };
  const close = { x: w - MIN_BUTTON - 2, y: 2, w: MIN_BUTTON, h: MIN_BUTTON };
  const reset = { x: close.x - 64 - 4, y: 2, w: 64, h: MIN_BUTTON };
  return { sliders, switches, info, reset, close };
}

/** Parte de la barra (0..1) que ocupa un valor de su rango. */
export function sliderFraction(id: SliderLaw, value: number, rules: Rules): number {
  const lim = rules.lawLimits[id];
  if (!lim || lim.max <= lim.min) return 0;
  return Math.min(1, Math.max(0, (value - lim.min) / (lim.max - lim.min)));
}

/** Valor que corresponde a tocar la barra en `sx` (ajustado al paso). */
export function sliderValueAt(id: SliderLaw, bar: Rect, sx: number, rules: Rules): number {
  const lim = rules.lawLimits[id];
  if (!lim) return 0;
  const f = Math.min(1, Math.max(0, (sx - bar.x) / bar.w));
  return clampLaw(id, lim.min + f * (lim.max - lim.min), rules);
}

/** «-40 %»: lo que esta ley quita ahora del polvo de cada logro ('' si no quita nada). */
export function dustCutText(id: string, laws: Laws, normal: Laws, rules: Rules): string {
  const cut = lawDustCut(id, laws, normal, rules);
  return cut > 0.005 ? `-${Math.round(cut * 100)} %` : '';
}

/** Valor con coma decimal: «×1,5» en las leyes que multiplican, «0,3» en la metalicidad. */
export function lawValueText(id: SliderLaw, value: number): string {
  const n = String(Math.round(value * 100) / 100).replace('.', ',');
  return id === 'initialMetallicity' ? n : `×${n}`;
}

export interface InfoLine {
  text: string;
  color: string;
}

/**
 * Líneas del panel de explicación: nombre, qué cambia y su efecto ahora y con las leyes normales
 * (este último solo si es distinto). Sin ley elegida, la invitación a tocar una.
 */
export function infoLines(id: string | null, now: Rules, normal: Rules, width: number): InfoLine[] {
  const wrap = (text: string, color: string) =>
    wrapText(text, width).map((t) => ({ text: t, color }));
  if (!id) return wrap(LAWS_INTRO, THEME.dim);
  const t = lawText(id);
  const out: InfoLine[] = [{ text: t.label, color: THEME.gold }, ...wrap(t.what, THEME.text)];
  const effect = lawEffect(id, now);
  const usual = lawEffect(id, normal);
  if (effect)
    out.push({ text: '', color: THEME.dim }, ...wrap(`${NOW_LABEL}: ${effect}`, THEME.gold));
  if (usual && usual !== effect) out.push(...wrap(`${NORMAL_LABEL}: ${usual}`, THEME.dim));
  return out;
}

export class LawsScreen {
  open = false;
  /** Valor de un deslizador mientras se arrastra (se aplica al soltar). */
  private dragging: { id: SliderLaw; value: number } | null = null;
  /** Ley que se explica en el panel (la última tocada; null = aún ninguna). */
  selected: string | null = null;

  draw(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    laws: Laws,
    normal: Laws,
    rules: Rules,
    actions: LawsActions,
  ): void {
    drawScreen(ctx, ui, VIEW_W, VIEW_H);
    const layout = lawsLayout();
    drawText(ctx, 'Leyes del universo', MARGIN, 10, THEME.gold, 2);
    // Polvo de estrellas por logro con las leyes de ahora (en directo mientras se arrastra).
    const liveLaws = this.dragging ? { ...laws, [this.dragging.id]: this.dragging.value } : laws;
    const dust = `Polvo por logro: ${dustPercentText(dustFactor(liveLaws, normal, rules))}`;
    const full = dustFactor(liveLaws, normal, rules) >= 1;
    drawText(ctx, dust, MARGIN, 28, full ? THEME.text : THEME.warn);
    const note = actions.warning ?? '· logros con leyes cambiadas: *';
    const noteColor = actions.warning ? THEME.warn : THEME.dim;
    drawText(ctx, note, MARGIN + measureText(dust) + 4, 28, noteColor);
    drawButton(ctx, layout.close, { icon: 'close' });
    ui.button({ ...layout.close, id: 'laws:close', onPress: actions.close });
    drawButton(ctx, layout.reset, { label: 'Normales', short: 'Norm.' });
    ui.button({ ...layout.reset, id: 'laws:reset', onPress: actions.reset });

    SLIDERS.forEach((def, i) => {
      const { label, bar } = layout.sliders[i]!;
      const live = this.dragging?.id === def.id ? this.dragging.value : laws[def.id];
      const changed = live !== normal[def.id];
      const value = lawValueText(def.id, live);
      const name = lawText(def.id).label;
      const color = this.selected === def.id ? THEME.gold : THEME.text;
      drawText(ctx, fitLabel([name], bar.w - 64), label.x, label.y, color);
      drawText(ctx, value, bar.x + bar.w, label.y, changed ? THEME.gold : THEME.dim, 1, 'right');
      const cut = dustCutText(def.id, liveLaws, normal, rules);
      if (cut) {
        const x = bar.x + bar.w - measureText(value) - 4;
        drawText(ctx, cut, x, label.y, THEME.warn, 1, 'right');
      }
      this.drawBar(
        ctx,
        bar,
        sliderFraction(def.id, live, rules),
        sliderFraction(def.id, normal[def.id], rules),
        changed,
      );
      const at = (sx: number) => sliderValueAt(def.id, bar, sx, rules);
      ui.draggable({
        ...bar,
        id: `laws:${def.id}`,
        onTap: (sx = bar.x) => {
          this.selected = def.id;
          actions.setSlider(def.id, at(sx));
        },
        onDrag: (sx) => {
          this.selected = def.id;
          this.dragging = { id: def.id, value: at(sx) };
        },
        onDrop: (sx) => {
          this.dragging = null;
          actions.setSlider(def.id, at(sx));
        },
      });
    });

    SWITCHES.forEach((def, i) => {
      const r = layout.switches[i]!;
      const on = laws[def.id];
      const t = lawText(def.id);
      const cut = dustCutText(def.id, liveLaws, normal, rules);
      const mark = `${on ? 'sí' : 'no'}${on !== normal[def.id] ? ' *' : ''}${cut ? ` ${cut}` : ''}`;
      drawButton(ctx, r, {
        label: `${t.short ?? t.label}: ${mark}`,
        short: `${(t.short ?? t.label).slice(0, 6)}: ${mark}`,
        active: on,
      });
      ui.button({
        ...r,
        id: `laws:${def.id}`,
        onPress: () => {
          this.selected = def.id;
          actions.toggle(def.id);
        },
      });
    });

    const shown =
      this.dragging !== null
        ? withLaws(rules, { ...laws, [this.dragging.id]: this.dragging.value }, rules.map)
        : rules;
    this.drawInfo(ctx, layout.info, shown, withLaws(rules, normal, rules.map));
  }

  /** La explicación de la ley elegida: qué cambia, cómo está ahora y cómo es lo normal. */
  private drawInfo(ctx: CanvasRenderingContext2D, r: Rect, now: Rules, normal: Rules): void {
    ctx.fillStyle = THEME.button;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    const lines = infoLines(this.selected, now, normal, r.w - 8);
    let y = r.y + 4;
    for (const line of lines) {
      if (y + 5 > r.y + r.h) break;
      if (line.text) drawText(ctx, line.text, r.x + 4, y, line.color);
      y += LINE_H;
    }
  }

  private drawBar(
    ctx: CanvasRenderingContext2D,
    bar: Rect,
    fraction: number,
    normalFraction: number,
    changed: boolean,
  ): void {
    const y = bar.y + Math.floor(bar.h / 2) - 1;
    ctx.fillStyle = THEME.border;
    ctx.fillRect(bar.x, y, bar.w, 3);
    // Marca del valor normal, para volver a él a ojo.
    ctx.fillStyle = THEME.dim;
    ctx.fillRect(Math.round(bar.x + normalFraction * (bar.w - 1)), y - 4, 1, 11);
    // El tirador.
    const kx = Math.round(bar.x + fraction * (bar.w - 6));
    ctx.fillStyle = changed ? THEME.gold : THEME.text;
    ctx.fillRect(kx, bar.y + 6, 6, bar.h - 12);
  }
}
