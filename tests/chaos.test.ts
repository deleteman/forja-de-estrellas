// Modo caos: un evento al azar cada chaos.everyMy millones de años, solo con el interruptor.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { copyLaws, withLaws, type Laws } from '../src/rules/laws';
import { CHAOS_EVENTS, entryFromEdge, pickChaosEvent, updateChaos } from '../src/sim/chaos';
import { createWorld } from '../src/sim/world';
import type { Planet } from '../src/sim/planets';

function game(patch: Partial<Laws> = {}, seed = 3) {
  const world = createWorld(withLaws(rules, { ...copyLaws(rules.laws), ...patch }), seed);
  return { world, r: withLaws(rules, world.laws, world.gas) };
}

const EVERY = rules.chaos.everyMy * 1e6;

describe('modo caos', () => {
  it('apagado no pasa nada ni cuenta años', () => {
    const { world, r } = game();
    updateChaos(world, r, EVERY * 3);
    expect(world.bodies).toHaveLength(0);
    expect(world.chaosYears).toBe(0);
  });

  it('encendido suelta un evento al cumplirse el plazo, no antes', () => {
    const { world, r } = game({ chaos: true });
    updateChaos(world, r, EVERY - 1);
    expect(world.journal.some((e) => e.type === 'chaos_event')).toBe(false);
    updateChaos(world, r, 1);
    const e = world.journal.find((x) => x.type === 'chaos_event');
    expect(e).toBeDefined();
    expect(world.chaosYears).toBe(0);
  });

  it('sin planetas no cae el cometa gigante: entra una estrella o un agujero negro', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { world, r } = game({ chaos: true }, seed);
      updateChaos(world, r, EVERY);
      const e = world.journal.find((x) => x.type === 'chaos_event')!;
      expect(['rogue_star', 'wandering_black_hole']).toContain(e.kind);
      expect(world.bodies).toHaveLength(1);
    }
  });

  it('el agujero negro vagabundo entra con su masa y fase', () => {
    const { world, r } = game({ chaos: true });
    CHAOS_EVENTS.wandering_black_hole!.run(world, r, rules.chaos.events.wandering_black_hole!);
    const bh = world.bodies[0]!;
    const [lo, hi] = rules.chaos.events.wandering_black_hole!.mass!;
    expect(bh.phase).toBe('black_hole');
    expect(bh.mass).toBeGreaterThanOrEqual(lo!);
    expect(bh.mass).toBeLessThanOrEqual(hi!);
  });

  it('el cometa gigante lanza varios cometas al mismo planeta', () => {
    const { world, r } = game({ chaos: true });
    world.planets.push({ id: 1, hostId: 99 } as Planet);
    expect(CHAOS_EVENTS.giant_comet!.run(world, r, rules.chaos.events.giant_comet!)).toBe(true);
    expect(world.bolides).toHaveLength(rules.chaos.events.giant_comet!.comets!);
    expect(world.bolides.every((b) => b.planetId === 1 && b.kind === 'comet')).toBe(true);
  });

  it('es determinista con la misma semilla', () => {
    const a = game({ chaos: true }, 11);
    const b = game({ chaos: true }, 11);
    updateChaos(a.world, a.r, EVERY);
    updateChaos(b.world, b.r, EVERY);
    expect(a.world.bodies).toEqual(b.world.bodies);
  });

  it('lo que entra por el borde va hacia dentro del mapa', () => {
    const { world } = game();
    for (let i = 0; i < 50; i++) {
      const e = entryFromEdge(world, 0.1);
      expect(Math.hypot(e.vx, e.vy)).toBeCloseTo(0.1, 6);
      const ahead = { x: e.x + e.vx * 100, y: e.y + e.vy * 100 };
      expect(ahead.x).toBeGreaterThan(0);
      expect(ahead.x).toBeLessThan(world.gas.cols);
      expect(ahead.y).toBeGreaterThan(0);
      expect(ahead.y).toBeLessThan(world.gas.rows);
    }
  });

  it('elige por peso y respeta los que se saltan', () => {
    expect(pickChaosEvent(rules, 0)).toBe(Object.keys(rules.chaos.events)[0]);
    const ids = Object.keys(rules.chaos.events);
    expect(pickChaosEvent(rules, 0.5, ids)).toBeNull();
    expect(pickChaosEvent(rules, 0.99, ['giant_comet'])).not.toBe('giant_comet');
  });

  it('cada evento de rules.json tiene su estrategia', () => {
    for (const id of Object.keys(rules.chaos.events)) expect(CHAOS_EVENTS[id]).toBeDefined();
  });
});

describe('avisos del modo caos', () => {
  it('cada evento de caos tiene su aviso', async () => {
    const { chaosNotice } = await import('../src/render/ui/chaosNotices');
    for (const kind of Object.keys(CHAOS_EVENTS)) {
      expect(chaosNotice({ type: 'chaos_event', year: 0, kind })).toMatch(/Caos/);
    }
    expect(chaosNotice({ type: 'star_born', year: 0 })).toBeNull();
  });
});
