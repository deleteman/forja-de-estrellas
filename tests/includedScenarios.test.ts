// Escenarios incluidos (GDD 12): Guardería, Barrio del Sol, Cementerio y Fin de los tiempos. Se
// abren sin fallos, cada uno es lo que dice, los dos de la tienda tienen candado y Universo nuevo
// deja elegirlos.
import { describe, expect, it } from 'vitest';
import shopJson from '../data/shop.json';
import achievementsJson from '../data/achievements.json';
import { rules as base } from '../src/rules/config';
import { withLaws } from '../src/rules/laws';
import {
  includedScenarios,
  scenarioChoices,
  scenarioForReward,
  type IncludedScenario,
} from '../src/share/included';
import { scenarioProblem, worldFromScenario } from '../src/share/scenario';
import { cellKey, flatLayer, metallicity } from '../src/sim/gas';
import { countOf } from '../src/sim/counts';
import { isAliveStar } from '../src/sim/bodies';
import { createProtostar, gatherGas, releaseProtostar } from '../src/sim/protostar';
import { drainEvents, step, type World } from '../src/sim/world';
import type { SimEvent } from '../src/sim/events';
import { SHOP_TABS, shopEntries, shopTabRects } from '../src/render/screens/shopScreen';
import { EMPTY_CHOICE, choiceLines, newPageLayout } from '../src/render/screens/mainMenu';
import { LABEL_PAD, fitLabel } from '../src/render/ui/widgets';
import { measureText } from '../src/render/font';

const byId = (id: string) => includedScenarios().find((s) => s.id === id)!;
const open = (s: IncludedScenario, seed = 5) => worldFromScenario(s, base, seed);
const rulesOf = (w: World) => withLaws(base, w.laws, w.gas);

/** Juega `my` millones de años sin tocar nada; devuelve los eventos. */
function play(w: World, my: number): SimEvent[] {
  const r = rulesOf(w);
  const events: SimEvent[] = [];
  for (let y = 0; y < my * 1e6; y += 1e5) {
    step(w, r, 1e5);
    events.push(...drainEvents(w));
  }
  return events;
}

/** Comprime una estrella de `mass` soles con el gas de alrededor de (x, y). */
function compress(w: World, x: number, y: number, mass: number) {
  const r = rulesOf(w);
  const p = createProtostar(x, y);
  for (const [dx, dy] of [
    [0, 0],
    [3, 0],
    [-3, 0],
    [0, 3],
    [0, -3],
  ]) {
    for (let k = 0; k < 200 && p.mass < mass; k++) {
      gatherGas(w, r, p, x + dx!, y + dy!, Math.min(0.05, (mass - p.mass) / mass));
    }
  }
  p.x = x;
  p.y = y;
  return releaseProtostar(w, r, p);
}

describe('los cuatro escenarios incluidos', () => {
  it('están los cuatro, se pueden abrir y abrirlos no deja eventos', () => {
    const ids = includedScenarios().map((s) => s.id);
    expect(ids).toEqual(['guarderia', 'barrio_del_sol', 'cementerio', 'fin_de_los_tiempos']);
    for (const s of includedScenarios()) {
      expect(scenarioProblem(s, base), s.id).toBeNull();
      const w = open(s);
      expect(w.pending, s.id).toEqual([]);
      expect(w.journal, s.id).toEqual([]);
    }
  });

  it('ninguno cambia las leyes (no bajan el polvo ni ponen asterisco)', () => {
    for (const s of includedScenarios()) {
      const laws = Object.keys(s.laws).filter((k) => k !== 'mapSize');
      expect(laws, s.id).toEqual([]);
    }
  });

  it('Guardería: solo gas primordial, una nebulosa densa y nada más', () => {
    const w = open(byId('guarderia'));
    expect(w.bodies).toEqual([]);
    expect(countOf(w, 'elements')).toBe(2);
    const max = Math.max(...flatLayer(w.gas, -1));
    expect(max).toBeGreaterThan(base.gas.maxDensity / 2);
    expect(compress(w, 48, 32, 1)?.mass ?? 0).toBeGreaterThan(0.9);
  });

  it('Barrio del Sol: gas como el nuestro, y la primera estrella tiene planetas', () => {
    const w = open(byId('barrio_del_sol'));
    const center = cellKey(30, 30);
    expect(metallicity(w.gas, center)).toBeGreaterThan(0.01);
    const star = compress(w, 30, 30, 1)!;
    expect(star).toBeTruthy();
    play(w, 30);
    expect(w.planets.filter((p) => p.hostId === star.id).length).toBeGreaterThan(0);
  });

  it('Cementerio: solo restos, y dos estrellas de neutrones acaban chocando solas', () => {
    const w = open(byId('cementerio'));
    expect(w.bodies.length).toBeGreaterThanOrEqual(8);
    expect(w.bodies.some(isAliveStar)).toBe(false);
    const phases = new Set(w.bodies.map((b) => b.phase));
    expect(phases).toEqual(new Set(['white_dwarf', 'neutron_star', 'black_hole']));
    const events = play(w, 320);
    expect(events.some((e) => e.type === 'kilonova' && e.pair === 'ns_ns')).toBe(true);
    // Quedan restos sueltos para que el jugador los junte.
    expect(w.bodies.length).toBeGreaterThan(2);
  }, 30_000);

  it('Fin de los tiempos: estrellas viejas y cuatro civilizaciones, sin regalar Jardín', () => {
    const w = open(byId('fin_de_los_tiempos'));
    expect(w.civs).toHaveLength(4);
    expect(new Set(w.civs.map((c) => c.stage)).size).toBe(4);
    // Jardín pide cinco planetas con vida a la vez: abrir el escenario no lo da.
    const jardin = achievementsJson.find((a) => a.id === 'jardin')!;
    expect(countOf(w, 'planets_with_life')).toBeLessThan(jardin.when.gte!);
    for (const b of w.bodies.filter(isAliveStar)) expect(b.age).toBeGreaterThan(7e9);
  });
});

describe('Cementerio y Fin de los tiempos en la tienda', () => {
  it('se venden con los precios del GDD y abren su escenario', () => {
    const shop = new Map(shopJson.map((i) => [i.reward, i.price]));
    expect(shop.get('scenario:cementerio')).toBe(8);
    expect(shop.get('scenario:fin_de_los_tiempos')).toBe(12);
    expect(scenarioForReward('scenario:cementerio')?.id).toBe('cementerio');
    expect(scenarioForReward('scenario:fin_de_los_tiempos')?.id).toBe('fin_de_los_tiempos');
  });

  it('Choque de titanes regala el Cementerio; Fin de los tiempos solo se compra', () => {
    const gives = (r: string) =>
      achievementsJson.filter((a) => (a.unlocks as string[]).includes(r));
    expect(gives('scenario:cementerio').map((a) => a.id)).toEqual(['choque_de_titanes']);
    expect(gives('scenario:fin_de_los_tiempos')).toEqual([]);
  });

  it('salen en la pestaña Extras, que cabe junto al título', () => {
    const extras = shopEntries(shopJson).filter((e) => e.tab === 'extras');
    expect(extras.map((e) => e.label)).toEqual(['Cementerio', 'Fin de los tiempos', 'Universo infinito']);
    expect(SHOP_TABS.map((t) => t.id)).toContain('extras');
    const first = shopTabRects(384 - 34)[0]!;
    expect(first.x).toBeGreaterThan(8 + measureText('Tienda del dios', 2));
  });
});

describe('Universo nuevo con escenarios', () => {
  it('solo los de la tienda tienen candado, con el texto de cómo conseguirlos', () => {
    const choices = scenarioChoices((r) => `falta ${r}`);
    const locked = choices.filter((c) => c.locked).map((c) => c.id);
    expect(locked).toEqual(['cementerio', 'fin_de_los_tiempos']);
    expect(scenarioChoices(() => null).every((c) => !c.locked)).toBe(true);
    const cem = choices.find((c) => c.id === 'cementerio')!;
    expect(choiceLines(cem, 300)).toContain('falta scenario:cementerio');
    expect(choiceLines(null, 300).join(' ')).toContain('leyes');
  });

  it.each([
    [384, 256],
    [640, 256],
  ])('la página cabe en %i × %i y cada nombre cabe en su botón', (w, h) => {
    const names = ['Vacío', ...includedScenarios().map((s) => s.name)];
    const l = newPageLayout(names.length, w, h);
    expect(l.choices.at(-1)!.x + l.choices.at(-1)!.w).toBeLessThanOrEqual(w);
    expect(l.back.y + l.back.h).toBeLessThanOrEqual(h);
    expect(l.sizes.y).toBeGreaterThan(l.choices[0]!.y + l.choices[0]!.h);
    names.forEach((n, i) => {
      const shown = fitLabel([n, n.split(' ')[0]!], l.choices[i]!.w - 2 * LABEL_PAD);
      expect([n, n.split(' ')[0]]).toContain(shown);
    });
    // La descripción más larga cabe entre la fila de escenarios y los botones de abajo.
    const longest = Math.max(
      ...scenarioChoices((r) => `Cómpralo en la tienda o consigue ${r}`).map(
        (c) => choiceLines(c, w - 32).length,
      ),
    );
    expect(l.text + longest * 9).toBeLessThanOrEqual(l.start.y);
    expect(EMPTY_CHOICE).toBe('empty');
  });
});
