// Varias civilizaciones en un mismo planeta: nacen a la vez, se ponen a mano con Tribu o llegan
// asentándose en un planeta ocupado; tras convivir resuelven el territorio según su personalidad.
import { describe, expect, it } from 'vitest';
import { journalText } from '../src/journal/text';
import { rules, type Rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { lifeYears, stageIndex } from '../src/rules/life';
import type { SurfaceMap } from '../src/rules/surface';
import { lifeLayer, tileDistance } from '../src/rules/surfaceLife';
import { diaryTarget } from '../src/render/screens/diaryTarget';
import { colonyNotice } from '../src/render/ui/lifeNotices';
import { historyText } from '../src/render/ui/planetHistory';
import type { Body } from '../src/sim/bodies';
import { createCiv, findCiv, planetCivIds, type Civ } from '../src/sim/civ';
import type { SimEvent } from '../src/sim/events';
import { updateExpansion } from '../src/sim/expansion';
import { startLife } from '../src/sim/life';
import { placeLife } from '../src/sim/placeLife';
import { formPlanets, type Planet } from '../src/sim/planets';
import { bornTogether, meetPlanetmates, settle, sharePlanet } from '../src/sim/sharedPlanets';
import { planetSurface, surfaceLifeInput } from '../src/sim/surface';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

const CHNOPS = [1, 6, 7, 8, 15, 16];

function shared(change: (r: Rules['life']['sharedPlanet']) => void = () => {}): Rules {
  const r = structuredClone(rules);
  r.life.collapseChance = 0;
  r.life.atomSelfDestruct = 0;
  change(r.life.sharedPlanet);
  return r;
}

function star(world: World, x = 40): Body {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  return addStar(world, { mass: 1, x, y: 30, composition: c }, rules);
}

/** Un planeta oceánico con vida compleja, listo para civilizaciones. */
function setup(seed = 9): { world: World; host: Body; p: Planet; map: SurfaceMap } {
  const world = createWorld(rules, seed);
  const host = star(world);
  const p = formPlanets(world, rules, host, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [...CHNOPS];
  startLife(world, p, host);
  p.life!.stage = stageIndex('complex', rules);
  drainEvents(world);
  return { world, host, p, map: planetSurface(world, rules, p, host) };
}

/** Casillas de tierra separadas entre sí. */
function landTiles(map: SurfaceMap, n: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < map.rel.length && out.length < n; k++) {
    if (map.rel[k]! < 0) continue;
    if (out.every((t) => tileDistance(t, k, map.cols) > 20)) out.push(k);
  }
  return out;
}

/** Dos civilizaciones en el mismo planeta: la que manda y otra que se le une. */
function twoOnPlanet(r: Rules) {
  const s = setup();
  const a = createCiv(s.world, r, s.p, s.host)!;
  const b = createCiv(s.world, r, s.p, s.host, { tile: null })!;
  drainEvents(s.world);
  return { ...s, a, b };
}

const find = (events: SimEvent[], type: string) => events.find((e) => e.type === type);

describe('nacen a la vez', () => {
  it('con birthChance segura nacen de 1 a extraMax más, cada una con su pueblo', () => {
    const r = shared((x) => {
      x.birthChance = 1;
      x.extraMax = 2;
    });
    const { world, host, p } = setup();
    const first = createCiv(world, r, p, host)!;
    const seed = world.rng.seed;
    const extra = bornTogether(world, r, p, host);
    // Su azar es propio: no mueve el del mundo.
    expect(world.rng.seed).toBe(seed);
    expect(extra.length).toBeGreaterThanOrEqual(1);
    expect(extra.length).toBeLessThanOrEqual(2);
    expect(p.life!.civId).toBe(first.id);
    expect(planetCivIds(p)).toEqual([first.id, ...extra.map((c) => c.id)]);
    // La que manda va primero, sin casilla: su capital no se mueve.
    expect(p.life!.peoples![0]).toMatchObject({ civId: first.id, tile: null });
    const born = drainEvents(world).filter((e) => e.type === 'civ_born');
    expect(born).toHaveLength(1 + extra.length);
    expect(born.slice(1).every((e) => e.neighbors === true)).toBe(true);
    // Cada una con su nombre y una personalidad de la tabla.
    const all = [first, ...extra];
    expect(new Set(all.map((c) => c.name)).size).toBe(all.length);
    for (const c of all) expect(rules.life.personalities.map((k) => k.id)).toContain(c.personality);
  });

  it('con birthChance 0 nace una sola', () => {
    const r = shared((x) => (x.birthChance = 0));
    const { world, host, p } = setup();
    createCiv(world, r, p, host);
    expect(bornTogether(world, r, p, host)).toEqual([]);
    expect(planetCivIds(p)).toHaveLength(1);
  });

  it('en la superficie, cada pueblo tiene su capital y las capitales quedan separadas', () => {
    const r = shared();
    const { world, p, map, a, b } = twoOnPlanet(r);
    world.year += 1e6;
    const layer = lifeLayer(map, surfaceLifeInput(world, r, p), r.surface);
    const capitals = layer.cities.filter((c) => c.capital);
    expect(capitals.map((c) => c.civId).sort()).toEqual([a.id, b.id].sort());
    expect(tileDistance(capitals[0]!.tile, capitals[1]!.tile, map.cols)).toBeGreaterThanOrEqual(
      r.surface.life.capitalSpacing,
    );
  });
});

describe('Tribu: todas las que se quiera', () => {
  it('en un planeta con civilización, cada tribu es una civilización más con su capital', () => {
    const { world, p, map } = setup();
    const [k1, k2, k3] = landTiles(map, 3);
    expect(k3).toBeDefined();
    expect(placeLife(world, rules, p, map, 'tribe', k1!).outcome).toBe('ok');
    const first = p.life!.civId;
    expect(placeLife(world, rules, p, map, 'tribe', k2!).outcome).toBe('ok');
    expect(placeLife(world, rules, p, map, 'tribe', k3!).outcome).toBe('ok');
    // Manda la primera; las otras viven junto a ella.
    expect(p.life!.civId).toBe(first);
    expect(planetCivIds(p)).toHaveLength(3);
    expect(p.life!.peoples!.map((pp) => pp.tile)).toEqual([k1, k2, k3]);
    // Una capital por casilla.
    expect(placeLife(world, rules, p, map, 'tribe', k2!).outcome).toBe('has_life');
    const layer = lifeLayer(map, surfaceLifeInput(world, rules, p), rules.surface);
    expect(layer.cities.filter((c) => c.capital).map((c) => c.tile)).toEqual([k1, k2, k3]);
  });
});

describe('resolver el territorio', () => {
  it('antes de meetAfterMy conviven sin más', () => {
    const r = shared();
    const { world, a, b } = twoOnPlanet(r);
    world.year += lifeYears(r.life.sharedPlanet.meetAfterMy, r) / 2;
    meetPlanetmates(world, r);
    expect(drainEvents(world)).toEqual([]);
    expect(a.met).not.toContain(b.id);
  });

  it('con alianza segura se alían y siguen compartiendo el planeta', () => {
    const r = shared();
    r.life.war.allianceChance = 1;
    const { world, p, a, b } = twoOnPlanet(r);
    world.year += lifeYears(r.life.sharedPlanet.meetAfterMy, r);
    meetPlanetmates(world, r);
    const events = drainEvents(world);
    const e = find(events, 'alliance')!;
    expect(e).toMatchObject({ onPlanet: true, planetId: p.id });
    expect(a.allies).toContain(b.id);
    expect(planetCivIds(p)).toEqual([a.id, b.id]);
    expect(journalText(e, r, world)).toMatch(/^Alianza entre .+ y .+: comparten /);
    // Ya aliadas, no vuelven a resolverlo.
    world.year += lifeYears(r.life.sharedPlanet.meetAfterMy, r);
    meetPlanetmates(world, r);
    expect(drainEvents(world)).toEqual([]);
  });

  it('sin alianza posible pelean por el planeta: la perdedora lo deja y desaparece', () => {
    const r = shared();
    r.life.war.allianceChance = 0;
    r.life.personalities = r.life.personalities.map((k) => ({ ...k, alliance: 0 }));
    const { world, p, a, b } = twoOnPlanet(r);
    world.year += lifeYears(r.life.sharedPlanet.meetAfterMy, r);
    meetPlanetmates(world, r);
    const events = drainEvents(world);
    const w = find(events, 'war')!;
    expect(w).toMatchObject({ kind: 'neighbors', onPlanet: true, planetId: p.id });
    const winner = findCiv(world, Number(w.winnerId))!;
    const loser = Number(w.loserId);
    expect([a.id, b.id]).toContain(winner.id);
    expect(find(events, 'civ_died')).toMatchObject({ id: loser, cause: 'war' });
    // Sus pueblos pasan a la ganadora, que manda en el planeta.
    expect(planetCivIds(p)).toEqual([winner.id]);
    expect(p.life!.civId).toBe(winner.id);
    expect(journalText(w, r, world)).toMatch(/^Guerra en .+: .+ vence a .+ y se queda el planeta$/);
    expect(diaryTarget(world, w)).toMatchObject({ kind: 'planet', planetId: p.id });
    expect(p.history.some((h) => h.kind === 'conquered')).toBe(true);
  });

  it('la personalidad decide: dos pacíficas se alían más que dos expansivas', () => {
    const outcome = (personality: string, seed: number) => {
      const r = shared();
      const s = setup(seed);
      const a = createCiv(s.world, r, s.p, s.host)!;
      const b = createCiv(s.world, r, s.p, s.host, { tile: null })!;
      a.personality = personality;
      b.personality = personality;
      drainEvents(s.world);
      s.world.year += lifeYears(r.life.sharedPlanet.meetAfterMy, r);
      meetPlanetmates(s.world, r);
      return drainEvents(s.world).some((e) => e.type === 'alliance');
    };
    const seeds = Array.from({ length: 40 }, (_, i) => i + 1);
    const peaceful = seeds.filter((s) => outcome('peaceful', s)).length;
    const expansive = seeds.filter((s) => outcome('expansive', s)).length;
    expect(peaceful).toBeGreaterThan(expansive);
  });

  it('las vecinas del mismo planeta no se pelean por el sistema al detectarse', () => {
    const r = shared();
    const { world, a, b } = twoOnPlanet(r);
    a.stage = b.stage = stageIndex('electronic', r);
    a.stageYears = b.stageYears = -1e12;
    updateExpansion(world, r, 1e4);
    expect(drainEvents(world).some((e) => e.type === 'war' || e.type === 'alliance')).toBe(false);
    expect(sharePlanet(world, a, b)).toBe(true);
  });
});

describe('asentarse en un planeta ocupado', () => {
  /** Sale la nave (sim/ships.ts) y se espera a que llegue. */
  function sailAndArrive(world: World, r: Rules): void {
    updateExpansion(world, r, 1e4);
    expect(world.ships).toHaveLength(1);
    world.year = world.ships[0]!.arriveYear;
    updateExpansion(world, r, 1e4);
  }

  function claimer(r: Rules): { world: World; p: Planet; owner: Civ; settler: Civ } {
    const { world, host, p } = setup();
    const owner = createCiv(world, r, p, host)!;
    const far = star(world, 48);
    const q = formPlanets(world, rules, far, 1)[0]!;
    startLife(world, q, far);
    const settler = createCiv(world, r, q, far)!;
    settler.stage = stageIndex('interstellar', r);
    settler.stageYears = -1e12;
    settler.claimYears = 1e15;
    drainEvents(world);
    return { world, p, owner, settler };
  }

  it('con settleChance segura se asienta junto a la dueña en vez de pelear', () => {
    const r = shared((x) => (x.settleChance = 1));
    const { world, p, owner, settler } = claimer(r);
    sailAndArrive(world, r);
    const events = drainEvents(world);
    expect(find(events, 'war')).toBeUndefined();
    const e = find(events, 'civ_claimed')!;
    expect(e).toMatchObject({ how: 'settled', planetId: p.id, civId: settler.id });
    expect(planetCivIds(p)).toEqual([owner.id, settler.id]);
    expect(p.life!.civId).toBe(owner.id);
    expect(settler.systems).toContain(p.hostId);
    expect(journalText(e, r, world)).toContain('donde ya vive otra civilización');
    expect(historyText(p.history.at(-1)!)).toBe(`se asientan colonos de ${settler.name}`);
    expect(colonyNotice(world, e)).toContain(`${settler.name} del sistema`);
    expect(colonyNotice(world, e)).toContain('se ha asentado en el planeta');
  });

  it('con settleChance 0, como antes, es la guerra', () => {
    const r = shared((x) => (x.settleChance = 0));
    const { world } = claimer(r);
    sailAndArrive(world, r);
    expect(find(drainEvents(world), 'war')).toMatchObject({ kind: 'interstellar' });
  });

  it('settle a mano también apunta al pueblo nuevo sin casilla', () => {
    const r = shared();
    const { world, p, settler } = claimer(r);
    settle(
      world,
      settler,
      p,
      world.bodies.find((b) => b.id === p.hostId)!,
    );
    expect(p.life!.peoples!.at(-1)).toMatchObject({ civId: settler.id, tile: null });
  });
});
