// Misiones dentro del juego: recuerda el último evento relevante y elige las tres más cercanas
// (achievements/missions.ts). El botón y el panel están en render/ui/missionsPanel.ts.
import { pickMissions, relevantEvents } from './achievements/missions';
import type { AchievementDef, AchievementTracker } from './achievements/tracker';
import { drawMissions } from './render/ui/missionsPanel';
import { MissionMotion } from './render/ui/missionsMotion';
import type { UiFrame } from './render/ui/widgets';
import type { SimEvent } from './sim/events';

export class MissionMode {
  open = false;
  /** Último evento que mira algún logro (null al empezar: salen las más fáciles). */
  lastEvent: string | null = null;
  private readonly relevant: Set<string>;
  private readonly motion = new MissionMotion();
  /** Logros de las misiones que se han enseñado (la que se va se sigue dibujando un momento). */
  private readonly known = new Map<string, AchievementDef>();
  private wasOpen = false;

  constructor(private readonly tracker: AchievementTracker) {
    this.relevant = relevantEvents(tracker.defs);
  }

  onEvent(e: SimEvent): void {
    if (this.relevant.has(e.type)) this.lastEvent = e.type;
  }

  list(): AchievementDef[] {
    return pickMissions(this.tracker.defs, (id) => this.tracker.isUnlocked(id), this.lastEvent);
  }

  /**
   * El botón y, si está desplegado, las tres misiones (se deslizan al reordenarse, entran y se van
   * con un fundido). `now`: reloj en segundos reales. `show` abre la ficha de una.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    now: number,
    show: (def: AchievementDef) => void,
  ): void {
    const list = this.list();
    for (const d of list) this.known.set(d.id, d);
    const ids = list.map((d) => d.id);
    // Al desplegar, cada una ya está en su sitio: solo se anima lo que cambia con el panel abierto.
    if (this.open && !this.wasOpen) this.motion.snap(ids, now);
    this.wasOpen = this.open;
    const shown = this.open
      ? this.motion.update(ids, now).flatMap((m) => {
          const def = this.known.get(m.id);
          return def ? [{ ...m, def }] : [];
        })
      : [];
    drawMissions(ctx, ui, shown, list.length, {
      open: this.open,
      toggle: () => (this.open = !this.open),
      show: (def) => {
        this.open = false;
        show(def);
      },
    });
  }
}
