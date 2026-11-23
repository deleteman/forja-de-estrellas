// Índice de nombrados: qué entra, cómo se agrupa, cuándo desaparece, adónde lleva y guardado.
import { describe, expect, it } from 'vitest';
import { AchievementTracker } from '../src/achievements/tracker';
import { NamedIndex } from '../src/journal/named';
import { rules } from '../src/rules/config';
import { diaryTabWidth } from '../src/render/screens/diaryScreen';
import {
  namedRows,
  namedStatus,
  namedStuck,
  namedTarget,
} from '../src/render/screens/namedList';
import { stuckReason } from '../src/render/ui/stuckText';
import { createCiv } from '../src/sim/civ';
import { startLife } from '../src/sim/life';
import { BASE_W, setViewSize, VIEW_W } from '../src/render/screen';
import { MIN_BUTTON } from '../src/render/ui/widgets';
import { deserialize, serialize } from '../src/save/serialize';
import type { SimEvent } from '../src/sim/events';
import { ejectPlanet, formPlanets, namePlanet, type Planet } from '../src/sim/planets';
import {
  addStar,
  createWorld,
  drainEvents,
  nameBody,
  removeBody,
  type World,
} from '../src/sim/world';

const ev = (type: string, data: Record<string, unknown>, year = 0): SimEvent => ({
  type,
  year,
  ...data,
});

function feed(index: NamedIndex, world: World) {
  for (const e of drainEvents(world)) index.onEvent(e);
}

function metalRich(): number[] {
  const c = new Array(11).fill(0);
  c[0] = 0.7;
  c[1] = 0.24;
  c[3] = 0.03;
  c[4] = 0.03;
  return c;
}

describe('qué entra en el índice', () => {
  it('estrellas y planetas nombrados y civilizaciones; renombrar cambia el nombre', () => {
    const index = new NamedIndex();
    index.onEvent(ev('star_named', { id: 1, name: 'Sol' }, 10));
    index.onEvent(ev('planet_named', { id: 5, name: 'Tierra' }));
    index.onEvent(ev('civ_born', { id: 2, name: 'Zorlaks' }));
    index.onEvent(ev('civ_named', { id: 2, name: 'Zorlakos' }));
    index.onEvent(ev('star_born', { id: 9, name: 'Estrella 9' }));
    expect(index.size).toBe(3);
    expect(index.entries().map((e) => [e.kind, e.name])).toEqual([
      ['star', 'Sol'],
      ['planet', 'Tierra'],
      ['civ', 'Zorlakos'],
    ]);
    expect(index.entries('star')[0]!.since).toBe(10);
  });

  it('lo que desaparece se queda, con su año, detrás de lo que sigue vivo', () => {
    const world = createWorld(rules);
    const index = new NamedIndex();
    const a = addStar(world, { mass: 1, x: 10, y: 10 }, rules);
    const b = addStar(world, { mass: 1, x: 30, y: 10 }, rules);
    nameBody(world, a.id, 'Alfa');
    nameBody(world, b.id, 'Beta');
    feed(index, world);
    world.year = 5000;
    removeBody(world, a.id);
    index.refresh(world);
    const [first, second] = index.entries();
    expect(first).toMatchObject({ name: 'Beta', gone: null });
    expect(second).toMatchObject({ name: 'Alfa', gone: 5000 });
    // El año no cambia en las siguientes miradas.
    world.year = 9000;
    index.refresh(world);
    expect(index.entries()[1]!.gone).toBe(5000);
  });
});

describe('estado y destino de cada entrada', () => {
  it('estrella: su tipo y su sitio; planeta: su ficha, o su posición si es errante', () => {
    const world = createWorld(rules);
    const index = new NamedIndex();
    const sun = addStar(world, { mass: 1, x: 20, y: 15, composition: metalRich() }, rules);
    nameBody(world, sun.id, 'Sol');
    const [p] = formPlanets(world, rules, sun, 1) as [Planet];
    namePlanet(world, p, 'Tierra');
    feed(index, world);
    const [star, planet] = index.entries();
    expect(namedStatus(world, rules, star!)).toBe('Tipo Sol');
    expect(namedTarget(world, star!)).toEqual({ kind: 'point', x: 20, y: 15 });
    expect(namedStatus(world, rules, planet!)).toContain('de Sol');
    expect(namedTarget(world, planet!)).toEqual({ kind: 'planet', planetId: p.id, hostId: sun.id });
    ejectPlanet(world, p, 'push', 20, 15);
    expect(namedStatus(world, rules, planet!)).toBe('errante');
    expect(namedTarget(world, planet!)).toMatchObject({ kind: 'point' });
    world.rogues = [];
    expect(namedTarget(world, planet!)).toBeNull();
    expect(namedStatus(world, rules, planet!)).toBe('ya no existe');
  });

  it('civilización: dice si está atascada y por qué, y lleva a la ficha de su planeta', () => {
    const world = createWorld(rules);
    const index = new NamedIndex();
    const sun = addStar(world, { mass: 1, x: 20, y: 15, composition: metalRich() }, rules);
    const [p] = formPlanets(world, rules, sun, 1) as [Planet];
    startLife(world, p, sun);
    const civ = createCiv(world, rules, p, sun)!;
    feed(index, world);
    const entry = index.entries('civ')[0]!;
    const stage = rules.life.stages[civ.stage]!.label;
    expect(namedTarget(world, entry)).toEqual({ kind: 'planet', planetId: p.id, hostId: sun.id });
    expect(namedStuck(world, entry)).toBeNull();
    expect(namedStatus(world, rules, entry)).toBe(stage);
    civ.stuck = true;
    civ.missing = [29, 50];
    expect(namedStuck(world, entry)).toBe('falta cobre, estaño');
    expect(namedStatus(world, rules, entry)).toBe(`${stage} · atascada: falta cobre, estaño`);
    civ.missing = [];
    civ.needsStability = true;
    expect(namedStatus(world, rules, entry)).toBe(`${stage} · atascada: necesita calma`);
  });

  it('el motivo del atasco es el mismo en la ficha y en la lista', () => {
    const base = { stuck: true, missing: [] as number[], needsStability: false };
    expect(stuckReason({ ...base, missing: [26] })).toBe('falta hierro');
    expect(stuckReason({ ...base, missingSystems: 1 })).toBe('faltan 1 sistema');
    expect(stuckReason({ ...base, missingSystems: 3 })).toBe('faltan 3 sistemas');
    expect(stuckReason({ ...base, stuck: false, missing: [26] })).toBeNull();
  });

  it('las filas llevan el título de cada grupo que tiene algo', () => {
    const index = new NamedIndex();
    index.onEvent(ev('star_named', { id: 1, name: 'Sol' }));
    index.onEvent(ev('civ_born', { id: 2, name: 'Zorlaks' }));
    const rows = namedRows(index.entries());
    expect(rows.map((r) => ('header' in r ? r.header : r.entry.name))).toEqual([
      'Estrellas y restos',
      'Sol',
      'Civilizaciones',
      'Zorlaks',
    ]);
  });
});

describe('pestaña y guardado', () => {
  it('las siete pestañas del diario caben antes del botón de cerrar, también en pantalla estrecha', () => {
    setViewSize(BASE_W, 256);
    const w = diaryTabWidth(7);
    expect(2 + 7 * (w + 1)).toBeLessThanOrEqual(VIEW_W - MIN_BUTTON - 2);
    setViewSize(BASE_W, 256);
  });

  it('el índice se guarda con la partida; las partidas viejas cargan con el índice vacío', () => {
    const world = createWorld(rules);
    const index = new NamedIndex();
    index.onEvent(ev('star_named', { id: 1, name: 'Sol' }));
    const tracker = new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();
    const text = serialize(world, tracker, 0, 0, [], index.toState());
    expect(deserialize(text, rules)!.named).toEqual(index.toState());
    const raw = JSON.parse(text);
    delete raw.named;
    expect(deserialize(JSON.stringify(raw), rules)!.named).toEqual([]);
  });
});
