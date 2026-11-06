// Ríos (opcional de la fase 5, rules/rivers.ts): nacen en las montañas y bajan hasta el mar o
// hasta otro río; siempre los mismos con la misma semilla; cambian con el relieve. Las ciudades
// prefieren su orilla y los campos crecen a su lado.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { rivers, byRiver } from '../src/rules/rivers';
import { neighbors, tileLevel, type SurfaceMap } from '../src/rules/surface';
import { STAGE_LOOKS, LIFE_LOOK, lifeLayer } from '../src/rules/surfaceLife';
import { surfaceDecor } from '../src/rules/surfaceDecor';
import { SURFACE } from '../src/rules/surface';
import { sceneOf } from '../src/render/surfaceScene';
import { tipText } from '../src/render/surfaceTip';
import type { Body } from '../src/sim/bodies';
import { createCiv } from '../src/sim/civ';
import { startLife } from '../src/sim/life';
import { formPlanets, type Planet } from '../src/sim/planets';
import { planetSurface, surfaceLifeInput } from '../src/sim/surface';
import { paintSurface } from '../src/sim/surfaceEdit';
import { addStar, createWorld, type World } from '../src/sim/world';

const s = rules.surface;
const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function setup(seed = 9): { world: World; star: Body; p: Planet; map: SurfaceMap } {
  const world = createWorld(rules, seed);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.08, gases: 0.2, carbon: 0.02 };
  p.elements = [...ALL];
  return { world, star, p, map: planetSurface(world, rules, p, star) };
}

describe('cómo son', () => {
  it('nacen en una montaña, cada paso va a una vecina y acaban en el mar o en otro río', () => {
    const { world, map, p } = setup();
    const r = rivers(map, world.mapSeed, p.id, s);
    expect(r.paths.length).toBeGreaterThan(0);
    expect(r.paths.length).toBeLessThanOrEqual(s.rivers.count);
    const seaNear = (k: number) => neighbors(k, map.cols, map.rows).some((nb) => map.rel[nb]! < 0);
    r.paths.forEach((path, i) => {
      expect(tileLevel(map.rel[path[0]!]!, s)).toBe('mountain');
      expect(path.length).toBeLessThanOrEqual(s.rivers.maxLength);
      for (let step = 1; step < path.length; step++) {
        expect(neighbors(path[step - 1]!, map.cols, map.rows)).toContain(path[step]);
      }
      // Ningún río pasa por el mar.
      for (const k of path) expect(map.rel[k]!).toBeGreaterThanOrEqual(0);
      const end = path[path.length - 1]!;
      const intoRiver = r.paths
        .slice(0, i)
        .some((other) => neighbors(end, map.cols, map.rows).some((nb) => other.includes(nb)));
      expect(seaNear(end) || intoRiver).toBe(true);
    });
  });

  it('con la misma semilla, los mismos; con otra, otros', () => {
    const { world, map, p } = setup();
    expect(rivers(map, world.mapSeed, p.id, s)).toEqual(rivers(map, world.mapSeed, p.id, s));
    expect(rivers(map, world.mapSeed + 1, p.id, s).tiles).not.toEqual(
      rivers(map, world.mapSeed, p.id, s).tiles,
    );
  });

  it('cambian con el relieve: una cordillera nueva da ríos nuevos', () => {
    const { world, star, p, map } = setup();
    const before = rivers(map, world.mapSeed, p.id, s);
    const plains = [...map.rel.keys()].filter((k) => tileLevel(map.rel[k]!, s) === 'plain');
    paintSurface(world, rules, p, 'raise', plains.slice(0, 400));
    const after = rivers(planetSurface(world, rules, p, star), world.mapSeed, p.id, s);
    expect(after.tiles).not.toEqual(before.tiles);
  });

  it('sin mar o sin montañas no hay ríos', () => {
    const { world, map, p } = setup();
    const flat: SurfaceMap = {
      ...map,
      rel: new Float32Array(map.rel.length).fill(0.05),
      seaCount: 0,
    };
    expect(rivers(flat, world.mapSeed, p.id, s).paths).toEqual([]);
    const lowland = Float32Array.from(map.rel, (r) => Math.min(r, 0.1));
    expect(rivers({ ...map, rel: lowland }, world.mapSeed, p.id, s).paths).toEqual([]);
  });
});

describe('la vida los usa', () => {
  function withBankPull(cost: number): Rules {
    const r = structuredClone(rules);
    r.surface.rivers.bankPull = cost;
    return r;
  }

  it('las ciudades prefieren la orilla de un río', () => {
    const { world, star, p } = setup();
    startLife(world, p, star);
    const civ = createCiv(world, rules, p, star)!;
    civ.stage = stageIndex('interstellar', rules);
    p.life!.stage = civ.stage;
    civ.stageYears = 1e12;
    const onBanks = (r: Rules) => {
      const map = planetSurface(world, r, p, star);
      const layer = lifeLayer(map, surfaceLifeInput(world, r, p), r.surface);
      const river = rivers(map, world.mapSeed, p.id, r.surface);
      return layer.cities.filter((c) => byRiver(river, c.tile, map.cols, map.rows)).length;
    };
    expect(onBanks(withBankPull(rules.surface.rivers.bankPull))).toBeGreaterThan(
      onBanks(withBankPull(0)),
    );
  });

  it('los campos llegan más lejos a lo largo del río', () => {
    const { world, star, p } = setup();
    startLife(world, p, star);
    const civ = createCiv(world, rules, p, star)!;
    civ.stage = stageIndex('metals', rules);
    p.life!.stage = civ.stage;
    civ.stageYears = 1e12;
    const map = planetSurface(world, rules, p, star);
    const layer = lifeLayer(map, surfaceLifeInput(world, rules, p), s);
    const look = { rel: 1, look: STAGE_LOOKS.metals ?? null };
    const count = (reach: number) =>
      surfaceDecor(
        map,
        layer,
        () => look,
        1,
        p.id,
        s.life,
        true,
        SURFACE.biomes,
        s.levels,
        reach,
      ).fields.reduce((a, b) => a + b, 0);
    expect(count(s.rivers.fieldReach)).toBeGreaterThanOrEqual(count(0));
  });

  it('se ven en azul y al tocarlos dice que es un río', () => {
    const { world, p } = setup();
    const scene = sceneOf(world, rules, p)!;
    const k = [...scene.layer.rivers!.keys()].find(
      (t) => scene.layer.rivers![t] && !scene.decor.urban[t] && !scene.decor.roads[t],
    )!;
    expect(scene.colors[k]).toBe(LIFE_LOOK.river);
    const x = (k % scene.map.cols) + 0.5;
    const y = Math.floor(k / scene.map.cols) + 0.5;
    expect(tipText(world, rules, scene, p, x, y, 0, 4)).toMatch(/^Río/);
  });
});
