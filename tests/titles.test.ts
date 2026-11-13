// Títulos del dios (GDD 11): umbrales de rules.json, la barra, subir sin bajar y el guardado.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { climbTitle, titleBar, titleIndex, type TitleDef } from '../src/achievements/titles';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { TitleMode, titleLesson } from '../src/gameTitles';
import { measureText } from '../src/render/font';
import { CATEGORY_NAMES } from '../src/render/screens/achievementsScreen';
import { TITLE_BAR_W, titleBarFill } from '../src/render/ui/titleBar';
import { rules } from '../src/rules/config';

const titles = rules.titles as TitleDef[];
const at = (dust: number, elements = 20) => ({ dust, elements });

describe('umbrales (data/rules.json)', () => {
  it('van de menos a más y el primero se tiene desde el principio', () => {
    expect(titles[0]).toMatchObject({ name: 'Chispa', dust: 0 });
    const dust = titles.filter((t) => t.dust !== undefined).map((t) => t.dust!);
    expect(dust).toEqual([...dust].sort((a, b) => a - b));
    expect(new Set(titles.map((t) => t.id)).size).toBe(titles.length);
  });

  it('los de polvo se pueden conseguir con los logros que hay', () => {
    const points = (achievementsJson as AchievementDef[]).reduce((s, d) => s + d.points, 0);
    for (const t of titles) if (t.dust !== undefined) expect(t.dust, t.name).toBeLessThan(points);
  });

  it('el último es Forjador Supremo, con la tabla periódica completa', () => {
    expect(titles.at(-1)).toMatchObject({ name: 'Forjador Supremo', elements: 118 });
  });
});

describe('qué título se tiene', () => {
  it('sale del polvo ganado', () => {
    expect(titles[titleIndex(titles, at(0), null)]!.name).toBe('Chispa');
    expect(titles[titleIndex(titles, at(19), null)]!.name).toBe('Chispa');
    expect(titles[titleIndex(titles, at(20), null)]!.name).toBe('Forjador de estrellas');
    expect(titles[titleIndex(titles, at(140), null)]!.name).toBe('Dios de las estrellas');
    expect(titles[titleIndex(titles, at(140, 118), null)]!.name).toBe('Forjador Supremo');
  });

  it('nunca baja del mejor guardado (otro universo con menos elementos)', () => {
    expect(titles[titleIndex(titles, at(140, 30), 'supremo')]!.name).toBe('Forjador Supremo');
  });
});

describe('la barra', () => {
  it('dice cuánto polvo falta para el siguiente', () => {
    const bar = titleBar(titles, at(38), null);
    expect(bar.current.name).toBe('Forjador de estrellas');
    expect(bar.text).toBe('Te faltan 12 para Arquitecto de mundos');
    expect(bar.fraction).toBeCloseTo(18 / 30);
  });

  it('para el último cuenta elementos', () => {
    const bar = titleBar(titles, at(150, 88), null);
    expect(bar.text).toBe('Te faltan 30 elementos para Forjador Supremo');
    expect(bar.fraction).toBeCloseTo(88 / 118);
  });

  it('con el título más alto lo dice y la barra está llena', () => {
    const bar = titleBar(titles, at(150, 118), null);
    expect(bar.next).toBeNull();
    expect(bar.text).toBe('Ya tienes el título más alto');
    expect(titleBarFill(bar.fraction)).toBe(TITLE_BAR_W);
  });

  it('la rayita se ve en cuanto se ha andado algo', () => {
    expect(titleBarFill(0)).toBe(0);
    expect(titleBarFill(0.001)).toBe(1);
    expect(titleBarFill(0.5)).toBe(TITLE_BAR_W / 2);
  });
});

describe('subir', () => {
  it('avisa al pasar el umbral, una vez', () => {
    const first = climbTitle(titles, at(19), 'chispa');
    expect(first).toEqual({ best: 'chispa', up: null });
    const up = climbTitle(titles, at(21), first.best);
    expect(up.up?.name).toBe('Forjador de estrellas');
    expect(climbTitle(titles, at(22), up.best).up).toBeNull();
  });

  it('una partida de antes de los títulos no anuncia los que ya tenía', () => {
    expect(climbTitle(titles, at(100), null)).toEqual({ best: 'jardinero', up: null });
  });

  it('en el juego: la medalla y el título guardado con el progreso', () => {
    const defs = achievementsJson as AchievementDef[];
    const tracker = new AchievementTracker(defs, { count: () => 0, state: () => 0 });
    tracker.restore({ unlocked: [], seen: [], years: {}, title: 'chispa' });
    let elements = 118;
    const mode = new TitleMode(tracker, titles, () => elements);
    const medals: string[] = [];
    expect(mode.check((t) => medals.push(t))).toBe(true);
    expect(medals).toEqual(['Nuevo título: Forjador Supremo']);
    expect(tracker.toState().title).toBe('supremo');
    elements = 30;
    expect(mode.check((t) => medals.push(t))).toBe(false);
    expect(mode.bar().current.name).toBe('Forjador Supremo');
  });

  it('la medalla explica el título', () => {
    expect(titleLesson(titles.at(-1)!)).toContain('118');
    expect(titleLesson(titles[1]!)).toContain('no los baja');
  });
});

describe('cabe en pantalla (384 de ancho)', () => {
  const longest = (texts: string[]) => Math.max(...texts.map((t) => measureText(t)));
  // La segunda línea más larga de cada título, con 0 de polvo o de elementos.
  const lines = titles.map((_, i) => {
    const before = titles[i - 1];
    return titleBar(titles, at(before?.dust ?? 0, 0), before?.id ?? null).text;
  });
  const names = titles.map((t) => t.name);

  it('en Logros no pisa el nombre de la categoría', () => {
    const category = Math.max(...Object.values(CATEGORY_NAMES).map((n) => measureText(n, 2)));
    const first = names.map((n) => `${n} · polvo ganado: 888`);
    expect(8 + category + 4).toBeLessThan(384 - 8 - longest([...first, ...lines]));
  });

  it('en la Tienda no llega a las pestañas', () => {
    const tabsLeft = 384 - 34 - 2 * 74;
    expect(8 + longest([...names, ...lines])).toBeLessThan(tabsLeft);
  });
});
