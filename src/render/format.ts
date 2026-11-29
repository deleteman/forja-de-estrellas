// Números en español para la interfaz: punto de miles y coma decimal («1.000», «0,08»).

/** Formatea con punto de miles y `decimals` decimales con coma. */
export function formatNumber(value: number, decimals = 0): string {
  const negative = value < 0;
  const fixed = Math.abs(value).toFixed(decimals);
  const [int = '0', frac] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (negative ? '-' : '') + grouped + (frac ? `,${frac}` : '');
}

/** Millones con un decimal por debajo de 10 (sin «,0»). */
function millions(years: number): string {
  const m = years / 1e6;
  const text = m < 10 ? formatNumber(m, 1).replace(/,0$/, '') : formatNumber(m);
  return text === '1' ? '1 millón' : `${text} millones`;
}

/** Año del universo para el contador: «Año 12.000», «Año 2.300 millones». */
export function formatYear(years: number): string {
  if (years < 1e6) return `Año ${formatNumber(Math.floor(years))}`;
  return `Año ${millions(years)}`;
}

/** Edad: «12.000 años», «3,4 millones de años». */
export function formatAge(years: number): string {
  if (years < 1e6) return `${formatNumber(Math.floor(years))} años`;
  return `${millions(years)} de años`;
}

/** Edad corta para columnas estrechas: «12.000 años», «3.000 M años». */
export function formatAgeShort(years: number): string {
  if (years < 1e6) return formatAge(years);
  const m = years / 1e6;
  const text = m < 10 ? formatNumber(m, 1).replace(/,0$/, '') : formatNumber(m);
  return `${text} M años`;
}

/**
 * Masa en soles. Se trunca en vez de redondear para no enseñar nunca un umbral que no se ha
 * alcanzado: una enana marrón de 0,0799 soles sale como «0,079», no como «0,080».
 */
export function formatMass(solar: number): string {
  const decimals = solar < 0.1 ? 3 : solar < 10 ? 2 : solar < 100 ? 1 : 0;
  const f = 10 ** decimals;
  const text = formatNumber(Math.floor(solar * f + 1e-9) / f, decimals);
  return `${text} ${text === '1,00' ? 'sol' : 'soles'}`;
}

/** Velocidad real como multiplicador: «×640». */
export function formatSpeed(yearsPerSecond: number, baseYearsPerSecond: number): string {
  const ratio = yearsPerSecond / baseYearsPerSecond;
  return `×${formatNumber(ratio, ratio < 10 ? 1 : 0).replace(/,0$/, '')}`;
}

export function formatPercent(fraction: number): string {
  const pct = fraction * 100;
  return `${formatNumber(pct, pct > 0 && pct < 10 ? 1 : 0).replace(/,0$/, '')}%`;
}

/** Distancia en unidades astronómicas: «0,39 UA», «5,2 UA», «56 UA». */
export function formatAU(au: number): string {
  const decimals = au < 1 ? 2 : au < 10 ? 1 : 0;
  return `${formatNumber(au, decimals).replace(/,0+$/, '')} UA`;
}

/** Distancia de la regla de medir: un decimal por debajo de 100 y ninguno por encima. */
export function formatLightYears(ly: number): string {
  const text = formatNumber(ly, ly < 99.95 ? 1 : 0);
  return `${text} ${text === '1,0' ? 'año luz' : 'años luz'}`;
}

/** Duración de un año del planeta: en días hasta dos años («365 días», «687 días»), luego en años. */
export function formatOrbit(years: number, daysPerYear: number): string {
  const days = years * daysPerYear;
  if (days < 1) return 'menos de un día';
  if (days < 2) return '1 día';
  if (years < 2) return `${formatNumber(Math.round(days))} días`;
  const y =
    years < 10 ? formatNumber(years, 1).replace(/,0$/, '') : formatNumber(Math.round(years));
  return `${y} años`;
}

/** Vuelta de una luna a su planeta: «19 horas», «1,8 días», «27 días». */
export function formatMoonOrbit(days: number): string {
  if (days < 1) return `${formatNumber(Math.max(1, Math.round(days * 24)))} horas`;
  if (days < 10) return `${formatNumber(days, 1).replace(/,0$/, '')} días`;
  return `${formatNumber(Math.round(days))} días`;
}

/** Distancia en kilómetros, redondeada a lo que se lee: «384.000 km», «1,9 M km». */
export function formatKm(km: number): string {
  if (km >= 1e6) return `${formatNumber(km / 1e6, 1).replace(/,0$/, '')} M km`;
  const step = km >= 1e5 ? 1000 : 100;
  return `${formatNumber(Math.round(km / step) * step)} km`;
}

/** Temperatura en grados Celsius a partir de kelvin: «15 °C», «-120 °C». */
export function formatTemp(kelvin: number): string {
  return `${formatNumber(Math.round(kelvin - 273))} °C`;
}
