// Los tamaños de mapa que se eligen en Universo nuevo: los de rules.json `map.sizes` y, al final,
// el infinito (con candado hasta comprarlo o llegar al título que lo regala).
import type { Rules } from '../../rules/config';
import { infiniteSizeIndex, mapSizeFor, mapSizeLabel } from '../../rules/laws';

export interface SizeChoice {
  label: string;
  short: string;
  /** La recompensa que falta para poder elegirlo (null si se puede). */
  locked: string | null;
}

export function sizeChoices(rules: Rules, owns: (reward: string) => boolean): SizeChoice[] {
  const out: SizeChoice[] = rules.map.sizes.map(([cols, rows]) => ({
    label: `${cols}×${rows}`,
    short: `${cols}`,
    locked: null,
  }));
  const reward = rules.map.infinite.reward;
  out.push({ label: 'Infinito', short: 'Inf', locked: owns(reward) ? null : reward });
  return out;
}

/** El tamaño elegido: la ley que le toca, el texto de la pregunta y su candado si lo tiene. */
export function sizePick(
  rules: Rules,
  index: number,
  owns: (reward: string) => boolean,
): { index: number; text: string; locked: string | null } {
  const i = Math.min(infiniteSizeIndex(rules), Math.max(0, Math.round(index)));
  const size = mapSizeFor({ ...rules, laws: { ...rules.laws, mapSize: i } });
  const locked = sizeChoices(rules, owns)[i]?.locked ?? null;
  const text = size.infinite ? 'infinito' : `de ${mapSizeLabel(size)} celdas`;
  return { index: i, text, locked };
}
