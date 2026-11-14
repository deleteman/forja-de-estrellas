// Títulos dentro del juego (aparte de game.ts para que no crezca): la barra de Logros y la Tienda
// y el aviso al subir. Las cuentas puras están en achievements/titles.ts.
import {
  climbTitle,
  titleBar,
  titleRewards,
  type TitleBar,
  type TitleDef,
} from './achievements/titles';
import type { AchievementTracker } from './achievements/tracker';

/** Lo que dice la medalla al subir de título. */
export function titleLesson(t: TitleDef): string {
  if (t.elements !== undefined) return `Tienes los ${t.elements} elementos de la tabla periódica`;
  if (t.unlocks?.includes('map:infinite')) return 'Te regala el universo infinito: elígelo en Universo nuevo';
  return 'Los títulos suben con el polvo ganado: gastarlo en la tienda no los baja';
}

export class TitleMode {
  constructor(
    private readonly tracker: AchievementTracker,
    private readonly titles: readonly TitleDef[],
    /** Elementos que hay en el universo de ahora. */
    private readonly elements: () => number,
  ) {}

  private get progress() {
    return { dust: this.tracker.dustEarned, elements: this.elements() };
  }

  bar(): TitleBar {
    return titleBar(this.titles, this.progress, this.tracker.title);
  }

  /** Título cuyas recompensas ya están en el tracker. */
  private rewardsOf: string | null | undefined = undefined;

  /** Sube de título si toca y lo anuncia como una medalla. */
  check(medal: (title: string, lesson: string) => void): boolean {
    const r = climbTitle(this.titles, this.progress, this.tracker.title);
    this.tracker.title = r.best;
    if (this.rewardsOf !== r.best) {
      this.rewardsOf = r.best;
      this.tracker.titleRewards = titleRewards(this.titles, r.best);
    }
    if (r.up) medal(`Nuevo título: ${r.up.name}`, titleLesson(r.up));
    return r.up !== null;
  }
}
