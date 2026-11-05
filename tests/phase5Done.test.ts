// «Hecho cuando» de la fase 5, de punta a punta: en un planeta oceánico el diseñador levanta un
// continente, planta bosque, suelta microbios, animales y una tribu y, millones de años después,
// ve sus ciudades con luces; un meteorito sobre la capital la hace retroceder una etapa y la
// historia lo cuenta. Y el rendimiento: con relieve, plagas y desastres, la escena no se rehace en
// cada fotograma.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { sceneBuilds, sceneOf } from '../src/render/surfaceScene';
import { historyText } from '../src/render/ui/planetHistory';
import type { Body } from '../src/sim/bodies';
import { findCiv } from '../src/sim/civ';
import { updateLife } from '../src/sim/life';
import { cityTiles } from '../src/sim/nuclear';
import { placeLife } from '../src/sim/placeLife';
import { formPlanets, type Planet } from '../src/sim/planets';
import { planetSurface } from '../src/sim/surface';
import { strikeSurface } from '../src/sim/surfaceDisasters';
import { paintSurface, withWater } from '../src/sim/surfaceEdit';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';
import type { SimEvent } from '../src/sim/events';

const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

/** Sin colapsos, autodestrucción ni fogonazos: que solo pase lo que hace el jugador. */
function calm(): Rules {
  const r = structuredClone(rules);
  r.life.collapseChance = 0;
  r.life.atomSelfDestruct = 0;
  r.stars.flare.everyMyMin = 1e12;
  r.stars.flare.everyMyMax = 1e12;
  return r;
}

/** Un planeta todo océano, templado y con todos los elementos. */
function oceanWorld(): { world: World; star: Body; p: Planet } {
  const world = createWorld(rules, 5);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.heat = 0;
  p.bars = withWater({ iron: 0.2, rock: 0.5, water: 0, gases: 0.2, carbon: 0.02 }, 0.3);
  p.elements = [...ALL];
  const map = planetSurface(world, rules, p, star);
  p.relief = {};
  for (let k = 0; k < map.rel.length; k++) p.relief[k] = 'coast';
  drainEvents(world);
  return { world, star, p };
}

function pass(world: World, r: Rules, my: number, chunkMy = 10): SimEvent[] {
  const out: SimEvent[] = [];
  for (let t = 0; t < my; t += chunkMy) {
    world.year += chunkMy * 1e6;
    updateLife(world, r, chunkMy * 1e6);
    out.push(...drainEvents(world));
  }
  return out;
}

describe('Hecho cuando (fase 5)', () => {
  it('continente, bosque, tribu, ciudades con luces y un meteorito que la hace retroceder', () => {
    const r = calm();
    const { world, star, p } = oceanWorld();
    expect(planetSurface(world, r, p, star).seaCount).toBe(rules.surface.cols * rules.surface.rows);

    // Un continente de 60 × 40 casillas en medio del océano, con bosque.
    const { cols } = rules.surface;
    const continent: number[] = [];
    for (let j = 28; j < 68; j++) for (let i = 60; i < 120; i++) continent.push(j * cols + i);
    paintSurface(world, r, p, 'raise', continent);
    paintSurface(
      world,
      r,
      p,
      'forest',
      continent.filter((_, i) => i % 3 === 0),
    );
    expect(p.builtLand).toBe(true);
    let map = planetSurface(world, r, p, star);
    expect(map.rel.length - map.seaCount).toBe(continent.length);

    // Microbios en el mar, animales y una tribu en el continente.
    const shore = 27 * cols + 90;
    const heart = 48 * cols + 90;
    expect(placeLife(world, r, p, map, 'microbes', shore).outcome).toBe('ok');
    expect(placeLife(world, r, p, map, 'animals', heart).outcome).toBe('ok');
    map = planetSurface(world, r, p, star);
    expect(placeLife(world, r, p, map, 'tribe', heart).outcome).toBe('ok');
    const civId = p.life!.civId!;
    const born = drainEvents(world).find((e) => e.type === 'civ_born')!;
    expect(born).toMatchObject({ placed: true, builtLand: true });

    // Millones de años después: varias ciudades, que tienen luces de noche.
    const metals = stageIndex('metals', r);
    for (let i = 0; i < 400 && (findCiv(world, civId)?.stage ?? 0) < metals + 1; i++) {
      pass(world, r, 10);
    }
    const civ = findCiv(world, civId)!;
    expect(civ.stage).toBeGreaterThan(metals);
    const scene = sceneOf(world, r, p)!;
    const cities = scene.layer.cities.filter((c) => c.civId === civId);
    expect(cities.length).toBeGreaterThan(1);
    expect(scene.civs.get(civId)?.look?.light).toBeDefined();
    // Todas en el continente que se levantó.
    const raised = new Set(continent);
    for (const c of cities) expect(raised.has(c.tile)).toBe(true);

    // Un meteorito enorme sobre la capital: pierde más de la mitad de sus ciudades y retrocede.
    const before = civ.stage;
    const big = structuredClone(r);
    big.surface.disasters.meteor.radius = 40;
    const capital = cityTiles(world, big, p, civId)[0]!;
    const hit = strikeSurface(world, big, p, 'meteor', capital);
    expect(hit.regressed).toEqual([civ.name]);
    expect(civ.stage).toBe(before - 1);
    const texts = p.history.map(historyText);
    expect(texts.some((t) => t.startsWith('cae un meteorito'))).toBe(true);
    expect(texts.some((t) => t.includes('el meteorito la hunde'))).toBe(true);
  });
});

describe('rendimiento con relieve y desastres', () => {
  it('con plaga y mapa arrasado, la escena no se rehace en cada fotograma; un desastre la rehace una vez', () => {
    const r = calm();
    const { world, star, p } = oceanWorld();
    const { cols } = rules.surface;
    const continent: number[] = [];
    for (let j = 30; j < 60; j++) for (let i = 40; i < 100; i++) continent.push(j * cols + i);
    paintSurface(world, r, p, 'raise', continent);
    paintSurface(
      world,
      r,
      p,
      'raise',
      continent.filter((_, i) => i % 4 === 0),
    );
    const map = planetSurface(world, r, p, star);
    placeLife(world, r, p, map, 'microbes', 29 * cols + 60);
    placeLife(world, r, p, map, 'animals', 45 * cols + 70);
    placeLife(world, r, p, planetSurface(world, r, p, star), 'tribe', 45 * cols + 71);
    p.blights = [{ tile: 45 * cols + 50, radius: 6, until: world.year + 1e12 }];
    p.scorchedUntil = world.year + 1e12;
    sceneOf(world, r, p);
    const quiet = sceneBuilds;
    for (let f = 0; f < 600; f++) sceneOf(world, r, p);
    expect(sceneBuilds - quiet).toBe(0);
    // Con el mapa arrasado no queda nada verde que secar: el meteorito sí deja cráteres.
    expect(strikeSurface(world, r, p, 'meteor', 45 * cols + 80).tiles).toBeGreaterThan(0);
    sceneOf(world, r, p);
    const after = sceneBuilds;
    expect(after - quiet).toBe(1);
    for (let f = 0; f < 600; f++) sceneOf(world, r, p);
    expect(sceneBuilds).toBe(after);
  });
});
