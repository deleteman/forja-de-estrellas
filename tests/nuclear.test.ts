// Autodestrucción en la era del Átomo: guerra nuclear. Las ciudades quedan como cráteres, el
// planeta radiactivo e inhabitable durante life.falloutMy y solo sobreviven los microbios. Se ve
// en la superficie (explosiones, cráteres que brillan) y en la vista de sistema.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import type { Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { SURFACE } from '../src/rules/surface';
import { stageIndex } from '../src/rules/life';
import { PlanetAlarms } from '../src/render/planetAlarms';
import { SurfaceFx } from '../src/render/surfaceFx';
import { sceneOf } from '../src/render/surfaceScene';
import { historyText, isCatastrophe, unfitText } from '../src/render/ui/planetHistory';
import type { Body } from '../src/sim/bodies';
import { advanceCiv, createCiv, findCiv, type Civ } from '../src/sim/civ';
import { isHabitable } from '../src/sim/expansion';
import { startLife, updateLife } from '../src/sim/life';
import { seedCheck, seedLife } from '../src/sim/lifePowers';
import { CRATER, cityTiles, nuclearWar } from '../src/sim/nuclear';
import { formPlanets, inFallout, planetName, type Planet } from '../src/sim/planets';
import { journalText } from '../src/journal/text';
import { nuclearNotice } from '../src/render/ui/lifeNotices';
import { planetSurface } from '../src/sim/surface';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];

function civWorld(seed = 4): { world: World; star: Body; p: Planet; civ: Civ } {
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
  startLife(world, p, star);
  const civ = createCiv(world, rules, p, star)!;
  civ.stage = stageIndex('electronic', rules);
  p.life!.stage = civ.stage;
  civ.stageYears = 1e9;
  drainEvents(world);
  return { world, star, p, civ };
}

function calm(change: (r: Rules) => void = () => {}): Rules {
  const r = structuredClone(rules);
  r.life.collapseChance = 0;
  r.life.atomSelfDestruct = 0;
  r.stars.flare.everyMyMin = 1e12;
  r.stars.flare.everyMyMax = 1e12;
  change(r);
  return r;
}

function pass(world: World, r: Rules, my: number, chunkMy = 10): void {
  for (let t = 0; t < my; t += chunkMy) {
    world.year += chunkMy * 1e6;
    updateLife(world, r, chunkMy * 1e6);
    drainEvents(world);
  }
}

describe('guerra nuclear', () => {
  it('las ciudades quedan como cráteres, el planeta radiactivo y solo quedan microbios', () => {
    const { world, star, p, civ } = civWorld();
    const cities = cityTiles(world, rules, p, civ.id);
    expect(cities.length).toBeGreaterThan(1);
    nuclearWar(world, rules, civ);
    expect(findCiv(world, civ.id)).toBeUndefined();
    expect(p.life?.stage).toBe(0);
    expect(p.fallout).toBe(world.year + rules.life.falloutMy * 1e6);
    expect(inFallout(world, p)).toBe(true);
    const map = planetSurface(world, rules, p, star);
    const crater = SURFACE.biomes.findIndex((b) => b.id === CRATER);
    for (const k of cities) expect(map.biome[k], String(k)).toBe(crater);
    // Los cráteres son tierra: el mar no cambia.
    for (const code of Object.values(p.surface ?? {})) expect(code).toBe(CRATER);
    const events = drainEvents(world);
    expect(events.find((e) => e.type === 'nuclear_war')).toMatchObject({
      id: p.id,
      cities: cities.length,
    });
    expect(events.find((e) => e.type === 'civ_died')).toMatchObject({ cause: 'self_destruct' });
    const entry = p.history.find((h) => h.kind === 'nuclear')!;
    expect(historyText(entry)).toBe(
      `${civ.name} desata una guerra nuclear: ${cities.length} ciudades arrasadas, queda radiactivo`,
    );
    // Las entradas viejas, sin quién, siguen leyéndose.
    expect(historyText({ ...entry, who: undefined })).toBe(
      `guerra nuclear: ${cities.length} ciudades arrasadas, queda radiactivo`,
    );
    expect(isCatastrophe(entry)).toBe(true);
  });

  it('llegar a la era del Átomo con mala suerte la provoca', () => {
    const { world, p, civ } = civWorld();
    const r = calm((x) => (x.life.atomSelfDestruct = 1));
    expect(advanceCiv(world, r, civ, 'bless')).toBe(true);
    expect(findCiv(world, civ.id)).toBeUndefined();
    expect(p.fallout).toBeDefined();
  });

  it('mientras dura la radiación: la vida no avanza, no aparece, no se siembra ni se coloniza', () => {
    const { world, star, p, civ } = civWorld();
    nuclearWar(world, rules, civ);
    const r = calm();
    // Los microbios ya llevan su tiempo cumplido: sin radiación pasarían a vida compleja.
    p.life!.stageYears = 1e12;
    pass(world, r, 50);
    expect(inFallout(world, p)).toBe(true);
    expect(p.life?.stage).toBe(0);
    expect(isHabitable(world, p, star, rules)).toBe(false);

    const fresh = civWorld(5);
    nuclearWar(fresh.world, rules, fresh.civ);
    fresh.p.life = null;
    expect(seedCheck(fresh.world, rules, fresh.p)?.clean).toBe(false);
    expect(unfitText(seedCheck(fresh.world, rules, fresh.p)!)).toBe(
      'la radiación lo hace inhabitable',
    );
    expect(seedLife(fresh.world, rules, fresh.p)).toBe('died');
    pass(fresh.world, r, rules.life.falloutMy / 2);
    expect(fresh.p.life).toBeNull();
    expect(fresh.p.stableYears).toBe(0);
  });

  it('la radiación se disipa a los falloutMy, queda escrito y la vida puede seguir', () => {
    const { world, p, civ } = civWorld();
    nuclearWar(world, rules, civ);
    pass(world, calm(), rules.life.falloutMy + 20);
    expect(p.fallout).toBeUndefined();
    expect(inFallout(world, p)).toBe(false);
    const end = p.history.find((h) => h.kind === 'fallout_end')!;
    expect(historyText(end)).toBe('la radiación se disipa');
  });
});

describe('guerra nuclear con otra civilización en el planeta', () => {
  /** Dos civilizaciones en el mismo planeta: la que se autodestruye y la vecina. */
  function twoCivs(stage = 'space') {
    const w = civWorld();
    const other = createCiv(w.world, rules, w.p, w.star, { tile: null })!;
    other.stage = stageIndex(stage, rules);
    drainEvents(w.world);
    return { ...w, other };
  }

  it('la vecina sobrevive, queda al mando y baja una etapa', () => {
    const { world, p, civ, other } = twoCivs('space');
    nuclearWar(world, rules, civ);
    expect(findCiv(world, civ.id)).toBeUndefined();
    expect(findCiv(world, other.id)).toBe(other);
    expect(p.life!.civId).toBe(other.id);
    expect(other.stage).toBe(stageIndex('space', rules) - 1);
    expect(p.life!.stage).toBe(other.stage);
    expect(inFallout(world, p)).toBe(true);
  });

  it('la historia dice quién la hizo, quién sobrevive y que la hunde', () => {
    const { world, p, civ, other } = twoCivs('space');
    nuclearWar(world, rules, civ);
    const texts = p.history.map((h) => historyText(h));
    expect(texts).toContain(`desaparece ${civ.name}: se autodestruye`);
    expect(texts).toContain(
      `${other.name} sobrevive a la guerra nuclear de ${civ.name} y queda al mando`,
    );
    const stage = rules.life.stages[other.stage]!.label.toLowerCase();
    expect(texts).toContain(`la guerra nuclear la hunde: vuelve a ${stage}`);
  });

  it('el diario y el aviso lo cuentan', () => {
    const { world, p, civ, other } = twoCivs('space');
    nuclearWar(world, rules, civ);
    const events = drainEvents(world);
    const war = events.find((e) => e.type === 'nuclear_war')!;
    const survived = events.find((e) => e.type === 'nuclear_survived')!;
    const down = events.find((e) => e.type === 'civ_stage' && e.cause === 'nuclear')!;
    const name = planetName(p);
    expect(journalText(war, rules, world)).toBe(
      `${civ.name} desata una guerra nuclear en ${name}: ${war.cities} ciudades arrasadas`,
    );
    expect(journalText(survived, rules, world)).toBe(
      `${other.name} sobrevive a la guerra nuclear de ${civ.name} y queda al mando de ${name}`,
    );
    const label = rules.life.stages[other.stage]!.label;
    expect(journalText(down, rules, world)).toBe(
      `La guerra nuclear hunde a ${other.name}: vuelve a ${label}`,
    );
    expect(nuclearNotice(war, rules)).toBe(`${civ.name} desata una guerra nuclear en ${name}`);
    expect(nuclearNotice(survived, rules)).toBe(
      `${other.name} sobrevive a la guerra nuclear de ${civ.name} en ${name}, pero vuelve a ${label.toLowerCase()}`,
    );
  });

  it('una vecina en Tribus no puede bajar más: sobrevive igual y el aviso no dice que vuelva', () => {
    const { world, civ, other } = twoCivs('tribes');
    nuclearWar(world, rules, civ);
    expect(other.stage).toBe(stageIndex('tribes', rules));
    const survived = drainEvents(world).find((e) => e.type === 'nuclear_survived')!;
    expect(survived.regressed).toBe(false);
    expect(nuclearNotice(survived, rules)).toMatch(/y queda al mando$/);
  });

  it('sin vecinas, como siempre: solo quedan microbios y nadie sobrevive', () => {
    const { world, p, civ } = civWorld();
    nuclearWar(world, rules, civ);
    expect(p.life!.stage).toBe(0);
    expect(drainEvents(world).some((e) => e.type === 'nuclear_survived')).toBe(false);
  });
});

describe('guerra nuclear: lo que se ve', () => {
  it('la superficie radiactiva cambia de tono, y explota una bomba por ciudad', () => {
    const { world, p, civ } = civWorld();
    const before = sceneOf(world, rules, p)!;
    expect(before.fallout).toBe(false);
    const fx = new SurfaceFx();
    fx.observe(p, before, 0);
    nuclearWar(world, rules, civ);
    const after = sceneOf(world, rules, p)!;
    expect(after.fallout).toBe(true);
    expect(after.colors).not.toEqual(before.colors);
    fx.observe(p, after, 1);
    expect(fx.shake(2)).not.toEqual([0, 0]);
    const fills: string[] = [];
    fx.drawBlasts(fakeCtx(fills), frameFor(after.map.cols), 1.3);
    expect(fills).toContain('#fff0a0');
  });

  it('en la vista de sistema, explosiones sobre el planeta', () => {
    const { world, p, civ } = civWorld();
    const alarms = new PlanetAlarms();
    alarms.observe([p], 0);
    nuclearWar(world, rules, civ);
    alarms.observe([p], 1);
    expect(alarms.nuke(p.id, 1.2)).not.toBeNull();
    const fills: string[] = [];
    alarms.drawNuke(fakeCtx(fills), 100, 100, 2, 0.05);
    expect(fills).toContain('#ffffff');
  });
});

function frameFor(cols: number) {
  return { top: 0, cell: 4, cols, scroll: 0, mapW: cols * 4 };
}

function fakeCtx(fills: string[] = []): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = { fillStyle: '', globalAlpha: 1 };
  return new Proxy(state, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'fillRect') return () => fills.push(String(t.fillStyle));
      return () => undefined;
    },
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
}
