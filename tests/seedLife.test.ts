// Sembrar vida en un planeta que no puede tenerla: los microbios mueren y tanto el aviso como la
// historia dicen qué faltó (no «una maldición»). Con lo que faltaba regalado, sí viven.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { POWERS } from '../src/input/powers/registry';
import { historyText, unfitText } from '../src/render/ui/planetHistory';
import { seedCheck, seedLife } from '../src/sim/lifePowers';
import { formPlanets, giftAsteroid, reclassify } from '../src/sim/planets';
import { addStar, createWorld, drainEvents } from '../src/sim/world';

/** Un planeta oceánico templado junto a una enana roja, sin fósforo ni azufre. */
function redDwarfOcean() {
  const world = createWorld(rules, 2);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 0.3, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.heat = 0;
  p.bars = { iron: 0.15, rock: 0.45, water: 0.2, gases: 0.15, carbon: 0.05 };
  // Busca la órbita templada de esta estrella.
  for (let d = 0.02; d < 1; d += 0.005) {
    p.distance = d;
    reclassify(world, rules, p, star);
    if (p.type === 'ocean') break;
  }
  p.elements = [1, 2, 6, 7, 8];
  for (const z of [15, 16]) world.discovered[z] = { year: 0, factory: 'x', names: [] };
  drainEvents(world);
  return { world, star, p };
}

describe('Sembrar vida donde no puede vivir', () => {
  it('dice qué faltó, en el aviso y en la historia', () => {
    const { world, p } = redDwarfOcean();
    expect(p.type).toBe('ocean');
    expect(seedCheck(world, rules, p)).toEqual({
      type: true,
      temperate: true,
      water: true,
      missing: [15, 16],
      clean: true,
    });
    const notes: string[] = [];
    const env = { world, rules, notify: (t: string) => notes.push(t) } as never;
    POWERS.find((x) => x.id === 'seed_life')!.tapPlanet!(env, p);
    expect(notes).toEqual(['No sobreviven: falta fósforo, azufre']);
    expect(p.life).toBeNull();
    const extinct = p.history.find((h) => h.kind === 'extinct')!;
    expect(historyText(extinct)).toBe('se extingue la vida: falta fósforo, azufre');
    expect(historyText(extinct)).not.toMatch(/maldici/);
  });

  it('con el fósforo y el azufre regalados en asteroides, la vida sembrada vive', () => {
    const { world, p } = redDwarfOcean();
    giftAsteroid(world, rules, p, 15);
    giftAsteroid(world, rules, p, 16);
    expect(seedLife(world, rules, p)).toBe('ok');
    expect(p.life).not.toBeNull();
  });

  it('cada motivo en palabras', () => {
    const ok = { type: true, temperate: true, water: true, missing: [], clean: true };
    expect(unfitText({ ...ok, type: false })).toBe('este tipo de planeta no admite vida');
    expect(unfitText({ ...ok, temperate: false })).toBe('está fuera de la zona templada');
    expect(unfitText({ ...ok, water: false, missing: [7] })).toBe(
      'le falta agua · falta nitrógeno',
    );
  });
});
