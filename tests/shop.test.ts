// Tienda del dios: saldo, comprar, devolución, lo que se vende, los pinceles de vida y el guardado.
import { includedScenarios } from '../src/share/included';
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { Shop, type DustOwner, type ShopItem } from '../src/achievements/shop';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { SHOP_ITEMS, lockedText, refundNotices } from '../src/gameShop';
import { POWERS } from '../src/input/powers/registry';
import { SURFACE_BUTTONS } from '../src/input/surfaceTools';
import {
  CATEGORY_NAMES,
  shopButtonRect,
  tabStep,
  tabsRight,
} from '../src/render/screens/achievementsScreen';
import { buyLabel, freeWithText, shopEntries, shopRows } from '../src/render/screens/shopScreen';
import { rules } from '../src/rules/config';
import { titleRewards, titleSourceOf } from '../src/achievements/titles';
import { sizeChoices } from '../src/render/screens/mapSizes';
import { deserialize, serialize } from '../src/save/serialize';
import { createWorld } from '../src/sim/world';

const defs = achievementsJson as AchievementDef[];
const items: ShopItem[] = [
  { reward: 'power:a', price: 5, text: 'A' },
  { reward: 'power:b', price: 10, text: 'B' },
];

/** Un jugador de pruebas: polvo ganado y regalos de logros que se pueden cambiar. */
function owner(earned: number, gifts: string[] = []): DustOwner & { gifts: Set<string> } {
  const o = {
    dustEarned: earned,
    gifts: new Set(gifts),
    hasReward: (r: string) => o.gifts.has(r),
  };
  return o;
}

describe('saldo y compras', () => {
  it('comprar resta del saldo y lo deja para siempre', () => {
    const shop = new Shop(items, owner(12));
    expect(shop.balance).toBe(12);
    expect(shop.status(items[0]!)).toBe('buyable');
    expect(shop.buy('power:a')).toBe('ok');
    expect(shop.balance).toBe(7);
    expect(shop.owns('power:a')).toBe(true);
    expect(shop.status(items[0]!)).toBe('bought');
    expect(shop.buy('power:a')).toBe('owned');
  });

  it('sin polvo suficiente no se compra', () => {
    const shop = new Shop(items, owner(7));
    expect(shop.status(items[1]!)).toBe('poor');
    expect(shop.buy('power:b')).toBe('poor');
    expect(shop.owns('power:b')).toBe(false);
    expect(shop.buy('power:x')).toBe('unknown');
  });

  it('lo que ya regala un logro no se compra', () => {
    const shop = new Shop(items, owner(50, ['power:b']));
    expect(shop.status(items[1]!)).toBe('gift');
    expect(shop.buy('power:b')).toBe('owned');
  });

  it('si llega el logro que lo regalaba, el polvo vuelve', () => {
    const o = owner(12);
    const shop = new Shop(items, o);
    shop.buy('power:a');
    expect(shop.balance).toBe(7);
    expect(shop.refundFor(['power:a', 'power:z'])).toBe(5);
    o.gifts.add('power:a');
    expect(shop.balance).toBe(12);
    expect(shop.status(items[0]!)).toBe('gift');
  });

  it('se guarda lo pagado, y lo que ya no está en la tienda se olvida', () => {
    const shop = new Shop(items, owner(20));
    shop.buy('power:b');
    const again = new Shop(items, owner(20));
    again.restore({ bought: { ...shop.toState().bought, 'power:viejo': 3 } });
    expect(again.balance).toBe(10);
    expect(again.toState().bought).toEqual({ 'power:b': 10 });
  });
});

describe('lo que se vende (data/shop.json)', () => {
  const locked = [
    ...POWERS.filter((p) => p.requires).map((p) => p.requires!),
    ...SURFACE_BUTTONS.filter((b) => b.requires).map((b) => b.requires!),
    ...includedScenarios()
      .filter((s) => s.requires)
      .map((s) => s.requires!),
    // El botón Infinito de Universo nuevo (screens/mapSizes.ts).
    ...sizeChoices(rules, () => false)
      .filter((c) => c.locked)
      .map((c) => c.locked!),
  ];
  /** Lo que el GDD (sección 11) vende sin logro que lo regale. */
  const SHOP_ONLY = ['scenario:fin_de_los_tiempos'];

  it('todo lo que tiene candado se vende, y no se vende nada que no exista', () => {
    const sold = SHOP_ITEMS.map((i) => i.reward);
    expect(new Set(sold).size).toBe(sold.length);
    expect([...sold].sort()).toEqual([...new Set(locked)].sort());
  });

  it('precios enteros y positivos, y una frase para cada uno', () => {
    for (const i of SHOP_ITEMS) {
      expect(Number.isInteger(i.price) && i.price > 0, i.reward).toBe(true);
      expect(i.text.length, i.reward).toBeGreaterThan(5);
    }
  });

  it('cada artículo tiene también un logro o un título que lo regala (salvo los de solo tienda)', () => {
    for (const i of SHOP_ITEMS.filter((x) => !SHOP_ONLY.includes(x.reward))) {
      expect(
        defs.some((d) => d.unlocks.includes(i.reward)) || !!titleSourceOf(rules.titles, i.reward),
        i.reward,
      ).toBe(true);
    }
  });

  it('el infinito cuesta caro (25) y lo regala el título Dios de las estrellas', () => {
    expect(SHOP_ITEMS.find((i) => i.reward === 'map:infinite')?.price).toBe(25);
    expect(titleSourceOf(rules.titles, 'map:infinite')?.id).toBe('dios');
    expect(titleRewards(rules.titles, 'jardinero').has('map:infinite')).toBe(false);
    expect(titleRewards(rules.titles, 'dios').has('map:infinite')).toBe(true);
    expect(titleRewards(rules.titles, 'supremo').has('map:infinite')).toBe(true);
  });

  it('el título regala el infinito en el tracker, y el candado lo dice', () => {
    const t = new AchievementTracker(defs, { count: () => 0, state: () => 0 });
    const shop = new Shop(SHOP_ITEMS, t);
    expect(shop.owns('map:infinite')).toBe(false);
    expect(lockedText(shop, t, 'map:infinite', rules.titles)).toBe(
      'Cómpralo en la tienda (25 de polvo) o llega al título «Dios de las estrellas»',
    );
    t.titleRewards = titleRewards(rules.titles, 'dios');
    expect(shop.owns('map:infinite')).toBe(true);
    expect(freeWithText(undefined, rules.titles[4])).toBe('o gratis con el título «Dios de las estrellas»');
  });

  it('todo junto se puede comprar sin conseguir todos los logros', () => {
    const total = SHOP_ITEMS.reduce((s, i) => s + i.price, 0);
    const points = defs.reduce((s, d) => s + d.points, 0);
    expect(total).toBeLessThan(points);
  });

  it('los pinceles de vida tienen candado y los regala su logro', () => {
    const brush = (id: string) => SURFACE_BUTTONS.find((b) => b.id === id)!.requires;
    const gives = (id: string) => defs.find((d) => d.id === id)!.unlocks;
    expect(gives('caldo_primordial')).toContain(brush('microbes'));
    expect(gives('respira')).toContain(brush('animals'));
    expect(gives('tribu')).toContain(brush('tribe'));
  });

  it('no hay dos artículos con el mismo nombre', () => {
    const labels = shopEntries(SHOP_ITEMS).map((e) => e.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('se reparte en las pestañas Mapa y Superficie', () => {
    const entries = shopEntries(SHOP_ITEMS);
    expect(entries).toHaveLength(SHOP_ITEMS.length);
    expect(entries.filter((e) => e.tab === 'surface').map((e) => e.label)).toContain('Tribu');
    expect(entries.filter((e) => e.tab === 'map').map((e) => e.label)).toContain('Supernova');
  });
});

describe('textos', () => {
  const tracker = new AchievementTracker(defs, { count: () => 0, state: () => 0 });
  const shop = new Shop(SHOP_ITEMS, tracker);

  it('un poder con candado dice su precio y el logro que lo regala', () => {
    expect(lockedText(shop, tracker, 'power:supernova')).toBe(
      'Cómpralo en la tienda (10 de polvo) o consigue «Bum»',
    );
  });

  it('un logro oculto no se destripa', () => {
    const hidden = { ...defs[0]!, hidden: true };
    expect(freeWithText(hidden)).toBe('o gratis con un logro oculto');
    expect(freeWithText(defs.find((d) => d.id === 'bum'))).toBe('o gratis con el logro «Bum»');
  });

  it('el botón de la ficha dice qué pasa', () => {
    expect(buyLabel('buyable', 10, 12)).toBe('Comprar · 10 de polvo');
    expect(buyLabel('poor', 10, 4)).toBe('Te faltan 6 de polvo');
    expect(buyLabel('gift', 10, 0)).toBe('Te lo regaló un logro');
  });

  it('el logro que regala algo comprado lo dice y no lo anuncia como nuevo', () => {
    const o = owner(20);
    const s = new Shop(SHOP_ITEMS, o);
    s.buy('power:supernova');
    const bum = defs.find((d) => d.id === 'bum')!;
    const said: string[] = [];
    const already = refundNotices(s, [{ def: bum, year: 1, altered: false, dust: 2 }], (t) =>
      said.push(t),
    );
    expect(said).toEqual(['«Bum» te devuelve 10 de polvo']);
    expect([...already]).toEqual(['power:supernova']);
  });
});

describe('pantallas', () => {
  it('el botón de la tienda cabe entre las pestañas de logros y el de cerrar', () => {
    const r = shopButtonRect(384);
    expect(r.x).toBeGreaterThan(tabsRight(384));
    expect(r.x + r.w).toBeLessThanOrEqual(384 - 34);
  });

  it('con la categoría I las nueve pestañas siguen cabiendo y en lo ancho no se achican', () => {
    expect(Object.keys(CATEGORY_NAMES)).toContain('I');
    expect(tabStep(384)).toBeGreaterThanOrEqual(30);
    expect(shopButtonRect(384).x).toBeGreaterThan(tabsRight(384));
    expect(tabStep(640)).toBe(35);
  });

  it('las filas de la tienda caben en 384 × 256 sin pisarse', () => {
    const map = shopEntries(SHOP_ITEMS).filter((e) => e.tab === 'map').length;
    const rows = shopRows(map, 384);
    for (const r of rows) expect(r.y + r.h).toBeLessThanOrEqual(256);
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1]!;
      const b = rows[i]!;
      const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
      expect(apart).toBe(true);
    }
  });
});

describe('guardado', () => {
  const empty = new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();

  it('lo comprado se guarda con la partida', () => {
    const world = createWorld(rules, 1);
    const text = serialize(world, empty, 0, 1, [], [], { bought: { 'power:push': 3 } });
    expect(deserialize(text, rules)!.shop).toEqual({ bought: { 'power:push': 3 } });
  });

  it('una partida de antes de la tienda no tiene nada comprado', () => {
    const data = JSON.parse(serialize(createWorld(rules, 1), empty, 0));
    delete data.shop;
    expect(deserialize(JSON.stringify(data), rules)!.shop).toEqual({ bought: {} });
  });
});
