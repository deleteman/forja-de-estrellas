// Textos del reloj (fase 11, hito 3): qué reloj manda, la fecha de cerca con el día y el aviso al
// cambiar de reloj. Puros: los usa la barra de tiempo (hud.ts) y game.ts.
import type { TimeControl } from '../../sim/time';
import { formatNumber, formatYear } from '../format';

/** Etiqueta de qué reloj manda, bajo la fecha cuando es el cercano. */
export const CLOSE_CLOCK_LABEL = 'Reloj cercano';

/** Día del año (1..daysPerYear) que toca con `years` años transcurridos. */
export function dayOfYear(years: number, daysPerYear: number): number {
  const frac = years - Math.floor(years);
  // Con años de millones la fracción pierde decimales: el margen evita caer un día atrás.
  return Math.min(daysPerYear, Math.floor(frac * daysPerYear + 1e-6) + 1);
}

/**
 * Fecha de cerca: el año entero (con todas sus cifras, para que se le vea correr) y el día.
 * «Año 4.512.003 · día 120».
 */
export function closeDateText(years: number, daysPerYear: number): string {
  return `Año ${formatNumber(Math.floor(years))} · día ${dayOfYear(years, daysPerYear)}`;
}

/** Lo que corre por segundo con el reloj cercano: «1 s = 30 días». */
export function closeSpeedText(daysPerSecond: number, daysPerYear: number): string {
  if (daysPerSecond >= daysPerYear) {
    const y = daysPerSecond / daysPerYear;
    return `1 s = ${formatNumber(y, y < 10 && y % 1 !== 0 ? 1 : 0)} ${y === 1 ? 'año' : 'años'}`;
  }
  return `1 s = ${formatNumber(daysPerSecond)} ${daysPerSecond === 1 ? 'día' : 'días'}`;
}

/** La fecha que enseña la barra de tiempo con el reloj que manda. */
export function clockDateText(time: TimeControl, year: number): string {
  if (!time.close) return formatYear(year);
  return closeDateText(year + time.pendingYears, time.daysPerYear);
}

/** Aviso al cambiar de reloj (al acercarse hasta las personas o al alejarse). */
export function clockNotice(time: TimeControl): string {
  if (!time.close) return 'Reloj cósmico: vuelven los milenios';
  return `${CLOSE_CLOCK_LABEL}: ${closeSpeedText(time.closeDaysPerSecond, time.daysPerYear)}`;
}
