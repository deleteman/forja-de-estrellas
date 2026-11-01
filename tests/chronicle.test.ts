// Fase 4, sesión 3: nombres y banderas, el diario del dios, sus textos, el mini mapa del planeta
// y lo que se guarda.
import { describe, expect, it } from 'vitest';
import journalJson from '../data/journal.json';
import namesJson from '../data/names.json';
import { CHRONICLE_LIMIT, Chronicle, JOURNAL, templateFor } from '../src/journal/chronicle';
import { fillTemplate, journalText } from '../src/journal/text';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import {
  FLAG_PATTERNS,
  NAMES,
  hashSeed,
  makeFlag,
  makeName,
  seededRandom,
} from '../src/rules/names';
import { Camera } from '../src/render/camera';
import { FLAG_SHAPES } from '../src/render/flags';
import { cityCount, drawPlanetMap, planetHeights, seaFraction } from '../src/render/planetMap';
import { VIEW_H } from '../src/render/screen';
import { diaryPages, diaryRowsPerPage, shortYear } from '../src/render/screens/diaryScreen';
import { SIDE_BUTTONS } from '../src/render/ui/hud';
import { mapLife } from '../src/render/ui/planetSheet';
import { MIN_BUTTON } from '../src/render/ui/widgets';
import { deserialize, serialize } from '../src/save/serialize';
import type { Body } from '../src/sim/bodies';
import { createCiv, nameCiv } from '../src/sim/civ';
import type { SimEvent } from '../src/sim/events';
import { lifeStatus, startLife } from '../src/sim/life';
import { formPlanets, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const ev = (type: string, data: Record<string, unknown> = {}, year = 0): SimEvent => ({
  type,
  year,
  ...data,
});

function sun(world: World): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  return addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
}

function inhabited(world: World, name = ''): { p: Planet; s: Body } {
  const s = sun(world);
  const p = formPlanets(world, rules, s, 1)[0]!;
  p.name = name;
  startLife(world, p, s);
  drainEvents(world);
  return { p, s };
}

describe('nombres y banderas', () => {
  it('las sílabas y la paleta de data/names.json tienen la forma esperada', () => {
    for (const parts of [namesJson.civ, namesJson.planet]) {
      expect(parts.start.length).toBeGreaterThan(0);
      expect(parts.end.length).toBeGreaterThan(0);
    }
    expect(namesJson.palette.length).toBeGreaterThanOrEqual(2);
    for (const c of namesJson.palette) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('un nombre es inicio + (medio) + final, con mayúscula, y la misma semilla da el mismo', () => {
    const name = makeName(NAMES.civ, seededRandom(42));
    expect(name).toBe(makeName(NAMES.civ, seededRandom(42)));
    expect(name.charAt(0)).toBe(name.charAt(0).toUpperCase());
    expect(NAMES.civ.start.some((s) => name.toLowerCase().startsWith(s.toLowerCase()))).toBe(true);
    expect(NAMES.civ.end.some((s) => name.toLowerCase().endsWith(s.toLowerCase()))).toBe(true);
  });

  it('semillas distintas suelen dar nombres distintos', () => {
    const names = new Set(
      Array.from({ length: 30 }, (_, i) => makeName(NAMES.civ, seededRandom(hashSeed(i)))),
    );
    expect(names.size).toBeGreaterThan(15);
  });

  it('la bandera tiene un dibujo válido y dos colores distintos de la paleta', () => {
    expect(FLAG_SHAPES).toHaveLength(FLAG_PATTERNS);
    for (const s of FLAG_SHAPES) {
      expect(s).toHaveLength(8);
      for (const row of s) expect(row).toMatch(/^[#.]{8}$/);
    }
    for (let i = 0; i < 50; i++) {
      const f = makeFlag(seededRandom(i), 8, i);
      expect(f.pattern).toBeGreaterThanOrEqual(0);
      expect(f.pattern).toBeLessThan(FLAG_PATTERNS);
      expect(f.colors[0]).toBe(i % 8);
      expect(f.colors[1]).not.toBe(f.colors[0]);
      expect(f.colors[1]).toBeLessThan(8);
    }
  });

  it('una civilización nace con nombre, bandera y nombre para su planeta, sin tocar el azar del mundo', () => {
    const world = createWorld(rules, 5);
    const { p, s } = inhabited(world);
    const seed = world.rng.seed;
    const civ = createCiv(world, rules, p, s)!;
    expect(world.rng.seed).toBe(seed);
    expect(civ.name).not.toMatch(/Civilización/);
    expect(civ.name.length).toBeGreaterThan(2);
    expect(civ.flag.colors[0]).not.toBe(civ.flag.colors[1]);
    expect(p.name.length).toBeGreaterThan(1);
  });

  it('si el planeta ya tenía nombre, lo conserva', () => {
    const world = createWorld(rules, 5);
    const { p, s } = inhabited(world, 'Mi mundo');
    createCiv(world, rules, p, s);
    expect(p.name).toBe('Mi mundo');
  });

  it('el jugador puede renombrarla (`civ_named`)', () => {
    const world = createWorld(rules, 5);
    const { p, s } = inhabited(world);
    const civ = createCiv(world, rules, p, s)!;
    drainEvents(world);
    expect(nameCiv(world, civ, '  Los Pixelianos  ')).toBe(true);
    expect(civ.name).toBe('Los Pixelianos');
    expect(drainEvents(world)[0]).toMatchObject({ type: 'civ_named', name: 'Los Pixelianos' });
    expect(nameCiv(world, civ, '   ')).toBe(false);
  });
});

describe('el diario del dios', () => {
  it('cada plantilla tiene una categoría que existe', () => {
    const ids = new Set(journalJson.categories.map((c) => c.id));
    for (const t of journalJson.entries) expect(ids.has(t.category), t.event).toBe(true);
  });

  it('solo apunta los eventos con plantilla', () => {
    const c = new Chronicle();
    expect(c.add(ev('star_born', { name: 'Sol' }))).toBe(true);
    expect(c.add(ev('gas_painted'))).toBe(false);
    expect(c.add(ev('civ_claimed', { kind: 'planet' }))).toBe(false);
    expect(c.add(ev('civ_claimed', { kind: 'system' }))).toBe(true);
    expect(c.size).toBe(2);
  });

  it('de lo más nuevo a lo más viejo, y filtra por categoría', () => {
    const c = new Chronicle();
    c.add(ev('star_born', {}, 1));
    c.add(ev('war', { names: ['A', 'B'] }, 2));
    c.add(ev('element_discovered', { name: 'Hierro', symbol: 'Fe' }, 3));
    expect(c.entries().map((e) => e.year)).toEqual([3, 2, 1]);
    expect(c.entries('wars').map((e) => e.type)).toEqual(['war']);
    expect(c.entries('elements').map((e) => e.type)).toEqual(['element_discovered']);
  });

  it(`guarda como mucho ${CHRONICLE_LIMIT} entradas (se van las más viejas)`, () => {
    const c = new Chronicle();
    for (let i = 0; i < CHRONICLE_LIMIT + 20; i++) c.add(ev('star_born', {}, i));
    expect(c.size).toBe(CHRONICLE_LIMIT);
    expect(c.entries().at(-1)!.year).toBe(20);
  });

  it('restaurar se queda solo con lo que tiene plantilla', () => {
    const c = new Chronicle();
    c.restore([ev('star_born'), ev('gas_painted'), ev('supernova', { name: 'X' })]);
    expect(c.toState().map((e) => e.type)).toEqual(['star_born', 'supernova']);
  });

  it('los textos se rellenan en palabras', () => {
    expect(journalText(ev('star_born', { name: 'Vega', starType: 'sunlike' }), rules)).toBe(
      'Nace Vega, tipo Sol',
    );
    expect(journalText(ev('civ_stage', { name: 'Kanos', stage: 'atom' }), rules)).toBe(
      'Kanos llega a Átomo',
    );
    expect(journalText(ev('war', { names: ['Kanos', 'Ria'] }), rules)).toBe(
      'Guerra entre Kanos y Ria',
    );
    expect(journalText(ev('gas_painted'), rules)).toBe('');
    expect(fillTemplate('Hola {nada}', ev('x'), rules)).toBe('Hola ?');
  });

  it('todas las categorías tienen alguna plantilla', () => {
    for (const cat of JOURNAL.categories) {
      expect(
        JOURNAL.entries.some((t) => t.category === cat.id),
        cat.id,
      ).toBe(true);
    }
    expect(templateFor(ev('life_started'))?.category).toBe('life');
  });

  it('páginas y años de la pantalla', () => {
    expect(diaryRowsPerPage()).toBeGreaterThan(5);
    expect(diaryPages(0)).toBe(1);
    expect(diaryPages(diaryRowsPerPage() + 1)).toBe(2);
    expect(shortYear(12000)).toBe('12.000');
    expect(shortYear(4.1e9)).toBe('4.100 millones');
  });

  it('tocar una entrada centra la cámara en su sitio', () => {
    const cam = new Camera(96, 64);
    cam.zoomAt(0, 0, 4);
    cam.centerOn(50, 30);
    const [cx, cy] = cam.toWorld(384 / 2, 256 / 2);
    expect(cx).toBeCloseTo(50, 6);
    expect(cy).toBeCloseTo(30, 6);
  });

  it('el botón del diario cabe en el lateral sin tocar la barra de poderes', () => {
    expect(SIDE_BUTTONS).toBe(4);
    expect(46 + SIDE_BUTTONS * (MIN_BUTTON + 2) + 18).toBeLessThan(VIEW_H - MIN_BUTTON - 2);
  });
});

describe('mini mapa del planeta', () => {
  /** Un contexto falso que apunta qué colores se pintan. */
  function fakeCtx() {
    const colors: string[] = [];
    const ctx = {
      fillStyle: '',
      fillRect() {
        colors.push(String(ctx.fillStyle));
      },
    };
    return { ctx: ctx as unknown as CanvasRenderingContext2D, colors };
  }

  const ocean = {
    id: 3,
    type: 'ocean',
    cls: 'rocky' as const,
    bars: { iron: 0.1, rock: 0.3, water: 0.2, gases: 0.2, carbon: 0.2 },
  };
  const none = mapLife(null, rules);

  it('el mismo planeta da siempre el mismo mapa', () => {
    expect(planetHeights(3, 20, 8)).toEqual(planetHeights(3, 20, 8));
    expect(planetHeights(3, 20, 8)).not.toEqual(planetHeights(4, 20, 8));
  });

  it('cuanta más agua, más mar; los secos no tienen', () => {
    expect(seaFraction({ ...ocean })).toBeGreaterThan(seaFraction({ ...ocean, type: 'rocky' }));
    expect(seaFraction({ ...ocean, type: 'lava' })).toBe(0);
  });

  it('las ciudades crecen con la etapa', () => {
    const civFrom = none.civFrom;
    expect(cityCount({ ...none, stage: 'complex', stageIndex: civFrom - 1 })).toBe(0);
    expect(cityCount({ ...none, stage: 'tribes', stageIndex: civFrom })).toBe(2);
    expect(cityCount({ ...none, stage: 'space', stageIndex: civFrom + 5 })).toBe(12);
  });

  it('sin vida no hay verde; con vida compleja, sí', () => {
    const a = fakeCtx();
    drawPlanetMap(a.ctx, ocean, none, 0, 0, 30, 10, 0);
    expect(a.colors).not.toContain('#3a8a3a');
    const b = fakeCtx();
    const complex = { ...none, stage: 'complex', stageIndex: none.civFrom - 1 };
    drawPlanetMap(b.ctx, ocean, complex, 0, 0, 30, 10, 0);
    expect(b.colors).toContain('#3a8a3a');
  });

  it('el fondo se pinta una vez y solo se repinta si cambia el agua o la vida', async () => {
    const map = await import('../src/render/planetMap');
    const draw = (water: number, stage: string | null) =>
      drawPlanetMap(
        fakeCtx().ctx,
        { ...ocean, id: 77, bars: { ...ocean.bars, water } },
        { ...none, stage, stageIndex: stage ? 0 : -1 },
        0,
        0,
        30,
        10,
        0,
      );
    draw(0.2, null);
    const before = map.basePaints;
    for (let i = 0; i < 10; i++) draw(0.2, null);
    expect(map.basePaints).toBe(before);
    draw(0.3, null);
    expect(map.basePaints).toBe(before + 1);
    draw(0.3, 'microbes');
    expect(map.basePaints).toBe(before + 2);
  });

  it('una civilización pinta sus ciudades con su color', () => {
    const world = createWorld(rules, 5);
    const { p, s } = inhabited(world);
    createCiv(world, rules, p, s);
    const life = mapLife(lifeStatus(world, rules, p), rules);
    expect(life.stage).toBe('tribes');
    expect(life.civColor).toMatch(/^#/);
    const c = fakeCtx();
    drawPlanetMap(c.ctx, { ...ocean, id: p.id }, life, 0, 0, 30, 10, 0);
    expect(c.colors).toContain(life.civColor);
  });
});

describe('guardado', () => {
  it('el diario se guarda con la partida', () => {
    const world = createWorld(rules, 1);
    const chronicle = [ev('star_born', { name: 'Vega' }, 5)];
    const text = serialize(world, { unlocked: [], seen: [], years: {} }, 0, 0, chronicle);
    expect(deserialize(text, rules)!.chronicle).toEqual(chronicle);
  });

  it('en una partida de antes del diario se usa lo que quedaba en el diario del mundo', () => {
    const world = createWorld(rules, 1);
    world.journal.push(ev('supernova', { name: 'X' }, 9));
    const raw = JSON.parse(serialize(world, { unlocked: [], seen: [], years: {} }, 0));
    delete raw.chronicle;
    expect(deserialize(JSON.stringify(raw), rules)!.chronicle.map((e) => e.type)).toEqual([
      'supernova',
    ]);
  });

  it('una partida de la versión 5 da bandera a sus civilizaciones', () => {
    const world = createWorld(rules, 1);
    const { p, s } = inhabited(world);
    createCiv(world, rules, p, s);
    const raw = JSON.parse(serialize(world, { unlocked: [], seen: [], years: {} }, 0));
    raw.version = 5;
    delete raw.world.civs[0].flag;
    const civ = deserialize(JSON.stringify(raw), rules)!.world.civs[0]!;
    expect(civ.flag.colors).toHaveLength(2);
    expect(civ.flag.colors[0] % 8).not.toBe(civ.flag.colors[1] % 8);
  });
});
