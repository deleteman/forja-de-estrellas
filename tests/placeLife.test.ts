// Poner vida en una casilla de la superficie: Microbios (en el mar, como Sembrar vida), Animales
// (microbios + oxígeno → vida compleja) y Tribu (vida compleja + tierra → civilización con su
// capital en esa casilla). Ninguna se salta los elementos. Y el logro Colonos de las estrellas.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { AchievementTracker, type AchievementDef } from '../src/achievements/tracker';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import type { SurfaceMap } from '../src/rules/surface';
import { lifeLayer } from '../src/rules/surfaceLife';
import { placeLifeText } from '../src/render/ui/lifeNotices';
import { historyText } from '../src/render/ui/planetHistory';
import type { Body } from '../src/sim/bodies';
import { findCiv } from '../src/sim/civ';
import { countOf } from '../src/sim/counts';
import { colonize, colonizedSystems } from '../src/sim/expansion';
import { startLife, updateLife } from '../src/sim/life';
import { placeLife } from '../src/sim/placeLife';
import { formPlanets, type Planet } from '../src/sim/planets';
import { planetSurface, surfaceLifeInput } from '../src/sim/surface';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const CHNOPS = [1, 6, 7, 8, 15, 16];

function setup(elements = CHNOPS): { world: World; star: Body; p: Planet; map: SurfaceMap } {
  const world = createWorld(rules, 9);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [...elements];
  drainEvents(world);
  return { world, star, p, map: planetSurface(world, rules, p, star) };
}

const seaTile = (map: SurfaceMap) => map.rel.findIndex((h) => h < 0);
const landTile = (map: SurfaceMap) => map.rel.findIndex((h) => h >= 0);

function calm(): Rules {
  const r = structuredClone(rules);
  r.life.collapseChance = 0;
  r.life.atomSelfDestruct = 0;
  r.stars.flare.everyMyMin = 1e12;
  r.stars.flare.everyMyMax = 1e12;
  return r;
}

describe('Microbios en una casilla', () => {
  it('solo en el mar; en un planeta apto viven y se extienden desde esa casilla', () => {
    const { world, p, map } = setup();
    expect(seaTile(map)).toBeGreaterThanOrEqual(0);
    expect(landTile(map)).toBeGreaterThanOrEqual(0);
    expect(placeLife(world, rules, p, map, 'microbes', landTile(map)).outcome).toBe('needs_sea');
    expect(p.life).toBeNull();
    const k = seaTile(map);
    expect(placeLife(world, rules, p, map, 'microbes', k).outcome).toBe('ok');
    expect(p.life).toMatchObject({ stage: 0, origin: 'seeded', tile: k });
    // Es Sembrar vida: mismo evento (y mismo logro).
    expect(drainEvents(world).find((e) => e.type === 'life_started')).toMatchObject({
      origin: 'seeded',
    });
    const input = surfaceLifeInput(world, rules, p);
    expect(input.origin).toBe(k);
    world.year += 1e9;
    const layer = lifeLayer(
      map,
      { ...surfaceLifeInput(world, rules, p), microbes: 0.01 },
      rules.surface,
    );
    expect(layer.microbes[k]).toBe(1);
  });

  it('con las mismas condiciones que Sembrar vida: sin fósforo no sobreviven y dice por qué', () => {
    const { world, p, map } = setup([1, 6, 7, 8, 16]);
    const r = placeLife(world, rules, p, map, 'microbes', seaTile(map));
    expect(r.outcome).toBe('died');
    expect(p.life).toBeNull();
    expect(placeLifeText('microbes', r)).toBe('No sobreviven: falta fósforo');
  });

  it('si ya hay vida no hace nada', () => {
    const { world, star, p, map } = setup();
    startLife(world, p, star);
    expect(placeLife(world, rules, p, map, 'microbes', seaTile(map)).outcome).toBe('has_life');
  });
});

describe('Animales en una casilla', () => {
  it('necesitan microbios primero', () => {
    const { world, p, map } = setup();
    const r = placeLife(world, rules, p, map, 'animals', landTile(map));
    expect(r.outcome).toBe('needs_microbes');
    expect(placeLifeText('animals', r)).toBe('Primero hacen falta microbios');
  });

  it('sin oxígeno no hay vida compleja', () => {
    const { world, star, p, map } = setup([1, 6, 7, 15, 16]);
    startLife(world, p, star);
    const r = placeLife(world, rules, p, map, 'animals', landTile(map));
    expect(r).toMatchObject({ outcome: 'missing', missing: [8] });
    expect(placeLifeText('animals', r)).toBe('Falta oxígeno');
    expect(p.life?.stage).toBe(0);
  });

  it('con microbios y oxígeno adelantan a vida compleja, con su evento y su historia', () => {
    const { world, star, p, map } = setup();
    startLife(world, p, star);
    drainEvents(world);
    expect(placeLife(world, rules, p, map, 'animals', landTile(map)).outcome).toBe('ok');
    expect(p.life?.stage).toBe(stageIndex('complex', rules));
    expect(drainEvents(world).find((e) => e.type === 'civ_stage')).toMatchObject({
      civId: null,
      stage: 'complex',
      cause: 'placed',
    });
    expect(historyText(p.history.at(-1)!)).toBe('llega a vida compleja');
    expect(placeLife(world, rules, p, map, 'animals', landTile(map)).outcome).toBe('has_life');
  });
});

describe('Tribu en una casilla', () => {
  function complexPlanet() {
    const s = setup();
    startLife(s.world, s.p, s.star);
    s.p.life!.stage = stageIndex('complex', rules);
    drainEvents(s.world);
    return s;
  }

  it('necesita vida compleja y tierra', () => {
    const { world, star, p, map } = setup();
    startLife(world, p, star);
    expect(placeLife(world, rules, p, map, 'tribe', landTile(map)).outcome).toBe('needs_complex');
    p.life!.stage = stageIndex('complex', rules);
    const r = placeLife(world, rules, p, map, 'tribe', seaTile(map));
    expect(r.outcome).toBe('needs_land');
    expect(placeLifeText('tribe', r)).toBe('La tribu necesita tierra');
    expect(p.life?.civId).toBeNull();
  });

  it('funda la civilización con su capital en esa casilla (civ_born)', () => {
    const { world, p, map } = complexPlanet();
    const k = landTile(map);
    expect(placeLife(world, rules, p, map, 'tribe', k).outcome).toBe('ok');
    const civ = findCiv(world, p.life?.civId)!;
    expect(civ.stage).toBe(stageIndex('tribes', rules));
    expect(p.life?.peoples).toEqual([{ civId: civ.id, tile: k, since: world.year }]);
    expect(drainEvents(world).some((e) => e.type === 'civ_born')).toBe(true);
    const layer = lifeLayer(map, surfaceLifeInput(world, rules, p), rules.surface);
    expect(layer.cities.find((c) => c.capital)?.tile).toBe(k);
    expect(placeLife(world, rules, p, map, 'tribe', k).outcome).toBe('has_life');
  });

  it('la tribu nace con la personalidad elegida en la barra (sin ella, al azar)', () => {
    for (const kind of rules.life.personalities) {
      const { world, p, map } = complexPlanet();
      const r = placeLife(world, rules, p, map, 'tribe', landTile(map), { personality: kind.id });
      expect(r.outcome).toBe('ok');
      expect(findCiv(world, p.life?.civId)?.personality).toBe(kind.id);
    }
    const { world, p, map } = complexPlanet();
    placeLife(world, rules, p, map, 'tribe', landTile(map));
    const ids = rules.life.personalities.map((k) => k.id);
    expect(ids).toContain(findCiv(world, p.life?.civId)?.personality);
  });

  it('no se salta los elementos: sin cobre ni hierro se queda en Tribus', () => {
    const { world, p, map } = complexPlanet();
    placeLife(world, rules, p, map, 'tribe', landTile(map));
    const civ = findCiv(world, p.life?.civId)!;
    const r = calm();
    for (let i = 0; i < 100; i++) {
      world.year += 10e6;
      updateLife(world, r, 10e6);
    }
    expect(civ.stage).toBe(stageIndex('tribes', rules));
  });
});

describe('Colonos de las estrellas', () => {
  it('cuenta los sistemas colonizados (sin el natal) de la civilización que más tiene', () => {
    const { world, star, p, map } = setup();
    startLife(world, p, star);
    p.life!.stage = stageIndex('complex', rules);
    placeLife(world, rules, p, map, 'tribe', landTile(map));
    const civ = findCiv(world, p.life?.civId)!;
    const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
    c[0] = 70;
    for (let i = 0; i < 6; i++) {
      const s = addStar(world, { mass: 1, x: 10 + i * 12, y: 50, composition: c }, rules);
      colonize(world, civ, formPlanets(world, rules, s, 1)[0]!, s, 'system');
      expect(colonizedSystems(world, civ)).toBe(i + 1);
    }
    // Otro planeta del sistema natal no cuenta como sistema colonizado.
    colonize(world, civ, formPlanets(world, rules, star, 1)[0]!, star, 'planet');
    expect(countOf(world, 'colonized_systems_of_biggest_civ')).toBe(6);
  });

  it('el logro pide más de 5', () => {
    const defs = achievementsJson as AchievementDef[];
    const unlocked = (n: number) => {
      const t = new AchievementTracker(defs, {
        count: (name) => (name === 'colonized_systems_of_biggest_civ' ? n : 0),
        state: () => 0,
      });
      t.check();
      return t.unlockedList.map((u) => u.def.id);
    };
    expect(unlocked(5)).not.toContain('colonos_de_las_estrellas');
    expect(unlocked(6)).toContain('colonos_de_las_estrellas');
  });
});
