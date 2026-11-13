// Tienda del dios (sección 11 del GDD): lo que tiene candado se compra con el polvo de estrellas
// que dan los logros. «El logro o la compra, lo que llegue antes»: si luego llega el logro que lo
// regalaba, el polvo pagado vuelve solo (lo pagado por algo que ya regala un logro no cuenta como
// gastado). Lo comprado es para siempre y vale en todos los universos. Puro: precios de
// data/shop.json; el polvo ganado y los regalos de los logros los da el tracker.

export interface ShopItem {
  /** Recompensa que da, la misma que pide el poder («power:supernova»). */
  reward: string;
  price: number;
  /** Qué hace, en una frase. */
  text: string;
}

/** Lo que la tienda necesita saber del jugador (el tracker de logros). */
export interface DustOwner {
  readonly dustEarned: number;
  /** ¿Lo regala ya un logro conseguido? */
  hasReward(reward: string): boolean;
}

/** Lo que se guarda: lo comprado y lo que costó (por si cambia el precio). */
export interface ShopState {
  bought: Record<string, number>;
}

export type ItemStatus =
  /** Lo regaló un logro (y, si se había comprado, se devolvió). */
  | 'gift'
  | 'bought'
  | 'buyable'
  /** No llega el polvo. */
  | 'poor';

export type BuyResult = 'ok' | 'owned' | 'poor' | 'unknown';

export class Shop {
  private bought = new Map<string, number>();

  constructor(
    readonly items: readonly ShopItem[],
    private readonly owner: DustOwner,
  ) {}

  item(reward: string): ShopItem | undefined {
    return this.items.find((i) => i.reward === reward);
  }

  /** Polvo gastado: lo pagado por lo que ningún logro regala todavía. */
  get spent(): number {
    let total = 0;
    for (const [reward, paid] of this.bought) if (!this.owner.hasReward(reward)) total += paid;
    return total;
  }

  /** Polvo que queda para gastar. */
  get balance(): number {
    return Math.max(0, this.owner.dustEarned - this.spent);
  }

  /** ¿Se ha comprado (aunque luego lo haya regalado un logro)? */
  isBought(reward: string): boolean {
    return this.bought.has(reward);
  }

  /** ¿Se puede usar? (lo regala un logro o se compró). */
  owns(reward: string): boolean {
    return this.owner.hasReward(reward) || this.bought.has(reward);
  }

  status(item: ShopItem): ItemStatus {
    if (this.owner.hasReward(item.reward)) return 'gift';
    if (this.bought.has(item.reward)) return 'bought';
    return this.balance >= item.price ? 'buyable' : 'poor';
  }

  buy(reward: string): BuyResult {
    const item = this.item(reward);
    if (!item) return 'unknown';
    if (this.owns(reward)) return 'owned';
    if (this.balance < item.price) return 'poor';
    this.bought.set(reward, item.price);
    return 'ok';
  }

  /**
   * Polvo que devuelve conseguir un logro con estas recompensas: lo pagado por las que se habían
   * comprado. Hay que preguntarlo cuando el logro llega (el saldo ya lo tiene en cuenta solo).
   */
  refundFor(rewards: readonly string[]): number {
    let total = 0;
    for (const r of rewards) total += this.bought.get(r) ?? 0;
    return total;
  }

  toState(): ShopState {
    return { bought: Object.fromEntries(this.bought) };
  }

  /** Recupera lo comprado (lo que ya no esté en la tienda se ignora). */
  restore(state: ShopState | undefined): void {
    this.bought.clear();
    for (const [reward, paid] of Object.entries(state?.bought ?? {})) {
      if (this.item(reward) && Number.isFinite(paid) && paid >= 0) this.bought.set(reward, paid);
    }
  }
}
