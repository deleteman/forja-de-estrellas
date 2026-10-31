import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import type { AchievementDef } from '../src/achievements/tracker';
import { achievementDetail, rewardLabel } from '../src/render/screens/achievementsScreen';

const defs = achievementsJson as AchievementDef[];
const def = (id: string) => defs.find((d) => d.id === id)!;
const titles = (d: ReturnType<typeof achievementDetail>) => d.sections.map((s) => s.title);

describe('ficha de un logro', () => {
  it('todos los logros explican cómo se consiguen', () => {
    for (const d of defs) expect(d.how, d.id).toBeTruthy();
  });

  it('sin conseguir: cómo se consigue y la pista, pero no lo que enseña', () => {
    const d = achievementDetail(def('bum'), undefined);
    expect(d.status).toBe('Todavía no conseguido');
    expect(titles(d)).toEqual(['Cómo se consigue', 'Pista', 'Recompensa']);
  });

  it('conseguido: lo que enseña y la fecha', () => {
    const d = achievementDetail(def('bum'), {
      def: def('bum'),
      year: 2_300_000_000,
      altered: false,
    });
    expect(d.status).toBe('Conseguido en el año 2.300 millones');
    expect(titles(d)).toEqual(['Cómo se consigue', 'Lo que enseña', 'Recompensa']);
    expect(d.sections.find((s) => s.title === 'Recompensa')?.text).toBe('poder Supernova');
  });

  it('un logro oculto no revela nada hasta conseguirlo', () => {
    const d = achievementDetail(def('ondas'), undefined);
    expect(d.name).toBe('???');
    expect(d.sections).toHaveLength(1);
    expect(d.sections[0]!.text).not.toContain('agujero');
  });

  it('nombres de recompensas', () => {
    expect(rewardLabel('power:push')).toBe('poder Empujar');
    expect(rewardLabel('scenario:cementerio')).toBe('escenario Cementerio');
  });
});
