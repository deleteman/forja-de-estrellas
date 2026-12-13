// Lo que rellena el plano de un pueblo (rules/settlementGround.ts): caminos de cada puerta al centro
// o a la calle, el suelo pisado con borde irregular alrededor de lo construido (y hierba entre medias)
// y los objetos (árboles, huertos, pozos...) sobre su suelo, de su etapa y sin pisar nada.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import {
  BUILDINGS,
  KIND,
  layoutFor,
  settlementLayout,
  type SettlementInput,
  type SettlementPlan,
} from '../src/rules/settlementLayout';
import { propsFor } from '../src/rules/settlementGround';

const s = rules.surface.settlement;
const stages = rules.life.stages.map((st) => st.id);
const civStages = stages.slice(stages.indexOf(rules.life.civFrom));
const COLS = 40;

function input(stage: string, over: Partial<SettlementInput> = {}, r = 2): SettlementInput {
  const center = 10 * COLS + 20;
  const tiles: number[] = [];
  for (let dj = -r; dj <= r; dj++) {
    for (let di = -r; di <= r; di++) tiles.push(center + dj * COLS + di);
  }
  return {
    tile: center,
    tiles,
    cols: COLS,
    rows: 20,
    isLand: () => true,
    stage,
    stageIds: stages,
    rel: civStages.indexOf(stage),
    race: 'human',
    seed: 77,
    planetId: 3,
    ...over,
  };
}

const kindAt = (p: SettlementPlan, x: number, y: number) => {
  const g = p.ground!;
  const i = x - g.x;
  const j = y - g.y;
  return i < 0 || j < 0 || i >= g.w || j >= g.h ? KIND.out : g.kind[j * g.w + i]!;
};

/** Las subceldas de un tipo. */
function cellsOf(p: SettlementPlan, k: number): Array<[number, number]> {
  const g = p.ground!;
  const out: Array<[number, number]> = [];
  for (let n = 0; n < g.kind.length; n++) {
    if (g.kind[n] === k) out.push([g.x + (n % g.w), g.y + Math.floor(n / g.w)]);
  }
  return out;
}

/** ¿Cada camino llega, de camino en camino, a la plaza, la calle o el centro? */
function pathsArrive(p: SettlementPlan): boolean {
  const goal = (x: number, y: number) => {
    const k = kindAt(p, x, y);
    return k === KIND.plaza || k === KIND.street || (Math.abs(x - 4) <= 1 && Math.abs(y - 4) <= 1);
  };
  const seen = new Set<string>();
  const ok = new Set<string>();
  for (const [x0, y0] of cellsOf(p, KIND.path)) {
    if (ok.has(`${x0},${y0}`)) continue;
    const stack: Array<[number, number]> = [[x0, y0]];
    const comp: string[] = [];
    let reached = false;
    seen.clear();
    while (stack.length) {
      const [x, y] = stack.pop()!;
      const key = `${x},${y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      comp.push(key);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        if (goal(x + dx, y + dy)) reached = true;
        if (kindAt(p, x + dx, y + dy) === KIND.path) stack.push([x + dx, y + dy]);
      }
    }
    if (!reached) return false;
    comp.forEach((c) => ok.add(c));
  }
  return true;
}

describe('caminos', () => {
  it('Tribus y Metales: de las puertas a la fogata o la plaza, y todos llegan', () => {
    for (const stage of ['tribes', 'metals']) {
      const plan = settlementLayout(input(stage), s);
      expect(cellsOf(plan, KIND.path).length, stage).toBeGreaterThan(0);
      expect(pathsArrive(plan), stage).toBe(true);
    }
  });

  it('en cuadrícula, de cada puerta a la calle', () => {
    for (const stage of civStages.filter((st) => layoutFor(st).style === 'grid')) {
      const plan = settlementLayout(input(stage), s);
      expect(pathsArrive(plan), stage).toBe(true);
    }
  });

  it('ningún camino pasa por un edificio ni por el agua', () => {
    const isLand = (k: number) => k % COLS >= 20;
    for (const stage of civStages) {
      const plan = settlementLayout(input(stage, { isLand }), s);
      for (const b of plan.buildings) {
        for (let y = b.y; y < b.y + b.h; y++) {
          for (let x = b.x; x < b.x + b.w; x++) expect(kindAt(plan, x, y)).toBe(KIND.building);
        }
      }
      // La mitad de mar (x < 0 en subceldas) no tiene nada.
      for (const [x] of cellsOf(plan, KIND.path)) expect(x).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('suelo pisado', () => {
  it('rodea lo construido hasta groundReach (con su borde movido) y deja hierba más lejos', () => {
    for (const stage of ['tribes', 'metals']) {
      const plan = settlementLayout(input(stage, {}, 3), s);
      const reach = s.groundReach[civStages.indexOf(stage)]!;
      const built = [KIND.building, KIND.path, KIND.plaza, KIND.street];
      const near = (x: number, y: number) => {
        const r = Math.ceil(reach * (1 + s.groundRough / 2));
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (built.includes(kindAt(plan, x + dx, y + dy) as 3)) return true;
          }
        }
        return false;
      };
      for (const [x, y] of cellsOf(plan, KIND.ground)) expect(near(x, y), stage).toBe(true);
      expect(cellsOf(plan, KIND.nature).length, stage).toBeGreaterThan(0);
    }
  });

  it('el borde no es recto: el suelo no llega igual de lejos en todas partes', () => {
    const plan = settlementLayout(input('tribes', {}, 3), s);
    // Cuántas subceldas de suelo tiene cada fila: si el borde fuese una caja, serían pocas cifras.
    const rows = new Map<number, number>();
    for (const [, y] of cellsOf(plan, KIND.ground)) rows.set(y, (rows.get(y) ?? 0) + 1);
    expect(new Set(rows.values()).size).toBeGreaterThan(3);
  });

  it('nada fuera de las casillas de tierra', () => {
    const isLand = (k: number) => k % COLS >= 20;
    const plan = settlementLayout(input('metals', { isLand }), s);
    for (const k of [KIND.ground, KIND.nature, KIND.path]) {
      for (const [x] of cellsOf(plan, k)) expect(x).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('objetos que llenan los huecos', () => {
  it('cada uno sobre su suelo, de su etapa, sin pisarse y como mucho propsPerTile', () => {
    for (const stage of civStages) {
      const inp = input(stage);
      const plan = settlementLayout(inp, s);
      const allowed = propsFor(BUILDINGS.props ?? [], stage, stages);
      const taken = new Set<string>();
      for (const p of plan.props) {
        expect(allowed, `${stage} ${p.prop.id}`).toContain(p.prop);
        const want = p.prop.on === 'ground' ? KIND.ground : KIND.nature;
        for (let y = p.y; y < p.y + p.h; y++) {
          for (let x = p.x; x < p.x + p.w; x++) {
            expect(kindAt(plan, x, y), `${stage} ${p.prop.id}`).toBe(want);
            expect(taken.has(`${x},${y}`)).toBe(false);
            taken.add(`${x},${y}`);
          }
        }
      }
      const per = s.propsPerTile[civStages.indexOf(stage)]!;
      expect(plan.props.length).toBeLessThanOrEqual(Math.round(per * inp.tiles.length));
      for (const def of allowed) {
        const n = plan.props.filter((p) => p.prop === def).length;
        if (def.max !== undefined) expect(n).toBeLessThanOrEqual(def.max);
      }
    }
  });

  it('hay árboles y alguno de cada etapa; misma semilla, mismos objetos', () => {
    const a = settlementLayout(input('metals', {}, 3), s);
    expect(a.props.some((p) => p.prop.id === 'tree')).toBe(true);
    expect(a.props.some((p) => p.prop.on === 'ground')).toBe(true);
    const b = settlementLayout(input('metals', {}, 3), s);
    expect(b.props.map((p) => [p.prop.id, p.x, p.y])).toEqual(
      a.props.map((p) => [p.prop.id, p.x, p.y]),
    );
  });

  it('cada objeto de buildings.json está bien dibujado (filas iguales, letras con color)', () => {
    for (const p of BUILDINGS.props ?? []) {
      const width = p.pixels[0]!.length;
      expect(
        p.pixels.every((r) => r.length === width),
        p.id,
      ).toBe(true);
      for (const row of p.pixels) {
        for (const ch of row) if (ch !== '.') expect(p.colors[ch], `${p.id} «${ch}»`).toBeDefined();
      }
      // Cabe en su pie: no más ancho que sus subceldas (spritePxPerTile / sub píxeles cada una).
      expect(width).toBeLessThanOrEqual((p.foot[0] * s.spritePxPerTile) / s.sub);
      expect(stages).toContain(p.from);
    }
  });
});
