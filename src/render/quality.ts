// Calidad del render Pixi: normal (brillo, lente, ondas, filtro de paleta, nubes que se mueven) o
// ligero (nada de eso). Por defecto se elige sola: al arrancar se miden los primeros segundos con
// todo encendido y, si el móvil no llega, se pasa a ligero. Se puede forzar con `?quality=normal`,
// `?quality=light` o volver a lo automático con `?quality=auto` (se recuerda en el navegador), y el
// filtro de paleta se enciende o apaga con `?palette=on|off` (apagado por defecto). Puro.
// data/render.json puede fijar los dos (`quality`, `palette`; null = sin fijar): lo que diga ese
// archivo gana a la dirección y a lo guardado en el navegador.
import type { KeyValue } from './rendererKind';

export type QualityMode = 'normal' | 'light';
export type QualityChoice = QualityMode | 'auto';

export const QUALITY_KEY = 'forja-de-estrellas:quality';
export const PALETTE_FILTER_KEY = 'forja-de-estrellas:palette';

/** Segundos que se miden al arrancar, y los primeros que no cuentan (carga, primeras texturas). */
export const PROBE_SECONDS = 2;
export const PROBE_WARMUP_SECONDS = 0.5;
/** Por debajo de estos fotogramas por segundo (mediana), modo ligero. */
export const LIGHT_BELOW_FPS = 45;

/** Lo que dice la dirección (y se guarda) o lo guardado: una clave con sus valores válidos. */
function setting<T extends string>(
  search: string,
  storage: KeyValue | null,
  param: string,
  key: string,
  valid: readonly T[],
  fallback: T,
): T {
  const raw = new URLSearchParams(search).get(param);
  const fromUrl = valid.find((v) => v === raw);
  if (fromUrl) {
    try {
      storage?.setItem(key, fromUrl);
    } catch {
      // Sin almacenamiento (modo privado): vale solo para esta visita.
    }
    return fromUrl;
  }
  try {
    return valid.find((v) => v === storage?.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Lo que fija data/render.json (null o ausente: no fija nada). */
export interface RenderOverrides {
  quality?: string | null;
  palette?: string | null;
}

const QUALITY_CHOICES = ['auto', 'normal', 'light'] as const;

/**
 * Calidad pedida: normal, ligero o automática. Gana data/render.json (`forced`); si no fija
 * nada, la dirección (`?light=1`, de la sesión 5, es ligero) y lo guardado.
 */
export function qualityChoice(
  search: string,
  storage: KeyValue | null,
  forced: RenderOverrides = {},
): QualityChoice {
  const fixed = QUALITY_CHOICES.find((v) => v === forced.quality);
  if (fixed) return fixed;
  if (new URLSearchParams(search).get('light') === '1') return 'light';
  return setting(search, storage, 'quality', QUALITY_KEY, ['auto', 'normal', 'light'], 'auto');
}

/**
 * ¿Filtro de paleta? Apagado salvo que se encienda (y nunca en modo ligero): cambia mucho el
 * aspecto (el gas y los halos pasan de degradado a bandas), así que lo decide el diseñador.
 */
export const PALETTE_FILTER_DEFAULT = 'off';

export function paletteFilterOn(
  search: string,
  storage: KeyValue | null,
  forced: RenderOverrides = {},
): boolean {
  if (forced.palette === 'on' || forced.palette === 'off') return forced.palette === 'on';
  const v = setting(
    search,
    storage,
    'palette',
    PALETTE_FILTER_KEY,
    ['on', 'off'],
    PALETTE_FILTER_DEFAULT,
  );
  return v === 'on';
}

/** Mediana de fotogramas por segundo de unos tiempos de fotograma (ms). */
export function medianFps(frameMs: readonly number[]): number {
  if (frameMs.length === 0) return 0;
  const sorted = [...frameMs].sort((a, b) => a - b);
  const mid = sorted[Math.floor(sorted.length / 2)]!;
  return mid > 0 ? 1000 / mid : 0;
}

/** Lo que se elige con lo medido. */
export function chooseQuality(frameMs: readonly number[]): QualityMode {
  return medianFps(frameMs) < LIGHT_BELOW_FPS ? 'light' : 'normal';
}

/** Junta los tiempos de fotograma del arranque y dice el modo cuando ha medido bastante. */
export class QualityProbe {
  private elapsed = 0;
  private readonly samples: number[] = [];
  private decided: QualityMode | null = null;

  /** Un fotograma de `dtMs`; devuelve el modo la vez que termina de medir (null las demás). */
  add(dtMs: number): QualityMode | null {
    if (this.decided) return null;
    this.elapsed += dtMs / 1000;
    if (this.elapsed > PROBE_WARMUP_SECONDS) this.samples.push(dtMs);
    if (this.elapsed < PROBE_WARMUP_SECONDS + PROBE_SECONDS) return null;
    this.decided = chooseQuality(this.samples);
    return this.decided;
  }

  get result(): QualityMode | null {
    return this.decided;
  }
}
