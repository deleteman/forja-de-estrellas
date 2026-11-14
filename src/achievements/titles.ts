// Títulos del dios (sección 11 del GDD): dicen cuánto ha avanzado. Salen del polvo ganado en total
// (gastar nunca baja de título) y, el último, de tener la tabla periódica completa. El mejor título
// alcanzado se guarda, así que tampoco baja al empezar otro universo con menos elementos.
// Los umbrales están en data/rules.json `titles`, de menos a más.

export interface TitleDef {
  id: string;
  name: string;
  /** Polvo ganado en total que hace falta. */
  dust?: number;
  /** Elementos que tiene que haber en el universo. */
  elements?: number;
  /** Lo que regala llegar a él (como los logros: "map:infinite"...). */
  unlocks?: string[];
}

/** Lo que mide los títulos: polvo ganado en total y elementos del universo de ahora. */
export interface TitleProgress {
  dust: number;
  elements: number;
}

export function meetsTitle(t: TitleDef, p: TitleProgress): boolean {
  return p.dust >= (t.dust ?? 0) && p.elements >= (t.elements ?? 0);
}

/** Índice del título que se tiene: el más alto que se cumple o el mejor ya guardado. */
export function titleIndex(defs: readonly TitleDef[], p: TitleProgress, best: string | null) {
  let i = 0;
  defs.forEach((t, k) => {
    if (meetsTitle(t, p)) i = Math.max(i, k);
  });
  const kept = best === null ? -1 : defs.findIndex((t) => t.id === best);
  return Math.max(i, kept);
}

export interface TitleBar {
  current: TitleDef;
  next: TitleDef | null;
  /** «Te faltan 12 para Arquitecto de mundos». */
  text: string;
  /** Parte del camino hasta el siguiente (0..1); 1 con el último título. */
  fraction: number;
}

/** El título de ahora y lo que falta para el siguiente. */
export function titleBar(defs: readonly TitleDef[], p: TitleProgress, best: string | null) {
  const i = titleIndex(defs, p, best);
  const current = defs[i]!;
  const next = defs[i + 1] ?? null;
  if (!next) return { current, next, text: 'Ya tienes el título más alto', fraction: 1 };
  if (next.elements !== undefined) {
    const left = Math.max(0, next.elements - p.elements);
    return {
      current,
      next,
      text: `Te faltan ${left} elementos para ${next.name}`,
      fraction: Math.min(1, p.elements / next.elements),
    };
  }
  const from = current.dust ?? 0;
  const to = next.dust ?? 0;
  const left = Math.max(0, to - p.dust);
  return {
    current,
    next,
    text: `Te faltan ${left} para ${next.name}`,
    fraction: to > from ? Math.min(1, Math.max(0, (p.dust - from) / (to - from))) : 1,
  };
}

/**
 * Sube de título si toca. `best` null (partida de antes de los títulos) solo apunta el de
 * ahora, sin aviso: no se anuncian de golpe títulos que ya se tenían.
 */
export function climbTitle(
  defs: readonly TitleDef[],
  p: TitleProgress,
  best: string | null,
): { best: string; up: TitleDef | null } {
  const i = titleIndex(defs, p, best);
  const reached = defs[i]!;
  const before = best === null ? i : defs.findIndex((t) => t.id === best);
  return { best: reached.id, up: i > before ? reached : null };
}

/** Lo que regalan los títulos que ya se tienen (hasta `best`, incluido). */
export function titleRewards(defs: readonly TitleDef[], best: string | null): Set<string> {
  const out = new Set<string>();
  const upTo = best === null ? -1 : defs.findIndex((t) => t.id === best);
  for (let k = 0; k <= upTo; k++) for (const r of defs[k]!.unlocks ?? []) out.add(r);
  return out;
}

/** El título que regala una recompensa (para la pista del candado). */
export function titleSourceOf(defs: readonly TitleDef[], reward: string): TitleDef | undefined {
  return defs.find((t) => t.unlocks?.includes(reward));
}
