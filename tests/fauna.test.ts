// Animales de cerca (fase 11, hito 7): especies de data/fauna.json por bioma y etapa, grupos con
// semilla (con depredadores cerca y rebaños junto a los pueblos), la máquina de estados (pastar,
// huir, cazar, migrar, con su pueblo) a saltos y lo que se dibuja. Números de rules.surface.fauna.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import {
  domesticates,
  FAUNA,
  glides,
  groupSize,
  inStage,
  livingBiomes,
  migrationShift,
  predatorFor,
  sleepsNow,
  speciesFor,
  type GroupKind,
  type Medium,
  type SpeciesDef,
} from '../src/rules/fauna';
import { SURFACE, type SurfaceMap } from '../src/rules/surface';
import { surfaceDecor } from '../src/rules/surfaceDecor';
import { STAGE_LOOKS, type LifeLayer } from '../src/rules/surfaceLife';
import { hopCycle } from '../src/rules/hop';
import { faunaGroups, type GroupsInput } from '../src/sim/fauna/groups';
import { Wildlife, type Animal, type FaunaGroup } from '../src/sim/fauna/wildlife';
import { faunaShape } from '../src/render/surface/faunaLook';
import { deliverScares } from '../src/sim/fauna/scares';
import { ReactionFeed } from '../src/sim/people/reactionFeed';
import { createWorld } from '../src/sim/world';
import type { Planet } from '../src/sim/planets';
import {
  animalAt,
  animalMark,
  animalNear,
  fauna,
  faunaDot,
  faunaFrame,
  stateLabel,
} from '../src/render/surface/fauna';
import type { SurfaceScene } from '../src/render/surfaceScene';
import type { DrawEnv } from '../src/render/surface/types';

const F = rules.surface.fauna;
const STAGES = rules.life.stages.map((s) => s.id);
const st = (id: string) => STAGES.indexOf(id);
const sp = (id: string) => FAUNA.species.find((s) => s.id === id)!;
const B = (id: string) => SURFACE.biomes.findIndex((b) => b.id === id);
const SUB = rules.surface.settlement.sub;

const where = (kind: GroupKind, biome: string, stage = 'complex', tame = false) => ({
  kind,
  biome,
  stage: st(stage),
  stageIds: STAGES,
  tame,
});

describe('especies por bioma y etapa (data/fauna.json)', () => {
  it('cada bioma con vida tiene su fauna', () => {
    const living = livingBiomes();
    expect(living.map((b) => b.id)).toEqual(
      expect.arrayContaining(['grass', 'forest', 'desert', 'snow', 'sea', 'deep_sea']),
    );
    for (const b of living) {
      const kinds: GroupKind[] = b.sea ? ['school', 'pod'] : ['herd'];
      const found = kinds.some((k) => speciesFor(where(k, b.id), 0.5) !== null);
      expect(found, `${b.id} sin fauna`).toBe(true);
      // En tierra, también algo que domesticar junto a los pueblos.
      if (!b.sea) expect(speciesFor(where('herd', b.id, 'tribes', true), 0.5), b.id).not.toBeNull();
    }
    // Ni volcanes, ni cráteres, ni los biomas de los planetas raros.
    for (const id of ['volcano', 'crater', 'lava', 'regolith']) {
      expect(living.some((b) => b.id === id)).toBe(false);
    }
  });

  it('cada especie lleva sus datos y un dibujo que se distingue por la forma', () => {
    const ids = new Set<string>();
    const shapes = new Set<string>();
    for (const s of FAUNA.species) {
      expect(ids.has(s.id)).toBe(false);
      ids.add(s.id);
      expect(STAGES).toContain(s.from);
      if (s.until) expect(st(s.until)).toBeGreaterThan(st(s.from));
      for (const b of s.biomes) expect(B(b), `${s.id}: ${b}`).toBeGreaterThanOrEqual(0);
      for (const p of s.prey ?? [])
        expect(ids.has(p) || FAUNA.species.some((o) => o.id === p)).toBe(true);
      // La silueta (sin colores) no se repite: dos especies no son la misma con otro tinte.
      const silhouette = s.pixels.map((r) => r.replace(/[^.]/g, 'x')).join('/');
      expect(shapes.has(silhouette), s.id).toBe(false);
      shapes.add(silhouette);
      for (const ch of s.pixels.join('').replace(/\./g, ''))
        expect(s.colors[ch], `${s.id}: ${ch}`).toBeDefined();
      expect(FAUNA.states).toHaveProperty('graze');
    }
  });

  it('la etapa manda: el Coloso sale con la vida compleja y ya no desde Metales', () => {
    const coloso = sp('coloso');
    expect(inStage(coloso, st('complex'), STAGES)).toBe(true);
    expect(inStage(coloso, st('tribes'), STAGES)).toBe(true);
    expect(inStage(coloso, st('metals'), STAGES)).toBe(false);
    // En el pasto, con Metales ya solo salen otros.
    for (let r = 0; r < 1; r += 0.05) {
      expect(speciesFor(where('herd', 'grass', 'metals'), r)?.id).not.toBe('coloso');
    }
    // Los domesticados no salen antes de Tribus ni en los grupos salvajes.
    expect(speciesFor(where('herd', 'grass', 'complex', true), 0.5)).toBeNull();
    for (let r = 0; r < 1; r += 0.05)
      expect(speciesFor(where('herd', 'grass'), r)?.tame).not.toBe(true);
  });

  it('el depredador de una manada es uno que la caza, y en su bioma', () => {
    const p = predatorFor(
      sp('lanudo'),
      { biome: 'snow', stage: st('complex'), stageIds: STAGES },
      0.3,
    );
    expect(p?.prey).toContain('lanudo');
    expect(
      predatorFor(sp('pacedor'), { biome: 'snow', stage: st('complex'), stageIds: STAGES }, 0.3),
    ).toBeNull();
  });

  it('el tamaño del grupo está en su `count`', () => {
    const s = sp('pacedor');
    for (let r = 0; r < 1; r += 0.01) {
      const n = groupSize(s, r);
      expect(n).toBeGreaterThanOrEqual(s.count[0]);
      expect(n).toBeLessThanOrEqual(s.count[1]);
    }
  });

  it('domestican desde life.abilities.domesticate', () => {
    const from = st(rules.life.abilities.domesticate);
    expect(from).toBeGreaterThanOrEqual(0);
    expect(domesticates(from, STAGES, rules.life.abilities)).toBe(true);
    expect(domesticates(from - 1, STAGES, rules.life.abilities)).toBe(false);
  });
});

describe('migración con las estaciones', () => {
  const season = rules.surface.weather.seasonSeconds;
  it('en el invierno de su hemisferio bajan hacia el ecuador hasta migrateTiles; en verano no', () => {
    // seasonShiftK: el norte se enfría en el primer cuarto de la estación.
    const northWinter = season / 4;
    const north = migrationShift(northWinter, true, rules.surface, F);
    expect(north).toBe(F.migrateTiles);
    expect(migrationShift(northWinter, false, rules.surface, F)).toBe(0);
    expect(migrationShift((season * 3) / 4, false, rules.surface, F)).toBe(-F.migrateTiles);
    expect(migrationShift((season * 3) / 4, true, rules.surface, F)).toBe(0);
  });
});

// Un mundo de prueba de 24 × 16 casillas: mar a la izquierda (columnas < 6), tierra el resto.
const COLS = 24;
const ROWS = 16;
const seaAt = (k: number) => k % COLS < 6;
const walkable = (k: number, on: Medium) =>
  on === 'air' ? true : on === 'water' ? seaAt(k) : !seaAt(k);

function wildlife(): Wildlife {
  return new Wildlife({
    cols: COLS,
    rows: ROWS,
    sub: SUB,
    seed: 7,
    planetId: 3,
    fauna: F,
    hop: rules.surface.hop,
    surface: rules.surface,
    walkable,
  });
}

function group(species: SpeciesDef, tile: number, extra: Partial<FaunaGroup> = {}): FaunaGroup {
  return {
    key: `herd:${tile}`,
    kind: species.group,
    tile,
    species,
    size: 1,
    predator: null,
    predators: 0,
    lair: tile,
    tame: false,
    ...extra,
  };
}

const at = (i: number, j: number) => j * COLS + i;
const dt = 1 / F.tickHz;

describe('la máquina de estados de los animales', () => {
  it('un depredador con hambre persigue y la presa huye; al atraparla, su marca y vuelve a nacer', () => {
    const w = wildlife();
    const g = group(sp('pacedor'), at(14, 8), {
      predator: sp('acechador'),
      predators: 1,
      lair: at(16, 8),
    });
    w.setActive([{ group: g, count: 2 }]);
    const prey = () => w.animals.find((a) => a.slot === 0);
    const hunter = w.animals.find((a) => a.slot === 1)!;
    expect(prey()).toBeDefined();
    hunter.hunger = 1;
    let fled = 0;
    let chased = 0;
    let caughtAt: number | null = null;
    for (let t = 0; t < 120 && caughtAt === null; t += dt) {
      const p = prey()!;
      const before = { px: p.x, py: p.y, hx: hunter.x, hy: hunter.y };
      w.step(t, dt);
      if (!w.alive(p)) {
        caughtAt = t;
        break;
      }
      // La presa piensa antes (número 0): huye de donde estaba el depredador.
      if (p.state === 'flee' && p.hop?.start === t) {
        expect(w.dist(p.x, p.y, before.hx, before.hy)).toBeGreaterThan(
          w.dist(before.px, before.py, before.hx, before.hy),
        );
        fled++;
      }
      // El depredador, después: se acerca a donde está ahora la presa.
      if (hunter.state === 'hunt' && hunter.hop?.start === t) {
        expect(w.dist(hunter.x, hunter.y, p.x, p.y)).toBeLessThan(
          w.dist(before.hx, before.hy, p.x, p.y),
        );
        chased++;
      }
    }
    expect(chased).toBeGreaterThan(0);
    expect(fled).toBeGreaterThan(0);
    expect(caughtAt).not.toBeNull();
    expect(hunter.hunger).toBe(0);
    expect(w.marks.length).toBe(1);
    expect(stateLabel(hunter)).toBe(FAUNA.states.hunt);
    // La marca se va y la presa vuelve a nacer (otra generación) a los respawnSeconds.
    const t0 = caughtAt!;
    w.step(t0 + F.markSeconds + 0.01, dt);
    expect(w.marks.length).toBe(0);
    expect(prey()).toBeUndefined();
    w.step(t0 + F.respawnSeconds + 0.01, dt);
    expect(prey()?.gen).toBe(1);
  });

  it('sin hambre, el depredador no caza: espera en su sitio', () => {
    const w = wildlife();
    const g = group(sp('pacedor'), at(14, 8), {
      predator: sp('acechador'),
      predators: 1,
      lair: at(18, 8),
    });
    w.setActive([{ group: g, count: 2 }]);
    const hunter = w.animals.find((a) => a.slot === 1)!;
    hunter.hunger = 0;
    w.step(0, dt);
    expect(hunter.state).not.toBe('hunt');
  });

  it('cada uno se queda en su medio: los peces en el agua, la manada en tierra, las aves donde sea', () => {
    const w = wildlife();
    const fish = group(sp('pez'), at(3, 8), { key: 'school:1', size: 4 });
    const herd = group(sp('pacedor'), at(7, 8), { size: 4 });
    const birds = group(sp('ave'), at(6, 4), { key: 'flock:1', size: 4 });
    w.setActive([
      { group: fish, count: 4 },
      { group: herd, count: 4 },
      { group: birds, count: 4 },
    ]);
    const tileOf = (a: Animal) => Math.floor(a.y / SUB) * COLS + Math.floor(a.x / SUB);
    for (let t = 0; t < 60; t += dt) {
      w.step(t, dt);
      for (const a of w.animals) {
        if (a.x < 0) continue;
        expect(walkable(tileOf(a), a.species.on)).toBe(true);
      }
    }
    // Dos de tierra o agua nunca en la misma subcelda.
    const cells = w.animals
      .filter((a) => a.species.on !== 'air' && a.x >= 0)
      .map((a) => `${a.x},${a.y}`);
    expect(new Set(cells).size).toBe(cells.length);
  });

  it('los peces no nadan sobre la orilla: siempre a fauna.shore casillas de la tierra', () => {
    const w = wildlife();
    // Mar en las columnas 0-5; la 23 (tierra) es vecina de la 0 por la vuelta del mapa.
    w.setActive([{ group: group(sp('pez'), at(5, 8), { key: 'school:2', size: 6 }), count: 6 }]);
    let seen = 0;
    for (let t = 0; t < 60; t += dt) {
      w.step(t, dt);
      for (const a of w.animals) {
        if (a.x < 0) continue;
        const x = (a.x + 0.5) / SUB;
        expect(x).toBeGreaterThanOrEqual(F.shore);
        expect(x).toBeLessThanOrEqual(6 - F.shore);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('en el invierno de su hemisferio, la manada que migra se va hacia el ecuador', () => {
    const w = wildlife();
    // Al norte (fila 2 de 16): en su invierno, su sitio baja migrateTiles filas.
    const g = group(sp('pacedor'), at(14, 2), { size: 3 });
    w.setActive([{ group: g, count: 3 }]);
    const winter = rules.surface.weather.seasonSeconds / 4;
    const a = w.animals[0]!;
    expect(w.home(a, winter)[1]).toBe((2 + F.migrateTiles + 0.5) * SUB);
    // Desde el verano, las de la manada acaban más al sur y la tabla dice «migrando».
    const startY = a.y;
    let migrating = false;
    for (let t = winter - 2; t < winter + 20; t += dt) {
      w.step(t, dt);
      if (a.state === 'migrate') migrating = true;
    }
    expect(migrating).toBe(true);
    expect(a.y).toBeGreaterThan(startY);
    // Los domesticados no migran.
    const tame = group(sp('lanar'), at(14, 2), { key: 'tame:1', tame: true });
    w.setActive([{ group: tame, count: 1 }]);
    expect(w.home(w.animals[0]!, winter)[1]).toBe(2.5 * SUB);
  });

  it('el tope: no hay más animales de los pedidos; los grupos que se van dejan su sitio', () => {
    const w = wildlife();
    const a = group(sp('pacedor'), at(10, 8), { size: 5 });
    const b = group(sp('lanudo'), at(18, 8), { key: 'herd:b', size: 5 });
    w.setActive([
      { group: a, count: 2 },
      { group: b, count: 0 },
    ]);
    expect(w.animals.length).toBe(2);
    w.setActive([{ group: b, count: 3 }]);
    expect(w.animals.length).toBe(3);
    expect(w.animals.every((x) => x.group === b)).toBe(true);
  });

  it('misma semilla, mismos animales y mismos saltos', () => {
    const run = () => {
      const w = wildlife();
      const g = group(sp('pacedor'), at(14, 8), {
        size: 4,
        predator: sp('acechador'),
        predators: 1,
        lair: at(16, 9),
      });
      w.setActive([{ group: g, count: 5 }]);
      for (let t = 0; t < 30; t += dt) w.step(t, dt);
      return w.animals.map((a) => [a.slot, a.gen, a.x, a.y, a.state]);
    };
    expect(run()).toEqual(run());
  });
});

// Una escena de prueba: mar a la izquierda, pasto y desierto, con un pueblo de Tribus.
function testScene(): SurfaceScene {
  const n = COLS * ROWS;
  const rel = new Float32Array(n);
  const biome = new Uint8Array(n);
  const growth = new Int16Array(n).fill(-1);
  for (let k = 0; k < n; k++) {
    const i = k % COLS;
    rel[k] = seaAt(k) ? -0.05 : 0.1;
    biome[k] = seaAt(k) ? B('sea') : i >= 18 ? B('desert') : B('rock');
    if (!seaAt(k) && i < 18) growth[k] = B('grass');
  }
  const map: SurfaceMap = {
    cols: COLS,
    rows: ROWS,
    banded: false,
    rel,
    biome,
    seaCount: 6 * ROWS,
    type: 'ocean',
    tempK: 288,
    water: 0.3,
  };
  const city = { tile: at(12, 8), civId: 1, capital: true };
  const layer: LifeLayer = {
    microbes: new Uint8Array(n),
    growth,
    cities: [city],
    owner: new Int32Array(n),
  };
  const L = { ...rules.surface.life, decorSpacing: 3 };
  const decor = surfaceDecor(
    map,
    layer,
    () => ({ rel: 0, look: STAGE_LOOKS.tribes ?? null }),
    1,
    2,
    L,
    true,
  );
  return {
    key: 'fauna',
    map,
    layer,
    colors: [],
    civs: new Map([[1, { color: '#ff0000', look: STAGE_LOOKS.tribes ?? null, rel: 0 }]]),
    fallout: false,
    decor,
    microbeTiles: [],
  };
}

describe('grupos de un planeta', () => {
  it('las manadas salvajes van a la tierra que no es pasto, con su propio azar', () => {
    const scene = testScene();
    const { decor, layer, map } = scene;
    expect(decor.wild.length).toBeGreaterThan(0);
    for (const k of decor.wild) {
      expect(map.rel[k]).toBeGreaterThanOrEqual(0);
      expect(layer.growth[k]).not.toBe(B('grass'));
      expect(decor.urban[k]).toBe(0);
    }
    // Las de siempre no se mueven por tener estas.
    const none = surfaceDecor(
      map,
      layer,
      () => ({ rel: 0, look: STAGE_LOOKS.tribes ?? null }),
      1,
      2,
      { ...rules.surface.life, decorSpacing: 3, wildHerds: 0 },
      true,
    );
    expect(none.wild).toEqual([]);
    expect(none.herds).toEqual(decor.herds);
  });

  it('cada grupo con la especie de su bioma; junto al pueblo de Tribus, un rebaño domesticado', () => {
    const scene = testScene();
    const input: GroupsInput = {
      cols: COLS,
      rows: ROWS,
      biome: scene.map.biome,
      growth: scene.layer.growth,
      biomes: SURFACE.biomes,
      decor: scene.decor,
      towns: [{ tile: at(12, 8), stage: st('tribes'), radius: 1 }],
      stage: st('tribes'),
      stageIds: STAGES,
      abilities: rules.life.abilities,
      fauna: F,
      seed: 1,
      planetId: 2,
      walkable,
    };
    const groups = faunaGroups(input);
    expect(groups).toEqual(faunaGroups(input));
    for (const g of groups) {
      const b =
        scene.layer.growth[g.tile]! >= 0 ? scene.layer.growth[g.tile]! : scene.map.biome[g.tile]!;
      expect(g.species.biomes, g.key).toContain(SURFACE.biomes[b]!.id);
      if (g.predator) expect(g.predator.prey).toContain(g.species.id);
    }
    const tame = groups.filter((g) => g.tame);
    expect(tame.length).toBe(1);
    expect(tame[0]!.species.tame).toBe(true);
    expect(scene.decor.urban[tame[0]!.tile]).toBe(0);
    // Sin la etapa que domestica, no hay rebaño.
    const early = faunaGroups({
      ...input,
      towns: [{ tile: at(12, 8), stage: st('complex'), radius: 1 }],
    });
    expect(early.some((g) => g.tame)).toBe(false);
  });
});

describe('nadan y vuelan: solo los de tierra saltan', () => {
  const HOP = rules.surface.hop;
  const cycle = hopCycle(HOP);

  /** Un animal de la especie que acaba de salir de (10, 10) hacia (12, 10) en t = 0. */
  function moving(id: string): Animal {
    const s = sp(id);
    return {
      group: group(s, 0),
      slot: 0,
      gen: 0,
      species: s,
      seed: 123,
      x: 12,
      y: 10,
      hop: { fx: 10, fy: 10, start: 0 },
      state: 'graze',
      hunger: 0,
      facing: 1,
      choices: 0,
      pinnedBy: null,
      pounce: null,
      fright: null,
    };
  }

  it('cada medio con su forma de moverse', () => {
    expect(glides(sp('pez'))).toBe(true);
    expect(glides(sp('ballena'))).toBe(true);
    expect(glides(sp('ave'))).toBe(true);
    expect(glides(sp('pacedor'))).toBe(false);
  });

  it('peces y ballenas se deslizan a ritmo constante y ondulan, sin altura ni aplastamiento', () => {
    for (const id of ['pez', 'ballena']) {
      const a = moving(id);
      let lastX = -Infinity;
      let sideways = 0;
      for (let t = 0; t <= cycle; t += cycle / 20) {
        const p = animalAt(a, t, HOP, 1000, F);
        expect(p.lift).toBe(0);
        expect(p.sx).toBe(1);
        expect(p.sy).toBe(1);
        // Avanza siempre (sin quedarse agachado ni en pausa) y ondula de lado sin pasarse de `wave`.
        expect(p.x).toBeGreaterThan(lastX);
        lastX = p.x;
        expect(Math.abs(p.y - 10)).toBeLessThanOrEqual(F.wave + 1e-9);
        sideways = Math.max(sideways, Math.abs(p.y - 10));
      }
      expect(sideways).toBeGreaterThan(0);
      // A mitad de camino va por la mitad (ritmo constante).
      expect(animalAt(a, cycle / 2, HOP, 1000, F).x).toBeCloseTo(11, 5);
      // Quieto también ondula un poco.
      const still = { ...a, hop: null };
      const ys = [0, 0.2, 0.4].map((t) => animalAt(still, t, HOP, 1000, F).y);
      expect(new Set(ys).size).toBeGreaterThan(1);
    }
  });

  it('las aves vuelan a flyHeight y baten las alas sin cambiar su área', () => {
    const a = moving('ave');
    for (let t = 0; t <= cycle; t += cycle / 10) {
      const p = animalAt(a, t, HOP, 1000, F);
      expect(p.lift).toBe(F.flyHeight);
      expect(p.sx * p.sy).toBeCloseTo(1, 9);
      expect(Math.abs(p.sy - 1)).toBeLessThanOrEqual(F.flap + 1e-9);
    }
  });

  it('los de tierra siguen a saltos: a mitad del aire se elevan', () => {
    const a = moving('pacedor');
    const p = animalAt(a, HOP.crouch + HOP.air / 2, HOP, 1000, F);
    expect(p.lift).toBeGreaterThan(0);
    expect(animalAt(a, 0, HOP, 1000, F).x).toBe(10);
  });

  it('los peces casi no paran (glideMove); la manada da saltitos de vez en cuando (grazeHop)', () => {
    const count = (s: SpeciesDef, tile: number) => {
      const w = wildlife();
      w.setActive([{ group: group(s, tile, { key: `x:${tile}`, size: 3 }), count: 3 }]);
      let hops = 0;
      for (let t = 0; t < 40; t += dt) {
        w.step(t, dt);
        for (const a of w.animals) if (a.hop?.start === t) hops++;
      }
      return hops;
    };
    expect(F.glideMove).toBeGreaterThan(F.grazeHop);
    expect(count(sp('pez'), at(3, 8))).toBeGreaterThan(count(sp('pacedor'), at(14, 8)));
  });
});

describe('lo que se ve', () => {
  const frameAt = (cell: number) => ({
    x: 0,
    y: 180 - 8 * cell,
    cw: cell,
    ch: cell,
    scroll: 12 - 320 / cell,
    width: 640,
  });

  function recorder() {
    const fills: string[] = [];
    const ctx = {
      fillStyle: '',
      globalAlpha: 1,
      fillRect() {
        fills.push(String(ctx.fillStyle));
      },
    };
    return { ctx, fills };
  }

  it('de cerca, los grupos a la vista son individuos con su dibujo, y su punto ya no se pinta', () => {
    const scene = testScene();
    const cell = 48;
    const view = faunaFrame({
      scene,
      frame: frameAt(cell),
      rules,
      seed: 1,
      planetId: 2,
      alpha: 1,
      time: 0,
    });
    expect(view.wildlife.animals.length).toBeGreaterThan(0);
    expect(view.wildlife.animals.length).toBeLessThanOrEqual(F.maxAgents);
    const key = [...view.shown][0]!;
    expect(faunaDot(view, key)).toBe(false);
    expect(faunaDot({ ...view, alpha: 0.2 }, key)).toBe(true);
    expect(faunaDot(undefined, key)).toBe(true);
    const { ctx, fills } = recorder();
    const env = { ctx, frame: frameAt(cell), scene, fauna: view } as unknown as DrawEnv;
    fauna.draw!(env);
    const colors = new Set(view.wildlife.animals.map((a) => a.species.outline));
    expect(fills.some((c) => colors.has(c))).toBe(true);
    // Tocar a uno dice qué es y qué hace.
    const a = view.wildlife.animals.find((x) => x.x >= 0)!;
    const found = animalNear(scene, (a.x + 0.5) / SUB, (a.y + 0.5) / SUB, 1);
    expect(found).toBe(a);
    expect(
      fauna.describe!(scene, (a.x + 0.5) / SUB, (a.y + 0.5) / SUB, 0, {
        civName: () => undefined,
        cityName: () => '',
        reach: 1,
      }),
    ).toBe(`${a.species.label} · ${stateLabel(a)}`);
  });

  it('el dibujo lleva su contorno alrededor, un píxel más por cada lado', () => {
    const s = sp('pacedor');
    const shape = faunaShape(s);
    expect(shape.w).toBe(Math.max(...s.pixels.map((r) => r.length)) + 2);
    expect(shape.h).toBe(s.pixels.length + 2);
    const outline = shape.runs.filter((r) => r.color === s.outline);
    expect(outline.length).toBeGreaterThan(0);
    // La primera y la última fila son solo contorno.
    for (const r of shape.runs.filter((r) => r.y === 0 || r.y === shape.h - 1)) {
      expect(r.color).toBe(s.outline);
    }
  });
});

describe('duermen y se asustan', () => {
  it('cada especie de tierra y aire dice cuándo duerme; los que cazan, de día', () => {
    for (const s of FAUNA.species) {
      if (s.on === 'water') continue;
      expect(['night', 'day'], s.id).toContain(s.sleeps);
    }
    for (const s of FAUNA.species.filter((x) => x.prey && x.on === 'land'))
      expect(s.sleeps, s.id).toBe('day');
    expect(sleepsNow(sp('pacedor'), true)).toBe(true);
    expect(sleepsNow(sp('pacedor'), false)).toBe(false);
    expect(sleepsNow(sp('acechador'), false)).toBe(true);
    expect(sleepsNow(sp('pez'), true)).toBe(false);
  });

  it('de noche la manada duerme quieta, con su marca y aplastada; de día pasta', () => {
    const w = wildlife();
    w.setNight(() => true);
    w.setActive([{ group: group(sp('pacedor'), at(14, 8), { size: 3 }), count: 3 }]);
    for (let t = 0; t < 1; t += dt) w.step(t, dt);
    const where = w.animals.map((a) => [a.x, a.y]);
    for (let t = 1; t < 10; t += dt) w.step(t, dt);
    for (const a of w.animals) {
      expect(a.state).toBe('sleep');
      expect(animalMark(a)).toBe('asleep');
      const pose = animalAt(a, 10, rules.surface.hop, w.W, F);
      expect(pose.lift).toBe(0);
      expect(pose.sy).toBeCloseTo(1 - F.restSquash);
      expect(stateLabel(a)).toBe(FAUNA.states.sleep);
    }
    expect(w.animals.map((a) => [a.x, a.y])).toEqual(where);
    w.setNight(() => false);
    w.step(10 + dt, dt);
    for (const a of w.animals) expect(a.state).not.toBe('sleep');
  });

  it('la noche es la de su columna: medio planeta duerme y el otro no', () => {
    const w = wildlife();
    w.setNight((col) => col >= 12);
    w.setActive([
      { group: group(sp('pacedor'), at(8, 8), { key: 'herd:a', size: 2 }), count: 2 },
      { group: group(sp('pacedor'), at(18, 8), { key: 'herd:b', size: 2 }), count: 2 },
    ]);
    w.step(0, dt);
    for (const a of w.animals) expect(a.state === 'sleep').toBe(a.group.key === 'herd:b');
  });

  it('un depredador cerca despierta a la presa; el que caza de noche no duerme de noche', () => {
    const w = wildlife();
    w.setNight(() => true);
    const g = group(sp('pacedor'), at(14, 8), {
      predator: sp('acechador'),
      predators: 1,
      lair: at(14, 8),
    });
    w.setActive([{ group: g, count: 2 }]);
    w.step(0, dt);
    const prey = w.animals.find((a) => a.slot === 0)!;
    const hunter = w.animals.find((a) => a.slot === 1)!;
    expect(hunter.state).not.toBe('sleep');
    expect(prey.state).toBe('flee');
  });

  it('las aves solo se posan a dormir sobre tierra', () => {
    const w = wildlife();
    w.setNight(() => true);
    w.setActive([
      { group: group(sp('ave'), at(14, 8), { key: 'flock:land', size: 1 }), count: 1 },
      { group: group(sp('ave'), at(2, 8), { key: 'flock:sea', size: 1 }), count: 1 },
    ]);
    w.step(0, dt);
    const onLand = w.animals.find((a) => a.group.key === 'flock:land')!;
    const onSea = w.animals.find((a) => a.group.key === 'flock:sea')!;
    expect(onLand.state).toBe('sleep');
    expect(onSea.state).not.toBe('sleep');
    expect(animalAt(onLand, 0, rules.surface.hop, w.W, F).lift).toBe(0);
  });

  it('un volcán los hace huir lejos de su sitio, con su marca; a los de más allá de su alcance, no', () => {
    const w = wildlife();
    w.setNight(() => true);
    const near = group(sp('pacedor'), at(12, 8), { key: 'herd:near', size: 3 });
    const far = group(sp('pacedor'), at(22, 8), { key: 'herd:far', size: 2 });
    w.setActive([
      { group: near, count: 3 },
      { group: far, count: 2 },
    ]);
    w.step(0, dt);
    const volcano = at(9, 8);
    w.scareTile('panic', 20, volcano, 5);
    const vx = 9.5 * SUB;
    const vy = 8.5 * SUB;
    const d0 = new Map(w.animals.map((a) => [a, w.dist(a.x, a.y, vx, vy)]));
    for (let t = dt; t < 6; t += dt) w.step(t, dt);
    for (const a of w.animals) {
      if (a.group === near) {
        expect(a.state).toBe('panic');
        expect(animalMark(a)).toBe('scared');
        expect(w.dist(a.x, a.y, vx, vy)).toBeGreaterThan(d0.get(a)!);
      } else expect(a.state).toBe('sleep');
    }
    // Se les pasa: vuelven a lo suyo.
    w.step(20 + dt, dt);
    for (const a of w.animals) expect(a.state).not.toBe('panic');
  });

  it('con un fogonazo se agazapan quietos (las aves siguen volando)', () => {
    const w = wildlife();
    w.setActive([
      { group: group(sp('pacedor'), at(14, 8), { size: 2 }), count: 2 },
      { group: group(sp('ave'), at(16, 8), { key: 'flock:1', size: 1 }), count: 1 },
    ]);
    w.step(0, dt);
    w.scareTile('cower', 10, null);
    for (let t = dt; t < 1; t += dt) w.step(t, dt);
    const where = w.animals.map((a) => [a.x, a.y]);
    for (let t = 1; t < 5; t += dt) w.step(t, dt);
    expect(w.animals.map((a) => [a.x, a.y])).toEqual(where);
    for (const a of w.animals) {
      expect(a.state).toBe('cower');
      expect(animalMark(a)).toBe('scared');
      const lift = animalAt(a, 5, rules.surface.hop, w.W, F).lift;
      if (a.species.on === 'air') expect(lift).toBeGreaterThan(0);
      else expect(lift).toBe(0);
    }
  });

  it('leen el diario de reacciones: volcán, meteorito y fogonazo de su planeta, y no lo de antes', () => {
    expect(FAUNA.reactions.volcano!.state).toBe('panic');
    expect(FAUNA.reactions.meteor!.state).toBe('panic');
    expect(FAUNA.reactions.flare!.state).toBe('cower');
    const world = createWorld(rules, 1);
    world.planets.push({ id: 3, hostId: 50, distance: 0.1 } as Planet);
    const feed = new ReactionFeed();
    feed.world = world;
    feed.rules = rules;
    feed.onEvent({ type: 'supervolcano', year: 0, id: 3, tile: at(14, 8) });
    const w = wildlife();
    w.setActive([{ group: group(sp('pacedor'), at(14, 8), { size: 2 }), count: 2 }]);
    // Lo de antes de verlos no lo reviven.
    deliverScares(feed, w);
    w.step(0, dt);
    for (const a of w.animals) expect(a.state).not.toBe('panic');
    // Otro planeta: nada.
    feed.onEvent({ type: 'supervolcano', year: 0, id: 4, tile: at(14, 8) });
    deliverScares(feed, w);
    w.step(dt, dt);
    for (const a of w.animals) expect(a.state).not.toBe('panic');
    feed.now = 1;
    feed.onEvent({ type: 'supervolcano', year: 0, id: 3, tile: at(14, 8) });
    deliverScares(feed, w);
    w.step(1, dt);
    for (const a of w.animals) expect(a.state).toBe('panic');
    // El fogonazo de su estrella.
    const w2 = wildlife();
    w2.setActive([{ group: group(sp('pacedor'), at(14, 8), { size: 2 }), count: 2 }]);
    deliverScares(feed, w2);
    feed.onEvent({ type: 'flare', year: 0, id: 50, radiusAU: 0.3 });
    deliverScares(feed, w2);
    w2.step(1.5, dt);
    for (const a of w2.animals) expect(a.state).toBe('cower');
  });
});
