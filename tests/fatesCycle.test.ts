// Regresión: cargar primero un destino (como hace el poder Supernova) no deja la tabla de
// destinos a medias. Antes star.ts importaba la tabla y los destinos importaban star.ts: si se
// cargaba antes massive.ts, las gigantes azules no morían nunca.
import { forceSupernova } from '../src/sim/fates/massive';
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { FATES } from '../src/sim/fates/registry';
import { addStar, createWorld, step } from '../src/sim/world';

describe('tabla de destinos', () => {
  it('está completa aunque se cargue primero un destino', () => {
    expect(typeof forceSupernova).toBe('function');
    for (const [type, fate] of Object.entries(FATES)) expect(fate, type).toBeDefined();
  });

  it('una gigante azul llega a su supernova', () => {
    const world = createWorld(rules, 1);
    const star = addStar(world, { mass: 20, x: 10, y: 10 }, rules);
    for (let i = 0; i < 80; i++) step(world, rules, 1e5);
    expect(star.phase).not.toBe('main_sequence');
  });
});
