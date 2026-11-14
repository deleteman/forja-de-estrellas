// La Tienda del dios dentro del juego (aparte de game.ts para que no crezca): qué se tiene, la
// pantalla (se abre desde la de logros y Atrás vuelve a ella), los avisos de compra y devolución y
// el texto de un poder con candado.
import shopJson from '../data/shop.json';
import { Shop, type ShopItem } from './achievements/shop';
import { titleSourceOf, type TitleBar, type TitleDef } from './achievements/titles';
import type { AchievementTracker, Unlock } from './achievements/tracker';
import { ShopScreen, shopEntries } from './render/screens/shopScreen';
import type { UiFrame } from './render/ui/widgets';

export const SHOP_ITEMS = shopJson as ShopItem[];

/** «Cómpralo en la tienda (10 de polvo) o consigue «Bum»» (o llega a un título). */
export function lockedText(
  shop: Shop,
  tracker: AchievementTracker,
  reward: string,
  titles: readonly TitleDef[] = [],
): string {
  const item = shop.item(reward);
  const title = titleSourceOf(titles, reward);
  if (title && !tracker.sourceOf(reward)) {
    const reach = `llega al título «${title.name}»`;
    return item ? `Cómpralo en la tienda (${item.price} de polvo) o ${reach}` : `Se desbloquea si ${reach}`;
  }
  const source = tracker.sourceOf(reward);
  const achievement = source && !source.hidden ? `«${source.name}»` : 'un logro oculto';
  if (item && source)
    return `Cómpralo en la tienda (${item.price} de polvo) o consigue ${achievement}`;
  if (item) return `Cómpralo en la tienda (${item.price} de polvo)`;
  return source ? `Se desbloquea con ${achievement}` : 'Todavía no disponible';
}

/**
 * Avisos de devolución: un logro que regala algo que ya se había comprado devuelve el polvo.
 * Devuelve las recompensas que ya se tenían compradas (para no anunciarlas como nuevas).
 */
export function refundNotices(shop: Shop, unlocks: readonly Unlock[], say: (t: string) => void) {
  const already = new Set<string>();
  for (const u of unlocks) {
    const back = shop.refundFor(u.def.unlocks);
    if (back > 0) say(`«${u.def.name}» te devuelve ${back} de polvo`);
    for (const r of u.def.unlocks) if (shop.isBought(r)) already.add(r);
  }
  return already;
}

export class ShopMode {
  readonly shop: Shop;
  readonly screen = new ShopScreen();

  constructor(
    private readonly tracker: AchievementTracker,
    /** Los títulos (algunos regalan cosas de la tienda). */
    private readonly titles: readonly TitleDef[] = [],
  ) {
    this.shop = new Shop(SHOP_ITEMS, tracker);
  }

  owns(reward: string): boolean {
    return this.shop.owns(reward);
  }

  /** Texto del candado de algo que aún no se tiene. */
  lockedText(reward: string): string {
    return lockedText(this.shop, this.tracker, reward, this.titles);
  }

  /** Dibuja la tienda. `back` vuelve a la pantalla de logros; `say`, los avisos; `title`, la barra. */
  draw(
    ctx: CanvasRenderingContext2D,
    ui: UiFrame,
    back: () => void,
    say: (t: string) => void,
    title?: TitleBar,
  ) {
    this.screen.draw(ctx, ui, this.shop, {
      ...(title ? { title } : {}),
      sourceOf: (reward) => this.tracker.sourceOf(reward),
      titleOf: (reward) => titleSourceOf(this.titles, reward),
      close: () => {
        this.screen.open = false;
        this.screen.selected = null;
        back();
      },
      buy: (reward) => {
        if (this.shop.buy(reward) !== 'ok') return;
        const label = shopEntries([this.shop.item(reward)!])[0]?.label ?? reward;
        say(`¡${label} ya es tuyo!`);
        this.screen.selected = null;
      },
    });
  }
}
