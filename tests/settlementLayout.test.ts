// Plano de los pueblos (fase 11, hito 2): misma semilla, mismo plano; cada etapa tiene sus
// edificios; nada se construye en el agua ni se pisa; los números salen de rules.surface.settlement.
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import racesJson from '../data/races.json';
import { rules } from '../src/rules/config';
import {
  BUILDINGS,
  buildingsFor,
  cityTilesOf,
  layoutFor,
  settlementLayout,
  type SettlementInput,
  type SettlementPlan,
} from '../src/rules/settlementLayout';

const s = rules.surface.settlement;
const RACES = racesJson.races.map((r) => r.id);
const stages = rules.life.stages.map((st) => st.id);
const civStages = stages.slice(stages.indexOf(rules.life.civFrom));
const COLS = 40;
const ROWS = 20;

/** Una ciudad de casillas en cuadrado alrededor de (20, 10), con el mar donde diga `sea`. */
function input(stage: string, over: Partial<SettlementInput> = {}, r = 2): SettlementInput {
  const center = 10 * COLS + 20;
  const tiles: number[] = [];
  for (let dj = -r; dj <= r; dj++)
    for (let di = -r; di <= r; di++) tiles.push(center + dj * COLS + di);
  return {
    tile: center,
    tiles,
    cols: COLS,
    rows: ROWS,
    isLand: () => true,
    stage,
    stageIds: stages,
    rel: civStages.indexOf(stage),
    race: 'human',
    seed: 1234,
    planetId: 7,
    ...over,
  };
}

/** Cada subcelda ocupada por un edificio, con la casilla en la que cae. */
function footprintTiles(plan: SettlementPlan, cols: number): number[] {
  const ci = plan.tile % cols;
  const cj = Math.floor(plan.tile / cols);
  const out: number[] = [];
  for (const b of plan.buildings) {
    for (let y = b.y; y < b.y + b.h; y++) {
      for (let x = b.x; x < b.x + b.w; x++) {
        const i = (((ci + Math.floor(x / plan.sub)) % cols) + cols) % cols;
        out.push((cj + Math.floor(y / plan.sub)) * cols + i);
      }
    }
  }
  return out;
}

describe('plano de los pueblos', () => {
  it('misma semilla, mismo plano; otra semilla, otro', () => {
    const a = settlementLayout(input('metals'), s);
    const b = settlementLayout(input('metals'), s);
    expect(b).toEqual(a);
    const c = settlementLayout(input('metals', { seed: 99 }), s);
    expect(c.buildings.map((x) => [x.x, x.y])).not.toEqual(a.buildings.map((x) => [x.x, x.y]));
  });

  it('cada etapa con ciudades tiene sus edificios (humanos y genéricos)', () => {
    for (const stage of civStages) {
      for (const race of ['human', 'reptilian']) {
        expect(buildingsFor(race, stage, stages).length, `${race} ${stage}`).toBeGreaterThan(0);
        const plan = settlementLayout(input(stage, { race }), s);
        expect(plan.buildings.length, `${race} ${stage}`).toBeGreaterThan(0);
      }
    }
  });

  it('cada raza usa sus sprites a color; Kenney teñido solo donde aún no hay', () => {
    const human = settlementLayout(input('metals'), s);
    expect(human.buildings.every((b) => b.def.race === 'human' && b.def.sprite)).toBe(true);
    const rept = settlementLayout(input('metals', { race: 'reptilian' }), s);
    expect(rept.buildings.every((b) => b.def.race === 'reptilian' && b.def.sprite)).toBe(true);
    // A los reptilianos les falta Espacial: esa etapa va con Kenney.
    const space = settlementLayout(input('space', { race: 'reptilian' }), s);
    expect(space.buildings.length).toBeGreaterThan(0);
    expect(space.buildings.every((b) => !b.def.race && b.def.tile)).toBe(true);
    const unknown = settlementLayout(input('metals', { race: 'nadie' }), s);
    expect(unknown.buildings.every((b) => !b.def.race && b.def.tile)).toBe(true);
  });

  it('las razas con piel usan los edificios de otra con las imágenes de su carpeta', () => {
    for (const [race, skin] of Object.entries(BUILDINGS.skins ?? {})) {
      if (typeof skin !== 'object') continue;
      const defs = buildingsFor(race, 'metals', stages);
      expect(defs.length, race).toBeGreaterThan(0);
      for (const d of defs) {
        expect(d.sprite!.startsWith(`${skin.folder}/`), d.sprite).toBe(true);
        expect(existsSync(d.sprite!), d.sprite).toBe(true);
        expect(d.detail).toBeUndefined();
      }
    }
  });

  it('altos blancos y grises usan sus propios dibujos (con detalle) en cada etapa, sin piel', () => {
    const own: [race: string, folder: string][] = [['tall_white', 'altos-blancos'], ['grey', 'grises']];
    for (const [race, folder] of own) {
      expect(BUILDINGS.skins?.[race], race).toBeUndefined();
      for (const stage of civStages) {
        const defs = buildingsFor(race, stage, stages);
        expect(defs.length, `${race} ${stage}`).toBeGreaterThan(0);
        for (const d of defs) {
          expect(d.race, `${stage} ${d.id}`).toBe(race);
          expect(d.sprite!.startsWith(`art/edificios/${folder}/`), d.sprite).toBe(true);
          expect(d.detail!.startsWith(`art/edificios/${folder}-detalle/`), d.detail).toBe(true);
        }
      }
    }
  });

  it('toda raza de races.json tiene edificios en cada etapa con ciudades', () => {
    for (const race of RACES) {
      for (const stage of civStages) {
        expect(buildingsFor(race, stage, stages).length, `${race} ${stage}`).toBeGreaterThan(0);
      }
    }
  });

  it('Tribus: chozas alrededor de la fogata; la galáctica, su cúpula en el centro', () => {
    const tribe = settlementLayout(input('tribes'), s);
    expect(tribe.features.map((f) => f.kind)).toEqual(['fire']);
    expect(tribe.buildings.every((b) => b.def.id === 'human_hut')).toBe(true);
    const galactic = settlementLayout(input('galactic'), s);
    expect(galactic.buildings.filter((b) => b.def.id === 'human_dome')).toHaveLength(1);
    expect(galactic.buildings[0]!.def.id).toBe('human_dome');
  });

  it('nada se construye en el agua', () => {
    // La mitad izquierda de la ciudad es mar.
    const isLand = (k: number) => k % COLS >= 20;
    for (const stage of civStages) {
      const plan = settlementLayout(input(stage, { isLand }), s);
      expect(footprintTiles(plan, COLS).every(isLand), stage).toBe(true);
    }
    const allSea = settlementLayout(input('metals', { isLand: () => false }), s);
    expect(allSea.buildings).toHaveLength(0);
  });

  it('los edificios no se pisan y dejan su hueco (en cuadrícula, la calle hace de hueco)', () => {
    for (const stage of civStages) {
      const plan = settlementLayout(input(stage), s);
      const gap = layoutFor(stage).style === 'grid' ? 0 : s.gap;
      const bs = plan.buildings;
      for (let i = 0; i < bs.length; i++) {
        for (let j = i + 1; j < bs.length; j++) {
          const a = bs[i]!;
          const b = bs[j]!;
          const apart =
            a.x + a.w + gap <= b.x ||
            b.x + b.w + gap <= a.x ||
            a.y + a.h + gap <= b.y ||
            b.y + b.h + gap <= a.y;
          expect(apart, `${stage}: ${a.def.id} y ${b.def.id}`).toBe(true);
        }
      }
    }
  });

  it('el tope de cada edificio por ciudad se respeta', () => {
    for (const stage of civStages) {
      const plan = settlementLayout(input(stage, {}, 3), s);
      for (const def of buildingsFor('human', stage, stages)) {
        const n = plan.buildings.filter((b) => b.def === def).length;
        if (def.max !== undefined) expect(n, `${stage} ${def.id}`).toBeLessThanOrEqual(def.max);
      }
    }
  });

  it('cuántos edificios sale de buildingsPerTile (como mucho)', () => {
    const tiles = input('metals').tiles.length;
    const plan = settlementLayout(input('metals'), s);
    expect(plan.buildings.length).toBeLessThanOrEqual(Math.round(s.buildingsPerTile[1]! * tiles));
  });

  it('en cuadrícula hay calles; en Tribus, no', () => {
    expect(layoutFor('industrial').style).toBe('grid');
    expect(settlementLayout(input('industrial'), s).streets.length).toBeGreaterThan(0);
    expect(settlementLayout(input('tribes'), s).streets).toHaveLength(0);
  });

  it('una ciudad que da la vuelta al mapa no se rompe', () => {
    const tiles = [5 * COLS + 0, 5 * COLS + 1, 5 * COLS + COLS - 1];
    const plan = settlementLayout(input('metals', { tile: 5 * COLS, tiles }), s);
    expect(plan.buildings.length).toBeGreaterThan(0);
    expect(footprintTiles(plan, COLS).every((k) => tiles.includes(k))).toBe(true);
  });

  it('las casillas de cada ciudad son de su civilización y de la más cercana', () => {
    const urban = new Int32Array(COLS * ROWS);
    for (let i = 10; i <= 20; i++) urban[5 * COLS + i] = 3;
    const cities = [
      { tile: 5 * COLS + 10, civId: 3 },
      { tile: 5 * COLS + 20, civId: 3 },
    ];
    const a = cityTilesOf(cities, urban, COLS, ROWS, 0, 6);
    expect(a).toContain(5 * COLS + 14);
    expect(a).not.toContain(5 * COLS + 16);
    expect(a.every((k) => urban[k] === 3)).toBe(true);
  });

  it('todo sprite y todo tile de buildings.json existen', () => {
    for (const b of BUILDINGS.buildings) {
      expect(b.sprite || b.tile, b.id).toBeTruthy();
      if (b.sprite) expect(existsSync(b.sprite), b.sprite).toBe(true);
      if (b.detail) expect(existsSync(b.detail), b.detail).toBe(true);
      expect(stages).toContain(b.from);
      if (b.to) expect(stages).toContain(b.to);
    }
  });

  it('el plano de una ciudad grande sale rápido (no da tirones al acercarse)', () => {
    // Una galáctica de 9 × 9 casillas: miles de subceldas.
    const big = input('metals', {}, 4);
    settlementLayout(big, s);
    const t0 = performance.now();
    for (const stage of civStages) settlementLayout(input(stage, {}, 4), s);
    expect((performance.now() - t0) / civStages.length).toBeLessThan(40);
  });
});
