// Aspecto de las personas (fase 11, hito 4): sprite por raza y etapa, el de detalle, y los colores
// de piel, pelo y ojos cambiados por los de cada una.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import racesJson from '../data/races.json';
import { rules } from '../src/rules/config';
import { mixHex, personSprite, personSwap, relate } from '../src/render/surface/personLook';
import { swapRgba } from '../src/render/spriteUrls';
import { PEOPLE } from '../src/sim/people/peopleData';

const { PNG } = createRequire(import.meta.url)('pngjs') as {
  PNG: { sync: { read(b: Buffer): { data: Buffer } } };
};

const stages = rules.life.stages.map((s) => s.id);
const civStages = stages.slice(stages.indexOf(rules.life.civFrom));

describe('aspecto de las personas', () => {
  it('las cinco razas tienen sprite pequeño y de detalle en cada etapa con pueblos, y existen', () => {
    const races = [
      ['human', 'humanos-detalle/'],
      ['grey', 'grises-detalle/'],
      ['mantis', 'insectoides-detalle/'],
      ['reptilian', 'reptilianos-detalle/'],
      ['tall_white', 'altos-blancos-detalle/'],
    ] as const;
    for (const [race, dir] of races) {
      for (const stage of civStages) {
        const small = personSprite(race, stage, false);
        const big = personSprite(race, stage, true);
        expect(small, `${race} ${stage}`).not.toBeNull();
        expect(big, `${race} ${stage}`).toContain(dir);
        expect(existsSync(small!), small!).toBe(true);
        expect(existsSync(big!), big!).toBe(true);
      }
    }
    expect(personSprite('nadie', 'metals', false)).toBeNull();
    // Toda raza de races.json tiene sprite: ninguna se queda en dos bloques.
    for (const r of racesJson.races)
      expect(personSprite(r.id, 'metals', false), r.id).not.toBeNull();
  });

  it('la plantilla de colores es la de races.json (piel, pelo y ojos)', () => {
    const human = racesJson.races.find((r) => r.id === 'human')!.look;
    const t = PEOPLE.swap.human!;
    expect(human.skin).toContain(t.skin.light);
    expect(human.hairColors).toContain(t.hair!.base);
    expect(human.eyeColors).toContain(t.eyes);
    const grey = racesJson.races.find((r) => r.id === 'grey')!.look;
    const g = PEOPLE.swap.grey!;
    expect(grey.skin).toContain(g.skin.light);
    expect(grey.eyeColors).toContain(g.eyes);
    expect(g.hair).toBeUndefined();
    const mantis = racesJson.races.find((r) => r.id === 'mantis')!.look;
    const m = PEOPLE.swap.mantis!;
    expect(mantis.skin).toContain(m.skin.light);
    expect(mantis.eyeColors).toContain(m.eyes);
    expect(m.hair).toBeUndefined();
  });

  it('los insectoides cambian toda su quitina (luz y hondos) y los ojos compuestos', () => {
    const m = PEOPLE.swap.mantis!;
    const same = personSwap('mantis', { skin: m.skin.light, hair: '', eyes: m.eyes })!;
    for (const [from, to] of same.pairs) expect(to.toLowerCase()).toBe(from.toLowerCase());
    const violet = personSwap('mantis', { skin: '#8a5ab0', hair: '', eyes: '#a02020' })!;
    expect(violet.pairs.map(([f]) => f)).toEqual([
      m.skin.light,
      m.skin.shadow,
      ...m.skin.more!,
      m.eyes,
    ]);
    // Una mantis violeta tiene la luz violeta: más azul que verde, como su piel.
    const light = violet.pairs.find(([f]) => f === m.skin.more![0])![1];
    expect(parseInt(light.slice(5, 7), 16)).toBeGreaterThan(parseInt(light.slice(3, 5), 16));
  });

  it('con los colores de la plantilla no cambia nada; con otros, guarda la sombra', () => {
    const t = PEOPLE.swap.human!;
    const same = personSwap('human', { skin: t.skin.light, hair: t.hair!.base, eyes: t.eyes })!;
    for (const [from, to] of same.pairs) {
      if (from !== t.stubble) expect(to.toLowerCase()).toBe(from.toLowerCase());
    }
    const dark = personSwap('human', { skin: '#7a4e32', hair: '#1a1410', eyes: '#3a8a4a' })!;
    const shadow = dark.pairs.find(([f]) => f === t.skin.shadow)![1];
    // Más oscura que su piel, como en el dibujo.
    expect(parseInt(shadow.slice(1, 3), 16)).toBeLessThan(0x7a);
    expect(relate('#808080', '#808080', '#404040')).toBe('#404040');
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(personSwap('nadie', { skin: '#e8e8f0', hair: '', eyes: '#4060c0' })).toBeNull();
  });

  it('los grises cambian toda su piel (luz y nariz también) y los ojos, sin pelo', () => {
    const g = PEOPLE.swap.grey!;
    const same = personSwap('grey', { skin: g.skin.light, hair: '', eyes: g.eyes })!;
    for (const [from, to] of same.pairs) expect(to.toLowerCase()).toBe(from.toLowerCase());
    const green = personSwap('grey', { skin: '#9aa89a', hair: '', eyes: '#10102a' })!;
    const froms = green.pairs.map(([f]) => f);
    expect(froms).toEqual([g.skin.light, g.skin.shadow, ...g.skin.more!, g.eyes]);
    // La luz de un gris verdoso también es verdosa: más verde que roja, como su piel.
    const light = green.pairs.find(([f]) => f === g.skin.more![0])![1];
    expect(parseInt(light.slice(3, 5), 16)).toBeGreaterThan(parseInt(light.slice(1, 3), 16));
  });

  it('los reptilianos cambian escamas y panza con su piel, y los ojos ámbar', () => {
    const rep = racesJson.races.find((r) => r.id === 'reptilian')!.look;
    const t = PEOPLE.swap.reptilian!;
    expect(rep.skin).toContain(t.skin.light);
    expect(rep.eyeColors).toContain(t.eyes);
    expect(t.hair).toBeUndefined();
    const same = personSwap('reptilian', { skin: t.skin.light, hair: '', eyes: t.eyes })!;
    for (const [from, to] of same.pairs) expect(to.toLowerCase()).toBe(from.toLowerCase());
    // Un reptiliano pardo (races.json) tiene la panza parda clara, no verde: más roja que verde.
    const brown = personSwap('reptilian', { skin: '#8a6a3a', hair: '', eyes: '#c03030' })!;
    const belly = brown.pairs.find(([f]) => f === t.skin.more![2])![1];
    expect(parseInt(belly.slice(1, 3), 16)).toBeGreaterThan(parseInt(belly.slice(3, 5), 16));
    expect(brown.pairs.find(([f]) => f === t.eyes)![1]).toBe('#c03030');
  });

  it('los altos blancos cambian piel, pelo platino y ojos, y su pelo guarda los mechones', () => {
    const tw = racesJson.races.find((r) => r.id === 'tall_white')!.look;
    const t = PEOPLE.swap.tall_white!;
    expect(tw.skin).toContain(t.skin.light);
    expect(tw.hairColors).toContain(t.hair!.base);
    expect(tw.eyeColors).toContain(t.eyes);
    const same = personSwap('tall_white', {
      skin: t.skin.light,
      hair: t.hair!.base,
      eyes: t.eyes,
    })!;
    for (const [from, to] of same.pairs) expect(to.toLowerCase()).toBe(from.toLowerCase());
    // Pelo crema (races.json): los mechones siguen más oscuros que el pelo y tiran a crema, no a lila.
    const cream = personSwap('tall_white', { skin: '#f4ece4', hair: '#e0e0d0', eyes: '#8a7ae0' })!;
    const strand = cream.pairs.find(([f]) => f === t.hair!.light)![1];
    expect(parseInt(strand.slice(1, 3), 16)).toBeLessThan(0xe0);
    expect(parseInt(strand.slice(1, 3), 16)).toBeGreaterThanOrEqual(
      parseInt(strand.slice(5, 7), 16),
    );
  });

  it('los altos blancos son más altos que los humanos de su etapa', () => {
    const h = (f: string) => PNG.sync.read(readFileSync(f)) as unknown as { height: number };
    for (const stage of ['electronic', 'atom']) {
      expect(h(personSprite('tall_white', stage, false)!).height).toBeGreaterThan(
        h(personSprite('human', stage, false)!).height,
      );
    }
  });

  it.each([
    ['grey', 'grises', 'grises_personas.py'],
    ['mantis', 'insectoides', 'insectoides_personas.py'],
    ['reptilian', 'reptilianos', 'reptilianos_personas.py'],
    ['tall_white', 'altos-blancos', 'altos_blancos_personas.py'],
  ] as const)('los tonos de la plantilla de %s no están en su ropa', (race, dir, script) => {
    // Si la ropa usara un tono de la piel, se teñiría con ella: cada tono de la plantilla tiene
    // que estar en el dibujo (si no, ese cambio no hace nada) y nunca en lo que no es piel ni ojos.
    const g = PEOPLE.swap[race]!;
    const tones = new Set(
      [g.skin.light, g.skin.shadow, ...g.skin.more!, g.eyes].map((c) => c.toLowerCase()),
    );
    const seen = new Set<string>();
    for (const d of [`art/personajes/${dir}/`, `art/personajes/${dir}-detalle/`]) {
      for (const f of readdirSync(d)) {
        const png = PNG.sync.read(readFileSync(d + f));
        for (let i = 0; i < png.data.length; i += 4) {
          if (png.data[i + 3] === 0) continue;
          const hex = `#${[0, 1, 2].map((k) => png.data[i + k]!.toString(16).padStart(2, '0')).join('')}`;
          if (tones.has(hex)) seen.add(hex);
        }
      }
    }
    expect([...seen].sort()).toEqual([...tones].sort());
    // En el script, los tonos de la plantilla solo salen donde se definen piel y ojos.
    const lines = readFileSync(`scripts/sprites/${script}`, 'utf8').toLowerCase().split('\n');
    for (const t of tones) {
      for (const line of lines.filter((l) => l.includes(t))) {
        expect(/^(sk_l|eye)|"l": /.test(line.trim()), line).toBe(true);
      }
    }
  });

  it('swapRgba cambia los colores exactos y deja la transparencia', () => {
    const px = new Uint8ClampedArray([0xd9, 0xa4, 0x7c, 255, 0xd9, 0xa4, 0x7c, 0, 1, 2, 3, 255]);
    swapRgba(px, [['#d9a47c', '#112233']]);
    expect([...px.slice(0, 4)]).toEqual([0x11, 0x22, 0x33, 255]);
    expect([...px.slice(4, 8)]).toEqual([0xd9, 0xa4, 0x7c, 0]);
    expect([...px.slice(8)]).toEqual([1, 2, 3, 255]);
  });
});

describe('zoom máximo de la superficie', () => {
  /** Alto de un PNG (cabecera IHDR). */
  const pngHeight = (path: string) => readFileSync(path).readUInt32BE(20);

  it('con el zoom máximo, el dibujo de detalle se ve entero: una persona de altura 1 se pinta a su tamaño o más', () => {
    const { maxCell } = rules.surface.lod;
    const { spritePxPerTile } = rules.surface.settlement;
    expect(maxCell).toBeGreaterThanOrEqual(rules.surface.people.detailFromCell);
    for (const race of Object.keys(PEOPLE.sprites)) {
      for (const stage of Object.keys(PEOPLE.sprites[race]!)) {
        const small = personSprite(race, stage, false)!;
        const big = personSprite(race, stage, true);
        if (!big || !existsSync(big)) continue;
        // Lo que mide en pantalla (people.ts: la pequeña escalada) frente a lo que mide el dibujo.
        const drawn = (maxCell / spritePxPerTile) * pngHeight(small);
        expect(drawn, `${race} ${stage}`).toBeGreaterThanOrEqual(pngHeight(big));
      }
    }
  });
});
