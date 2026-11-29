// Balance y rendimiento de los imperios grandes (fase 8): el freno por tamaño, la secesión y lo que
// hacía caer los fotogramas con una galáctica (panspermia, findBody, rutas y geopolítica).
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { claimIntervalYears, secessionChance, secessionSize } from '../src/rules/civs';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { geoAt, type GeoSource } from '../src/rules/geo';
import { stageIndex } from '../src/rules/life';
import { withLaws } from '../src/rules/laws';
import { visibleSpan } from '../src/render/civLayer';
import { EVENT_SECONDS, GeoOverlay, geoSamples } from '../src/render/geoLayer';
import { secessionNotice } from '../src/render/ui/lifeNotices';
import { historyText } from '../src/render/ui/planetHistory';
import { NamedIndex } from '../src/journal/named';
import { journalText } from '../src/journal/text';
import type { Body } from '../src/sim/bodies';
import { civPlanets, createCiv, type Civ } from '../src/sim/civ';
import { colonize, hostsByCiv } from '../src/sim/expansion';
import { startLife } from '../src/sim/life';
import { couldHostLife, spreadLife } from '../src/sim/panspermia';
import { nextRandom } from '../src/sim/rng';
import { formPlanets, reclassify, type Planet } from '../src/sim/planets';
import { rebelSystem, secede, updateSecession } from '../src/sim/secession';
import { findBody } from '../src/sim/state';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';
import { RecordingPainter } from './helpers/recordingPainter';

const big = withLaws(rules, { ...rules.laws, mapSize: 2 });
const GALACTIC = stageIndex('galactic', big);
const CHNOPS = [1, 6, 7, 8, 15, 16];

/** El recorrido de antes (todos los planetas con findBody para cada planeta con vida). */
function legacySpreadLife(world: World, r: Rules, years: number): void {
  const pan = r.life.panspermia;
  const chance = Math.min(1, pan.chancePerMy * (years / 1e6));
  for (const from of world.planets.filter((p) => p.life)) {
    const origin = world.bodies.find((b) => b.id === from.hostId);
    if (!origin) continue;
    let best: { p: Planet; host: Body; d: number } | null = null;
    for (const p of world.planets) {
      const host = world.bodies.find((b) => b.id === p.hostId);
      if (!host || p === from) continue;
      const d = Math.hypot(host.x - origin.x, host.y - origin.y);
      if (d > pan.reachCells || (best && d >= best.d)) continue;
      if (couldHostLife(world, r, p, host)) best = { p, host, d };
    }
    if (best && nextRandom(world.rng) < chance) {
      startLife(world, best.p, best.host, 'panspermia', from.id);
    }
  }
}

function star(world: World, x: number, y: number): Body {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  c[3] = 2;
  c[4] = 2;
  return addStar(world, { mass: 1, x, y, composition: c }, big);
}

function planet(world: World, host: Body): Planet {
  const p = formPlanets(world, big, host, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.bars = { iron: 0.2, rock: 0.4, water: 0.3, gases: 0.05, carbon: 0.05 };
  reclassify(world, big, p, host);
  return p;
}

/** Una galáctica con capital en (0, 0) y una colonia en cada una de `xs` (sobre el eje x). */
function empire(xs: number[]): { world: World; civ: Civ; capital: Body } {
  const world = createWorld(big, 3);
  const capital = star(world, 0, 0);
  const home = planet(world, capital);
  startLife(world, home, capital);
  const civ = createCiv(world, big, home, capital)!;
  civ.stage = GALACTIC;
  home.life!.stage = GALACTIC;
  for (const x of xs) {
    const s = star(world, x, 0);
    colonize(world, civ, planet(world, s), s, 'system');
  }
  drainEvents(world);
  return { world, civ, capital };
}

describe('freno por tamaño', () => {
  const e = big.life.expansion;

  it('un imperio pequeño no lo nota: hasta sprawlFrom, el ritmo de siempre', () => {
    expect(claimIntervalYears(10, 1, 1, big)).toBe(10e6);
    expect(claimIntervalYears(10, 0.5, e.sprawlFrom, big)).toBe(5e6);
  });

  it('cada sprawlSystems de más suma otra vez el ritmo base', () => {
    expect(claimIntervalYears(10, 1, e.sprawlFrom + e.sprawlSystems, big)).toBeCloseTo(20e6);
    expect(claimIntervalYears(10, 1, e.sprawlFrom + 3 * e.sprawlSystems, big)).toBeCloseTo(40e6);
  });
});

describe('secesión: reglas', () => {
  const s = big.life.expansion.secession;

  it('por debajo de minSystems no hay; por encima, chancePerMy por millón de años y como mucho 1', () => {
    expect(secessionChance(s.minSystems - 1, 1e9, big)).toBe(0);
    expect(secessionChance(s.minSystems, 1e6, big)).toBeCloseTo(s.chancePerMy);
    expect(secessionChance(s.minSystems, 1e6 * 10, big)).toBeCloseTo(s.chancePerMy * 10);
    expect(secessionChance(s.minSystems, 1e15, big)).toBe(1);
  });

  it('se lleva `share` de los sistemas, al menos uno y nunca todos', () => {
    expect(secessionSize(40, big)).toBe(Math.round(40 * s.share));
    expect(secessionSize(2, big)).toBe(1);
    expect(secessionSize(1, big)).toBeLessThanOrEqual(1);
  });
});

describe('secesión: simulación', () => {
  it('se escinde el sistema más lejano a la capital, con los suyos más cercanos', () => {
    const { world, civ, capital } = empire([10, 20, 30, 100, 110, 120, 130]);
    const far = world.bodies.find((b) => b.x === 130)!;
    expect(rebelSystem(world, civ)?.star).toBe(far);
    const r: Rules = structuredClone(big);
    r.life.expansion.secession.share = 0.5;
    const child = secede(world, r, civ)!;
    // 8 sistemas × 0,5 = 4: el rebelde (130) y sus tres más cercanos.
    const xs = child.systems.map((id) => findBody(world, id)!.x);
    expect(xs).toEqual([130, 120, 110, 100]);
    expect(child.systems[0]).toBe(far.id);
    expect(civ.systems).toContain(capital.id);
    expect(civ.systems.map((id) => findBody(world, id)!.x).sort((a, b) => a - b)).toEqual([
      0, 10, 20, 30,
    ]);
  });

  it('la nueva tiene su raza, una etapa menos, sus planetas y la historia lo cuenta', () => {
    const { world, civ } = empire([10, 20, 30, 100]);
    const child = secede(world, big, civ)!;
    expect(child.race).toBe(civ.race);
    expect(child.stage).toBe(GALACTIC - big.life.expansion.secession.stageDrop);
    const mine = civPlanets(world, child);
    expect(mine.length).toBeGreaterThan(0);
    for (const p of mine) {
      expect(p.life!.civId).toBe(child.id);
      expect(p.life!.stage).toBe(child.stage);
      const last = p.history!.at(-1)!;
      expect(last.kind).toBe('seceded');
      expect(historyText(last)).toBe(`se independiza de ${civ.name}: nace ${child.name}`);
    }
    expect(child.allies).not.toContain(civ.id);
  });

  it('se ve: evento civ_seceded con su texto en el diario y su aviso', () => {
    const { world, civ } = empire([10, 20, 30, 100]);
    const child = secede(world, big, civ)!;
    const e = drainEvents(world).find((x) => x.type === 'civ_seceded')!;
    expect(e).toMatchObject({ civId: child.id, fromId: civ.id, name: child.name, from: civ.name });
    expect(journalText(e, big, world)).toContain(
      `se independiza de ${civ.name}: nace ${child.name}`,
    );
    expect(secessionNotice(e)).toContain(`nace ${child.name}`);
  });

  it('la nueva sale en Nombres, con el año en que se independizó', () => {
    const { world, civ } = empire([10, 20, 30, 100]);
    const index = new NamedIndex();
    index.refresh(world);
    world.year = 5e9;
    const child = secede(world, big, civ)!;
    for (const e of drainEvents(world)) index.onEvent(e);
    const civs = index.entries('civ');
    expect(civs.map((x) => x.name).sort()).toEqual([civ.name, child.name].sort());
    expect(civs.find((x) => x.id === child.id)!.since).toBe(5e9);
  });

  it('una partida guardada con secesiones fuera de Nombres las recupera al refrescar', () => {
    const { world, civ } = empire([10, 20, 30, 100]);
    world.year = 7e9;
    const child = secede(world, big, civ)!;
    drainEvents(world);
    const index = new NamedIndex();
    index.restore([{ kind: 'civ', id: civ.id, name: civ.name, since: 0, gone: null }]);
    index.refresh(world);
    index.refresh(world);
    const civs = index.entries('civ');
    expect(civs).toHaveLength(2);
    expect(civs.find((x) => x.id === child.id)).toMatchObject({ name: child.name, since: 7e9 });
  });

  it('la tirada usa su propia semilla: no mueve el azar del mundo', () => {
    const xs = Array.from({ length: 40 }, (_, i) => 10 + i * 5);
    const { world } = empire(xs);
    const before = world.rng.seed;
    const r: Rules = structuredClone(big);
    r.life.expansion.secession.chancePerMy = 1;
    updateSecession(world, r, 1e6);
    expect(world.civs.length).toBe(2);
    expect(world.rng.seed).toBe(before);
  });

  it('un imperio por debajo de minSystems no se parte', () => {
    const { world } = empire([10, 20, 30]);
    const r: Rules = structuredClone(big);
    r.life.expansion.secession.chancePerMy = 1;
    updateSecession(world, r, 1e9);
    expect(world.civs.length).toBe(1);
  });
});

describe('rendimiento con muchas colonias', () => {
  it('findBody sigue a la lista aunque cambie (push, filter, splice)', () => {
    const world = createWorld(big, 1);
    const a = star(world, 1, 1);
    const b = star(world, 2, 2);
    expect(findBody(world, b.id)).toBe(b);
    const c = star(world, 3, 3);
    expect(findBody(world, c.id)).toBe(c);
    world.bodies = world.bodies.filter((x) => x !== a);
    expect(findBody(world, a.id)).toBeUndefined();
    expect(findBody(world, c.id)).toBe(c);
    world.bodies.splice(0, 1);
    expect(findBody(world, b.id)).toBeUndefined();
    expect(findBody(world, c.id)).toBe(c);
  });

  it('la panspermia elige lo mismo que mirando uno a uno, y con 300 colonias tarda poco', () => {
    const world = createWorld(big, 9);
    for (let i = 0; i < 300; i++) {
      const s = star(world, (i % 20) * 6, Math.floor(i / 20) * 6);
      const p = planet(world, s);
      p.elements = [...CHNOPS];
      const q = planet(world, s);
      q.elements = [...CHNOPS];
      if (i % 3 === 0) startLife(world, p, s);
    }
    drainEvents(world);
    const r: Rules = structuredClone(big);
    r.life.panspermia.chancePerMy = 1;
    const twin = structuredClone(world);
    legacySpreadLife(twin, r, 1e6);
    const want = drainEvents(twin).filter((e) => e.type === 'life_started');
    const t0 = performance.now();
    spreadLife(world, r, 1e6);
    const ms = performance.now() - t0;
    const got = drainEvents(world).filter((e) => e.type === 'life_started');
    expect(got.length).toBeGreaterThan(10);
    expect(got.map((e) => [e.id, e.fromId])).toEqual(want.map((e) => [e.id, e.fromId]));
    expect(ms).toBeLessThan(50);
  });

  it('las muestras de la geopolítica por cubos dan lo mismo que mirando todas las fuentes', () => {
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const sources: GeoSource[] = Array.from({ length: 120 }, (_, i) => ({
      civId: i % 5,
      x: rnd() * 400,
      y: rnd() * 200,
      strength: 1 + rnd() * 4,
      radius: 8 + rnd() * 20,
    }));
    for (const zoom of [0.25, 1, 3]) {
      const cam = {
        cellPx: zoom,
        toWorld: (x: number, y: number): [number, number] => [x / zoom, y / zoom],
      };
      const got = geoSamples(sources, cam as never, big, 300, 120);
      for (let j = 0; j < got.rows; j++) {
        for (let i = 0; i < got.cols; i++) {
          const [x, y] = cam.toWorld((i + 0.5) * 6, (j + 0.5) * 6);
          expect(got.cells[j * got.cols + i]).toEqual(geoAt(sources, x, y, big));
        }
      }
    }
  });

  it('los eventos de civilización rehacen la geopolítica como mucho cada EVENT_SECONDS', () => {
    const { world, civ } = empire([10, 20]);
    const overlay = new GeoOverlay();
    const camera = {
      x: 0,
      y: 0,
      zoom: 0.1,
      cellPx: 0.1,
      toWorld: (x: number, y: number) => [x * 10, y * 10],
    };
    const p = new RecordingPainter();
    overlay.draw(p as never, camera as never, world, big, 0, true);
    const sourcesBefore = (overlay as unknown as { sources: unknown }).sources;
    overlay.onEvent({ type: 'civ_claimed', year: world.year, civId: civ.id } as never);
    overlay.draw(p as never, camera as never, world, big, EVENT_SECONDS / 2, true);
    expect((overlay as unknown as { sources: unknown }).sources).toBe(sourcesBefore);
    overlay.draw(p as never, camera as never, world, big, EVENT_SECONDS, true);
    expect((overlay as unknown as { sources: unknown }).sources).not.toBe(sourcesBefore);
  });

  it('hostsByCiv da, para cada civilización, lo mismo que civPlanets en el mismo orden', () => {
    const { world, civ } = empire([10, 20, 30, 100]);
    const child = secede(world, big, civ)!;
    const hosts = hostsByCiv(world);
    for (const c of [civ, child]) {
      expect(hosts.get(c.id)).toEqual(civPlanets(world, c).map((p) => p.hostId));
    }
  });

  it('una ruta solo se recorre en el tramo que se ve', () => {
    expect(visibleSpan(10, 10, 20, 20, 100, 100)).toEqual([0, 1]);
    expect(visibleSpan(-100, 50, 200, 50, 100, 100)).toEqual([100 / 300, 200 / 300]);
    expect(visibleSpan(-100, -100, -50, -10, 100, 100)).toBeNull();
    expect(visibleSpan(50, -10, 50, -10, 100, 100)).toBeNull();
  });
});
