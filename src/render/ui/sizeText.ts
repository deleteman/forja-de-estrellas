// Textos del tamaño de un planeta en su ficha (fase 9): la fila «Supertierra · 4,2 Tierras» y,
// si su tamaño le cambia algo que se nota, por qué («pierde agua y aire», «llegar a Espacial
// tarda ×4»).
import type { Rules } from '../../rules/config';
import { stageAt, stageIndex } from '../../rules/life';
import { massText } from '../../rules/planetSizes';
import type { LifeStatus } from '../../sim/lifeState';
import type { Planet } from '../../sim/planets';
import { categoryOf, massOf } from '../../sim/planetSize';

/** La fila Tamaño, de más largo a más corto (la fila enseña la primera que cabe). */
export function sizeRowText(p: Planet, rules: Rules): string[] {
  const label = categoryOf(p, rules).label;
  return [`${label} · ${massText(massOf(p, rules))}`, label];
}

/** Lo que su tamaño le está haciendo ahora, o null si nada. */
export function sizeNote(
  p: Planet,
  rules: Rules,
  life: LifeStatus | null,
  /** Es el planeta natal de su civilización (el que le pone la trampa). */
  isHome: boolean,
): string | null {
  const cat = categoryOf(p, rules);
  if (cat.loseVolatilesPerMy && p.bars.water + p.bars.gases > 0.001) {
    return `${cat.label}: pierde agua y aire`;
  }
  if (isHome && life?.civId != null && cat.stageTime) {
    const next = stageAt(stageIndex(life.stage, rules) + 1, rules);
    const slow = next ? cat.stageTime[next.id] : undefined;
    if (next && slow && slow > 1) return `${cat.label}: llegar a ${next.label} tarda ×${slow}`;
  }
  return null;
}
