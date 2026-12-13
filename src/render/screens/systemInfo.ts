// La columna de datos a la izquierda de la vista de sistema (interfaz, en el lienzo de encima): el
// nombre de la estrella, su tipo o fase (brilla al cambiar), masa, edad y lo próximo que le pasará;
// los datos del sistema múltiple (se tocan para abrir su ficha), los planetas y la leyenda de las
// zonas y de las marcas de vida.
import type { Rules } from '../../rules/config';
import { displayName, lifeInfo, type Body } from '../../sim/bodies';
import { drawText, wrapText } from '../font';
import { formatAgeShort, formatMass } from '../format';
import type { LifeLegendEntry } from '../lifeMarks';
import { phaseLabel, starLook } from '../starColors';
import { belowTimeBar, milestoneText } from '../ui/hud';
import { whiteDwarfLines } from '../ui/systemSheet';
import { MIN_BUTTON, THEME, fitLabel, type UiFrame } from '../ui/widgets';

/** Segundos que la línea de la fase brilla tras un cambio. */
export const PHASE_FLASH_S = 4;
export const INFO_W = 78;

/** Fase o tipo de la estrella como se lee en la vista: el tipo en secuencia principal. */
export function starKindLabel(host: Body): string {
  return host.phase === 'main_sequence' ? starLook(host.type).label : phaseLabel(host.phase);
}

/**
 * Datos de la estrella que se ven siempre a la izquierda de la vista de sistema: tipo o fase,
 * masa, edad y lo próximo que le pasará (en varias líneas si no cabe).
 */
export function starInfoLines(host: Body, rules: Rules, maxW = INFO_W): string[] {
  const lines = [starKindLabel(host), formatMass(host.mass), `Edad ${formatAgeShort(host.age)}`];
  const next = milestoneText(lifeInfo(host, rules), formatAgeShort);
  if (next) lines.push(...wrapText(next, maxW));
  // Una enana blanca: cuánto se ha enfriado y lo cerca que está de la supernova Ia.
  lines.push(...whiteDwarfLines(host, rules));
  return lines;
}

export interface SystemInfo {
  host: Body;
  rules: Rules;
  count: number;
  /** Con una ficha abierta a la derecha: solo los datos de la estrella y del sistema. */
  compact: boolean;
  sincePhase: number;
  systemLines: string[];
  legend: LifeLegendEntry[];
  clock: number;
  ui: UiFrame;
  onSystem?: () => void;
}

export function drawSystemInfo(ctx: CanvasRenderingContext2D, s: SystemInfo): void {
  const { host, rules, count, legend, clock, ui } = s;
  const x = 4;
  let y = belowTimeBar();
  drawText(ctx, fitLabel([displayName(host)], INFO_W), x, y, THEME.gold);
  const flash = s.sincePhase < PHASE_FLASH_S && Math.floor(s.sincePhase * 4) % 2 === 0;
  starInfoLines(host, rules).forEach((line, i) => {
    y += 8;
    const color = i === 0 ? (flash ? THEME.gold : THEME.text) : THEME.dim;
    drawText(ctx, line, x, y, color);
  });
  const sysTop = y + 8;
  for (const line of s.systemLines) {
    for (const part of wrapText(line, INFO_W)) {
      y += 8;
      drawText(ctx, part, x, y, '#9affb0');
    }
  }
  // Los datos del sistema se tocan para abrir su ficha.
  if (s.systemLines.length > 0 && s.onSystem) {
    y += 8;
    drawText(ctx, 'ver ficha >', x, y, THEME.gold);
    const h = Math.max(MIN_BUTTON, y + 8 - sysTop);
    ui.button({ x: 0, y: sysTop - 2, w: INFO_W + 6, h, id: 'system:sheet', onPress: s.onSystem });
  }
  if (s.compact) return;
  y += 10;
  drawText(ctx, count === 1 ? '1 planeta' : `${count} planetas`, x, y, THEME.text);
  if (count === 0) {
    drawText(ctx, 'Sin planetas: nacen de gas', x, y + 10, THEME.dim);
    drawText(ctx, 'con restos de otras estrellas', x, y + 18, THEME.dim);
    y += 18;
  }
  y += 14;
  ctx.fillStyle = '#3aff6a';
  ctx.fillRect(x, y + 1, 6, 2);
  drawText(ctx, 'zona templada', x + 9, y, THEME.dim);
  ctx.fillStyle = '#7ab8ff';
  ctx.fillRect(x, y + 9, 2, 2);
  ctx.fillRect(x + 4, y + 9, 2, 2);
  drawText(ctx, 'línea de hielo', x + 9, y + 8, THEME.dim);
  // Las marcas de vida de los planetas, solo las que hay en este sistema.
  y += 8;
  for (const e of legend) {
    y += 8;
    ctx.fillStyle = e.color;
    if (e.kind === 'ship') {
      // La nave da vueltas a un planetita, como en el mapa.
      ctx.fillStyle = '#5a6080';
      ctx.fillRect(x + 2, y + 1, 2, 2);
      const a = clock * 1.5;
      ctx.fillStyle = e.color;
      ctx.fillRect(Math.round(x + 3 + Math.cos(a) * 3), Math.round(y + 2 + Math.sin(a) * 3), 1, 1);
    } else {
      ctx.fillRect(x + 2, y + 1, 2, 2);
    }
    drawText(ctx, e.label, x + 9, y, THEME.dim);
  }
}
