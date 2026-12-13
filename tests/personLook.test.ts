// Aspecto de las personas (fase 11, hito 4): sprite por raza y etapa, el de detalle, y los colores
// de piel, pelo y ojos cambiados por los de cada una.
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import racesJson from '../data/races.json';
import { rules } from '../src/rules/config';
import { mixHex, personSprite, personSwap, relate } from '../src/render/surface/personLook';
import { swapRgba } from '../src/render/spriteUrls';
import { PEOPLE } from '../src/sim/people/peopleData';

const stages = rules.life.stages.map((s) => s.id);
const civStages = stages.slice(stages.indexOf(rules.life.civFrom));

describe('aspecto de las personas', () => {
  it('los humanos tienen sprite pequeño y de detalle en cada etapa con pueblos, y existen', () => {
    for (const stage of civStages) {
      const small = personSprite('human', stage, false);
      const big = personSprite('human', stage, true);
      expect(small, stage).not.toBeNull();
      expect(big, stage).toContain('humanos-detalle/');
      expect(existsSync(small!), small!).toBe(true);
      expect(existsSync(big!), big!).toBe(true);
    }
    expect(personSprite('grey', 'metals', false)).toBeNull();
  });

  it('la plantilla de colores es la de races.json (piel, pelo y ojos)', () => {
    const human = racesJson.races.find((r) => r.id === 'human')!.look;
    const t = PEOPLE.swap.human!;
    expect(human.skin).toContain(t.skin.light);
    expect(human.hairColors).toContain(t.hair.base);
    expect(human.eyeColors).toContain(t.eyes);
  });

  it('con los colores de la plantilla no cambia nada; con otros, guarda la sombra', () => {
    const t = PEOPLE.swap.human!;
    const same = personSwap('human', { skin: t.skin.light, hair: t.hair.base, eyes: t.eyes })!;
    for (const [from, to] of same.pairs) {
      if (from !== t.stubble) expect(to.toLowerCase()).toBe(from.toLowerCase());
    }
    const dark = personSwap('human', { skin: '#7a4e32', hair: '#1a1410', eyes: '#3a8a4a' })!;
    const shadow = dark.pairs.find(([f]) => f === t.skin.shadow)![1];
    // Más oscura que su piel, como en el dibujo.
    expect(parseInt(shadow.slice(1, 3), 16)).toBeLessThan(0x7a);
    expect(relate('#808080', '#808080', '#404040')).toBe('#404040');
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(personSwap('grey', { skin: '#a0a4a8', hair: '', eyes: '#0a0a12' })).toBeNull();
  });

  it('swapRgba cambia los colores exactos y deja la transparencia', () => {
    const px = new Uint8ClampedArray([0xd9, 0xa4, 0x7c, 255, 0xd9, 0xa4, 0x7c, 0, 1, 2, 3, 255]);
    swapRgba(px, [['#d9a47c', '#112233']]);
    expect([...px.slice(0, 4)]).toEqual([0x11, 0x22, 0x33, 255]);
    expect([...px.slice(4, 8)]).toEqual([0xd9, 0xa4, 0x7c, 0]);
    expect([...px.slice(8)]).toEqual([1, 2, 3, 255]);
  });
});
