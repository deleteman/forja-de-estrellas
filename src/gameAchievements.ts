// Logros dentro del juego (aparte de game.ts para que no crezca): pasa los eventos al tracker,
// anuncia lo conseguido (medalla, devolución de la tienda, poder nuevo), sube el título y lleva
// las misiones. Los eventos que no salen de la simulación (compartir, leer una ficha...) entran
// por `extra`.
import type { AchievementTracker, Unlock } from './achievements/tracker';
import type { TitleDef } from './achievements/titles';
import { refundNotices, type ShopMode } from './gameShop';
import { TitleMode } from './gameTitles';
import { MissionMode } from './gameMissions';
import { POWERS } from './input/powers/registry';
import { SURFACE_BUTTONS } from './input/surfaceTools';
import type { Sound } from './render/sound';
import type { Notices } from './render/ui/notices';
import type { SimEvent } from './sim/events';

/** Lo que se dice en Logros y al empezar en un universo que salió de un escenario. */
export const SCENARIO_NO_AWARDS = 'Escenario: aquí no se ganan logros';

/**
 * ¿Da logros lo que pasa en este universo? Solo el empezado de cero (no un escenario, un código
 * ni un reto) y fuera del taller del editor. Lo de fuera de la simulación (compartir, abrir un
 * código, ganar un reto) cuenta siempre: entra por `AchievementMode.extra`.
 */
export function worldEarnsAwards(world: { fromScenario: boolean }, inWorkshop: boolean): boolean {
  return !inWorkshop && !world.fromScenario;
}

export class AchievementMode {
  readonly titles: TitleMode;
  readonly missions: MissionMode;

  constructor(
    private readonly tracker: AchievementTracker,
    private readonly shop: ShopMode,
    private readonly notices: Notices,
    private readonly sound: Sound,
    titles: readonly TitleDef[],
    /** Elementos del universo de ahora (para el título Forjador Supremo). */
    elements: () => number,
  ) {
    this.titles = new TitleMode(tracker, titles, elements);
    this.missions = new MissionMode(tracker);
  }

  /** Un evento de la simulación. */
  onEvent(e: SimEvent): void {
    this.missions.onEvent(e);
    this.announce(this.tracker.onEvent(e));
  }

  /** Un evento que no sale de la simulación (`scenario_shared`, `element_read`...). */
  extra(type: string, year: number, data: Record<string, unknown> = {}): void {
    this.onEvent({ ...data, type, year } as SimEvent);
  }

  /** Recuentos y estados (cada fotograma) y el título. */
  check(year: number): void {
    this.announce(this.tracker.check(year));
    if (this.titles.check((t, l) => this.notices.medal(t, l))) this.sound.play('medal');
  }

  private announce(unlocks: Unlock[]): void {
    // Lo que ya se había comprado no es nuevo: el logro devuelve lo pagado.
    const say = (t: string) => this.notices.say(t);
    const bought = refundNotices(this.shop.shop, unlocks, say);
    for (const u of unlocks) {
      this.notices.medal(`${u.def.name} · +${u.dust} de polvo`, u.def.lesson);
      this.sound.play('medal');
      for (const reward of u.def.unlocks.filter((r) => !bought.has(r))) {
        const power =
          POWERS.find((p) => p.requires === reward) ??
          SURFACE_BUTTONS.find((b) => b.requires === reward);
        if (power) this.notices.say(`Nuevo poder: ${power.label}`);
      }
    }
  }
}
