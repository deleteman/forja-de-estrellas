// Desastres de superficie (sim/surfaceDisasters.ts): Meteorito, Plaga regional y Sequía, y el
// mapa marrón que deja una supernova o un rayo gamma. Si una civilización pierde la mitad de sus
// ciudades del planeta, baja una etapa.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { SURFACE_BUTTONS } from '../src/input/surfaceTools';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { SURFACE, brushTiles } from '../src/rules/surface';
import { lifeLayer } from '../src/rules/surfaceLife';
import { journalText } from '../src/journal/text';
import { sceneColors, sceneOf } from '../src/render/surfaceScene';
import { strikeText } from '../src/render/ui/lifeNotices';
import { historyText, isCatastrophe } from '../src/render/ui/planetHistory';
import type { Body } from '../src/sim/bodies';
import { createCiv, findCiv, type Civ } from '../src/sim/civ';
import { startLife, updateLife } from '../src/sim/life';
import { CRATER, cityTiles } from '../src/sim/nuclear';
import { formPlanets, type Planet } from '../src/sim/planets';
import { planetSurface, scorched, surfaceLifeInput } from '../src/sim/surface';
import { SURFACE_DISASTERS, strikeSurface } from '../src/sim/surfaceDisasters';
import { addStar, createWorld, drainEvents, emit, type World } from '../src/sim/world';
import type { SimEvent } from '../src/sim/events';
import { matchesEvent, type EventCondition } from '../src/achievements/conditions';

const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function planetWorld(seed = 4): { world: World; star: Body; p: Planet } {
  const world = createWorld(rules, seed);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [...ALL];
  drainEvents(world);
  return { world, star, p };
}

function civWorld(stage = 'electronic'): { world: World; star: Body; p: Planet; civ: Civ } {
  const { world, star, p } = planetWorld();
  startLife(world, p, star);
  const civ = createCiv(world, rules, p, star)!;
  civ.stage = stageIndex(stage, rules);
  p.life!.stage = civ.stage;
  civ.stageYears = 1e9;
  drainEvents(world);
  return { world, star, p, civ };
}

/** Las reglas con otros números de desastre. */
function withDisasters(change: (d: Rules['surface']['disasters']) => void): Rules {
  const r = structuredClone(rules);
  change(r.surface.disasters);
  return r;
}

const types = (events: SimEvent[]) => events.map((e) => e.type);

describe('meteorito', () => {
  it('deja un cráter en la tierra (no en el mar) y arrasa las ciudades de dentro', () => {
    const { world, star, p, civ } = civWorld();
    const before = planetSurface(world, rules, p, star);
    const capital = cityTiles(world, rules, p, civ.id)[0]!;
    const r = strikeSurface(world, rules, p, 'meteor', capital);
    expect(r.citiesLost).toBeGreaterThanOrEqual(1);
    const after = planetSurface(world, rules, p, star);
    expect(after.seaCount).toBe(before.seaCount);
    const crater = SURFACE.biomes.findIndex((b) => b.id === CRATER);
    for (const k of brushTiles(
      capital,
      rules.surface.disasters.meteor.radius,
      after.cols,
      after.rows,
    )) {
      if (before.rel[k]! >= 0) expect(after.biome[k]).toBe(crater);
    }
    // La ciudad ya no está donde cayó.
    expect(cityTiles(world, rules, p, civ.id)).not.toContain(capital);
    const events = drainEvents(world);
    expect(events.find((e) => e.type === 'meteor_impact')).toMatchObject({
      id: p.id,
      cities: r.citiesLost,
      extinction: false,
    });
    const entry = p.history.find((h) => h.kind === 'meteor')!;
    expect(isCatastrophe(entry)).toBe(true);
    expect(historyText(entry)).toContain('cae un meteorito: arrasa');
  });

  it('si se lleva la mitad de las ciudades, la civilización baja una etapa; si no, no', () => {
    const small = civWorld();
    const total = cityTiles(small.world, rules, small.p, small.civ.id).length;
    expect(total).toBeGreaterThan(2);
    const one = strikeSurface(
      small.world,
      rules,
      small.p,
      'meteor',
      cityTiles(small.world, rules, small.p, small.civ.id)[0]!,
    );
    expect(one.citiesLost / total).toBeLessThan(rules.surface.disasters.cityLossForStageDown);
    expect(one.regressed).toEqual([]);
    expect(findCiv(small.world, small.civ.id)!.stage).toBe(stageIndex('electronic', rules));

    // Un meteorito enorme se lleva casi todas.
    const big = withDisasters((d) => (d.meteor.radius = 60));
    const { world, p, civ } = civWorld();
    const r = strikeSurface(world, big, p, 'meteor', cityTiles(world, big, p, civ.id)[0]!);
    expect(r.regressed).toEqual([civ.name]);
    expect(civ.stage).toBe(stageIndex('electronic', rules) - 1);
    const down = p.history.find((h) => h.kind === 'civ_stage' && h.from === 'down')!;
    expect(historyText(down)).toContain('el meteorito la hunde');
    expect(strikeText('meteor', r)).toContain('retrocede una etapa');
  });

  it('sin civilización, puede acabar con la vida compleja (como los dinosaurios)', () => {
    for (const [chance, survives] of [
      [1, false],
      [0, true],
    ] as const) {
      const r = withDisasters((d) => (d.meteor.extinctionChance = chance));
      const { world, star, p } = planetWorld();
      startLife(world, p, star);
      p.life!.stage = 1;
      const out = strikeSurface(world, r, p, 'meteor', 0);
      expect(out.extinction).toBe(!survives);
      expect(p.life!.stage).toBe(survives ? 1 : 0);
      const e = drainEvents(world).find((x) => x.type === 'meteor_impact')!;
      expect(e.extinction).toBe(!survives);
      expect(journalText({ ...e, planet: 'Teo' }, rules)).toBe(
        survives
          ? 'Cae un meteorito en Teo'
          : 'Un meteorito cae en Teo y acaba con su vida compleja',
      );
    }
  });

  it('en un gigante no hace nada', () => {
    const { world, p } = planetWorld();
    p.cls = 'giant';
    p.type = 'gas_giant';
    expect(strikeSurface(world, rules, p, 'meteor', 10).tiles).toBe(0);
    expect(types(drainEvents(world))).not.toContain('meteor_impact');
  });
});

describe('plaga regional', () => {
  it('vacía las ciudades de la zona y nadie funda allí hasta que pasa', () => {
    const { world, star, p, civ } = civWorld();
    const capital = cityTiles(world, rules, p, civ.id)[0]!;
    const r = strikeSurface(world, rules, p, 'plague', capital);
    expect(r.citiesLost).toBeGreaterThanOrEqual(1);
    const zone = new Set(
      brushTiles(
        capital,
        rules.surface.disasters.plague.radius,
        rules.surface.cols,
        rules.surface.rows,
      ),
    );
    const map = planetSurface(world, rules, p, star);
    const inZone = () =>
      lifeLayer(map, surfaceLifeInput(world, rules, p), rules.surface).cities.filter((c) =>
        zone.has(c.tile),
      );
    expect(inZone()).toEqual([]);
    expect(p.blights).toHaveLength(1);
    expect(drainEvents(world).find((e) => e.type === 'surface_plague')).toBeTruthy();
    // El mapa no cambia: no es un cráter.
    expect(p.surface).toBeUndefined();
    world.year += rules.surface.disasters.plague.my * 1e6 + 1;
    expect(inZone().length).toBeGreaterThan(0);
    expect(historyText(p.history.find((h) => h.kind === 'blight')!)).toContain('una plaga vacía');
  });
});

describe('sequía', () => {
  it('el bosque y el pasto de la zona pasan a desierto; el mar no se mueve', () => {
    const { world, star, p } = planetWorld();
    startLife(world, p, star);
    p.life!.stage = 1;
    p.life!.stageYears = 1e12;
    const before = planetSurface(world, rules, p, star);
    const layer = lifeLayer(before, surfaceLifeInput(world, rules, p), rules.surface);
    const green = [...layer.growth.keys()].find((k) => layer.growth[k]! >= 0)!;
    expect(green).toBeDefined();
    const r = strikeSurface(world, rules, p, 'drought', green);
    expect(r.tiles).toBeGreaterThan(0);
    const after = planetSurface(world, rules, p, star);
    expect(after.seaCount).toBe(before.seaCount);
    const desert = SURFACE.biomes.findIndex((b) => b.id === 'desert');
    expect(after.biome[green]).toBe(desert);
    for (const code of Object.values(p.surface ?? {})) expect(code).toBe('desert');
    expect(strikeText('drought', r)).toBe('La sequía seca bosques y pastos');
  });
});

describe('supernova o rayo gamma: el mapa queda marrón y sin plantas', () => {
  it('una catástrofe de scorchKinds arrasa la superficie un tiempo', () => {
    const { world, star, p } = planetWorld();
    startLife(world, p, star);
    p.life!.stage = 1;
    p.life!.stageYears = 1e12;
    expect(surfaceLifeInput(world, rules, p).complex).toBeGreaterThan(0);
    emit(world, { type: 'supernova', id: 999, x: star.x, y: star.y });
    world.year += rules.life.checkYears;
    updateLife(world, rules, rules.life.checkYears);
    expect(scorched(world, p)).toBe(true);
    expect(p.scorchedUntil).toBe(world.year + rules.surface.disasters.scorchMy * 1e6);
    if (p.life) expect(surfaceLifeInput(world, rules, p).complex).toBe(0);
    expect(sceneOf(world, rules, p)!.key).toContain('S');
    world.year = p.scorchedUntil! + 1;
    expect(scorched(world, p)).toBe(false);
  });

  it('el tono marrón tiñe todas las casillas', () => {
    const { world, star, p } = planetWorld();
    const map = planetSurface(world, rules, p, star);
    const layer = lifeLayer(map, surfaceLifeInput(world, rules, p), rules.surface);
    const plain = sceneColors(map, layer, new Map());
    const burnt = sceneColors(map, layer, new Map(), false, undefined, true);
    expect(burnt.every((c, k) => c !== plain[k])).toBe(true);
  });
});

describe('cada desastre tiene radio, evento y texto', () => {
  it('todos', () => {
    for (const [id, d] of Object.entries(SURFACE_DISASTERS)) {
      // Los que alcanzan al planeta entero no tienen radio; los demás, sí.
      if (d.wholePlanet) expect(d.radius(rules), id).toBe(0);
      else expect(d.radius(rules), id).toBeGreaterThan(0);
      // El texto del diario sale del evento que suelta de verdad.
      const { world, p } = planetWorld();
      strikeSurface(world, rules, p, id, 10);
      const e = drainEvents(world).find((x) => x.type === d.event);
      expect(e, id).toBeDefined();
      expect(journalText(e!, rules), id).not.toBe('');
      expect(strikeText(id, { tiles: 0, citiesLost: 0, regressed: [] }), id).not.toBe('');
    }
  });
});

describe('Fogonazo', () => {
  it('la estrella del planeta lanza su fogonazo hasta él, aunque esté lejos', () => {
    const { world, star, p } = planetWorld();
    expect(p.distance).toBeGreaterThan(rules.stars.flare.radiusAU);
    strikeSurface(world, rules, p, 'flare', 10);
    const e = drainEvents(world).find((x) => x.type === 'flare')!;
    expect(e.id).toBe(star.id);
    expect(e.planetId).toBe(p.id);
    expect(e.radiusAU).toBe(p.distance);
    expect(e.god).toBe(true);
    expect(p.history?.at(-1)?.kind).toBe('flare');
    expect(historyText(p.history!.at(-1)!)).toBe('su estrella le lanza un fogonazo');
    expect(journalText(e, rules)).toContain('fogonazo');
  });

  it('no toca el mapa', () => {
    const { world, p } = planetWorld();
    const r = strikeSurface(world, rules, p, 'flare', 10);
    expect(r.tiles).toBe(0);
    expect(p.surface ?? {}).toEqual({});
  });

  it('es el fogonazo de verdad: la vida temprana lo sufre', () => {
    const { world, star, p } = planetWorld();
    startLife(world, p, star);
    drainEvents(world);
    strikeSurface(world, rules, p, 'flare', 10);
    updateLife(world, rules, 1);
    expect(p.lastCatastrophe).not.toBeNull();
  });

  it('un fogonazo natural sigue llegando solo hasta stars.flare.radiusAU', () => {
    const { world, star, p } = planetWorld();
    startLife(world, p, star);
    drainEvents(world);
    emit(world, { type: 'flare', id: star.id, x: star.x, y: star.y });
    updateLife(world, rules, 1);
    expect(p.lastCatastrophe).toBeNull();
  });

  it('a una civilización le llega: civ_struck, que da el logro Bajo el fogonazo', () => {
    const { world, p, civ } = civWorld();
    strikeSurface(world, rules, p, 'flare', 10);
    updateLife(world, rules, 1);
    const hit = drainEvents(world).find((x) => x.type === 'civ_struck')!;
    expect(hit).toMatchObject({ id: p.id, civId: civ.id, cause: 'flare' });
    const defs = achievementsJson as unknown as Array<{ id: string; when: EventCondition }>;
    const def = defs.find((d) => d.id === 'bajo_el_fogonazo')!;
    expect(matchesEvent(def.when, hit)).toBe(true);
  });
});

describe('los desastres se ganan con logros', () => {
  it('cada botón de desastre pide una recompensa que da un logro', () => {
    const defs = achievementsJson as Array<{ id: string; unlocks: string[] }>;
    const by = (reward: string) => defs.find((d) => d.unlocks.includes(reward))?.id;
    const disasters = SURFACE_BUTTONS.filter((b) => b.disaster);
    expect(disasters.length).toBe(Object.keys(SURFACE_DISASTERS).length);
    for (const b of disasters) {
      expect(b.requires, b.id).toBeDefined();
      expect(by(b.requires!), b.id).toBeDefined();
    }
    expect(by('power:meteor')).toBe('cinturon');
    expect(by('power:surface_plague')).toBe('chimeneas');
    expect(by('power:drought')).toBe('jardin');
    expect(by('power:flare')).toBe('bajo_el_fogonazo');
  });
});
