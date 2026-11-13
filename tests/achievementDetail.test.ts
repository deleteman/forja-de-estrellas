import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import type { AchievementDef } from '../src/achievements/tracker';
import {
  achievementDetail,
  achievementGrid,
  achievementPages,
  rewardLabel,
} from '../src/render/screens/achievementsScreen';
import * as screen from '../src/render/screen';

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
    expect(titles(d)).toEqual(['Cómo se consigue', 'Pista', 'Recompensa', 'Polvo de estrellas']);
    expect(d.sections.at(-1)!.text).toMatch(/^2 /);
  });

  it('conseguido: lo que enseña y la fecha', () => {
    const d = achievementDetail(def('bum'), {
      def: def('bum'),
      year: 2_300_000_000,
      altered: false,
      dust: 2,
    });
    expect(d.status).toBe('Conseguido en el año 2.300 millones · +2 de polvo');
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

describe('lista de logros paginada', () => {
  it('todas las casillas de una página caben en la pantalla y las páginas cubren la lista', () => {
    for (const w of [384, 554, 640]) {
      screen.setViewSize(w, 256);
      const g = achievementGrid();
      expect(6 + g.cols * g.colW).toBeLessThanOrEqual(screen.VIEW_W - 32 - 2);
      expect(58 + g.rows * 26).toBeLessThanOrEqual(screen.VIEW_H);
      expect(achievementPages(22) * g.perPage).toBeGreaterThanOrEqual(22);
      expect(achievementPages(0)).toBe(1);
    }
    screen.setViewSize(384, 256);
    expect(achievementGrid().cols).toBe(2);
    screen.setViewSize(640, 256);
    expect(achievementGrid().cols).toBe(3);
    screen.setViewSize(384, 256);
  });
});
