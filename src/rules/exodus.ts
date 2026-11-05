// Reglas puras de la huida de una civilización cuando su estrella muere (sim/exodus.ts): cuándo
// abrasa un planeta (ni las cúpulas aguantan), cuánta gente se pierde al mudarse y cómo se
// recupera. Los números están en rules.json (`life.exodus`).
import type { Rules } from './config';

/** ¿Ni las cúpulas aguantan este calor? */
export function scorching(tempK: number, rules: Rules): boolean {
  return tempK > rules.life.exodus.domeMaxK;
}

/** Fracción de la gente que vuelve a haber `years` años después de una mudanza (0..1). */
export function survivorShare(share: number, years: number, rules: Rules): number {
  const t = Math.min(1, Math.max(0, years / (rules.life.exodus.recoverMy * 1e6)));
  return share + (1 - share) * t;
}

/** La pérdida (0..1) de una mudanza con la tirada `roll`: entre lossMin y lossMax. */
export function exodusLoss(roll: number, rules: Rules): number {
  const e = rules.life.exodus;
  return e.lossMin + (e.lossMax - e.lossMin) * Math.min(1, Math.max(0, roll));
}
