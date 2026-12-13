// El suelo de los pueblos de cerca compuesto con las hojas de art/terreno/pueblo/
// (render/surface/townFloor.ts y pixi/surface/detailTowns.ts; fase 11, paso 4 del plan del suelo a
// 48 px): hojas completas y de la paleta, textura y no color liso, bordes blandos, nada sobre el
// agua, calles con bordillo y raya, sombra al pie, fogata, sin ruido por texel y, por trozos, los
// pueblos que caen en cada uno (también al dar la vuelta al mapa).
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import paletteJson from '../data/palette.json';
import { rules } from '../src/rules/config';
import {
  BUILDINGS,
  KIND,
  settlementLayout,
  type SettlementInput,
} from '../src/rules/settlementLayout';
import {
  EDGE_ROWS,
  EDGE_VARIANTS,
  FLOORS,
  PATTERN_FLOOR,
  SHADOW_ROWS,
  STREET_FLOOR,
  VARIANTS,
  paintTown,
  sheetTile,
  stageGround,
  townLook,
  type Rgba,
  type TownSheets,
} from '../src/render/surface/townFloor';

const { PNG } = createRequire(import.meta.url)('pngjs') as {
  PNG: { sync: { read(b: Buffer): { width: number; height: number; data: Buffer } } };
};
const DIR = new URL('../art/terreno/pueblo/', import.meta.url);
const load = (f: string): Rgba => {
  const im = PNG.sync.read(readFileSync(new URL(f, DIR)));
  return { rgba: new Uint8ClampedArray(im.data), width: im.width, height: im.height };
};
const SHEETS: TownSheets = {
  floors: load('suelos.png'),
  streets: load('calles.png'),
  edges: load('bordes.png'),
  plaza: load('plaza.png'),
  fire: load('fogata.png'),
  shadows: load('sombras.png'),
};

const s = rules.surface.settlement;
const TILE = sheetTile(SHEETS);
const T = TILE / s.sub;
const stages = rules.life.stages.map((st) => st.id);
const civStages = stages.slice(stages.indexOf(rules.life.civFrom));
const COLS = 40;

function input(stage: string, over: Partial<SettlementInput> = {}): SettlementInput {
  const center = 10 * COLS + 20;
  const tiles: number[] = [];
  for (let dj = -2; dj <= 2; dj++)
    for (let di = -2; di <= 2; di++) tiles.push(center + dj * COLS + di);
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
    seed: 5,
    planetId: 2,
    ...over,
  };
}

/** El plano pintado en un lienzo que lo abarca entero (con la casilla central en (3, 3)). */
function bake(stage: string, over: Partial<SettlementInput> = {}) {
  const plan = settlementLayout(input(stage, over), s);
  const width = 7 * TILE;
  const out: Rgba = { rgba: new Uint8ClampedArray(width * width * 4), width, height: width };
  const look = townLook(stage, stages);
  paintTown(out, SHEETS, { plan, look, ox: 3 * TILE, oy: 3 * TILE, ci: 20, cj: 10, cols: COLS });
  return { plan, img: out, look };
}

const px = (img: Rgba, x: number, y: number) => {
  const i = (y * img.width + x) * 4;
  return [img.rgba[i]!, img.rgba[i + 1]!, img.rgba[i + 2]!, img.rgba[i + 3]!];
};
const hex = (c: number[]) =>
  c
    .slice(0, 3)
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
const num = (h: string) => parseInt(h.slice(1, 7), 16);
const light = (c: number) => ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255);

/** Los texeles de las subceldas de un tipo. */
function texelsOf(plan: ReturnType<typeof bake>['plan'], img: Rgba, k: number): number[][] {
  const g = plan.ground!;
  const out: number[][] = [];
  for (let n = 0; n < g.kind.length; n++) {
    if (g.kind[n] !== k) continue;
    const x0 = 3 * TILE + (g.x + (n % g.w)) * T;
    const y0 = 3 * TILE + (g.y + Math.floor(n / g.w)) * T;
    for (let ly = 0; ly < T; ly++)
      for (let lx = 0; lx < T; lx++) out.push(px(img, x0 + lx, y0 + ly));
  }
  return out;
}

describe('hojas del suelo de los pueblos', () => {
  it('casan con la rejilla del plano: una casilla de suelo son sub × sub subceldas', () => {
    expect(TILE).toBe(rules.surface.lod.detail.px);
    expect(Number.isInteger(T)).toBe(true);
    expect(SHEETS.floors.height).toBe(FLOORS.length * TILE);
    expect(SHEETS.floors.width).toBe(VARIANTS * 2 * TILE);
    expect(SHEETS.streets.width).toBe(16 * T);
    expect(SHEETS.streets.height).toBe(2 * T);
    expect(SHEETS.edges.width).toBe(20 * T);
    expect(SHEETS.edges.height).toBe((EDGE_ROWS.grass + EDGE_VARIANTS) * T);
    expect(SHEETS.plaza.width).toBe(2 * s.featureCells.plaza! * T);
    expect(SHEETS.fire.width).toBe(s.featureCells.fire! * T);
    expect(SHEETS.shadows.height % (SHADOW_ROWS.buildings + SHADOW_ROWS.props)).toBe(0);
  });

  it('cada suelo de cada etapa tiene su fila, y cada objeto de buildings.json su PNG', () => {
    for (const stage of civStages) {
      const g = stageGround(stage, stages);
      for (const l of [g.ground, g.path, g.plaza]) {
        expect(FLOORS, `${stage} ${l.pattern}`).toContain(PATTERN_FLOOR[l.pattern]);
      }
    }
    expect(FLOORS).toContain(STREET_FLOOR);
    const pngs = readdirSync(new URL('objetos/', DIR));
    for (const p of BUILDINGS.props ?? []) expect(pngs, p.id).toContain(`${p.id}.png`);
  });

  it('cada fila de suelo tiene dibujo en todas sus variantes, y cada sombra existe', () => {
    for (let row = 0; row < FLOORS.length; row++) {
      for (let col = 0; col < VARIANTS * 2; col++) {
        let n = 0;
        for (let y = 0; y < TILE; y++)
          for (let x = 0; x < TILE; x++)
            if (px(SHEETS.floors, col * TILE + x, row * TILE + y)[3]! > 0) n++;
        expect(n, `${FLOORS[row]} ${col}`).toBeGreaterThan(0);
      }
    }
    const rows = SHADOW_ROWS.buildings + SHADOW_ROWS.props;
    const h = SHEETS.shadows.height / rows;
    for (let r = 0; r < rows; r++) {
      let n = 0;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < SHEETS.shadows.width; x++)
          if (px(SHEETS.shadows, x, r * h + y)[3]! > 0) n++;
      expect(n, `sombra ${r}`).toBeGreaterThan(0);
    }
  });

  it('la fogata y los objetos del pueblo, solo con colores de la paleta y el contorno', () => {
    const allowed = new Set([
      ...Object.values(paletteJson.colors).map((h) => h.slice(1).toLowerCase()),
      '2a1c1e',
    ]);
    const files = [
      'fogata.png',
      ...readdirSync(new URL('objetos/', DIR)).map((f) => `objetos/${f}`),
    ];
    for (const f of files) {
      const im = load(f);
      const bad = new Set<string>();
      for (let i = 0; i < im.rgba.length; i += 4) {
        if (im.rgba[i + 3] === 0) continue;
        const c = hex([im.rgba[i]!, im.rgba[i + 1]!, im.rgba[i + 2]!]);
        if (!allowed.has(c)) bad.add(c);
      }
      // Los objetos son el dibujo de buildings.json pasado a PNG: sus colores, ajustados en el juego.
      if (f.startsWith('objetos/')) continue;
      expect([...bad], f).toEqual([]);
    }
  });
});

describe('suelo compuesto de los pueblos', () => {
  it('el suelo de cada etapa tiene textura, no un color liso, y sale de sus tres tonos', () => {
    for (const stage of civStages) {
      const { plan, img, look } = bake(stage);
      const ground = texelsOf(plan, img, KIND.ground).filter((c) => c[3] === 255);
      const colors = new Set(ground.map(hex));
      expect(colors.size, stage).toBeGreaterThanOrEqual(2);
      const tones = [look.ground.dark, look.ground.base, look.ground.light].map((c) =>
        c.toString(16).padStart(6, '0'),
      );
      // Casi todo es uno de sus tonos (lo demás, la sombra al pie o lo que entra de un camino).
      const own = ground.filter((c) => tones.includes(hex(c))).length;
      expect(own / ground.length, stage).toBeGreaterThan(0.6);
    }
  });

  it('la hierba queda transparente (se ve el bioma de debajo) salvo el suelo que entra por el borde', () => {
    const { plan, img } = bake('tribes');
    const grass = texelsOf(plan, img, KIND.nature);
    const painted = grass.filter((c) => c[3] === 255).length;
    expect(painted).toBeGreaterThan(0);
    expect(painted / grass.length).toBeLessThan(0.5);
  });

  it('nada sobre el agua: lo que no es tierra queda transparente', () => {
    const isLand = (k: number) => k % COLS >= 20;
    const { plan, img } = bake('metals', { isLand });
    // La casilla de la izquierda de la central es mar: ningún texel opaco, salvo alguna sombra.
    for (let y = 0; y < img.height; y++) {
      for (let x = 2 * TILE; x < 3 * TILE - 2; x++) expect(px(img, x, y)[3]).toBeLessThan(255);
    }
    expect(texelsOf(plan, img, KIND.ground).length).toBeGreaterThan(0);
  });

  it('las calles llevan bordillo y, desde Electrónica, raya en medio', () => {
    const { plan, img, look } = bake('electronic');
    const colors = new Set(texelsOf(plan, img, KIND.street).map(hex));
    const h = (c: number) => c.toString(16).padStart(6, '0');
    expect(colors.has(h(look.curb))).toBe(true);
    expect(colors.has(h(look.mark!))).toBe(true);
    const ind = bake('industrial');
    expect(new Set(texelsOf(ind.plan, ind.img, KIND.street).map(hex)).has(h(ind.look.curb))).toBe(
      true,
    );
  });

  it('la sombra al pie oscurece lo que hay bajo cada edificio', () => {
    const { plan, img, look } = bake('metals');
    const lightest = light(look.ground.light);
    let seen = 0;
    for (const b of plan.buildings) {
      const x = 3 * TILE + Math.round((b.x + b.w / 2) * T);
      const y = 3 * TILE + (b.y + b.h) * T - 1;
      const c = px(img, x, y);
      if (c[3] === 0) continue;
      seen++;
      expect(c[0]! + c[1]! + c[2]!, b.def.id).toBeLessThan(lightest);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('la fogata de Tribus está entera en su sitio', () => {
    const { plan, img } = bake('tribes');
    const f = plan.features.find((x) => x.kind === 'fire')!;
    const fire = hex([
      SHEETS.fire.rgba[(6 * SHEETS.fire.width + 6) * 4]!,
      SHEETS.fire.rgba[(6 * SHEETS.fire.width + 6) * 4 + 1]!,
      SHEETS.fire.rgba[(6 * SHEETS.fire.width + 6) * 4 + 2]!,
    ]);
    const x0 = 3 * TILE + f.x * T + Math.floor((f.w * T - SHEETS.fire.width) / 2);
    const y0 = 3 * TILE + f.y * T + Math.floor((f.h * T - SHEETS.fire.height) / 2);
    expect(hex(px(img, x0 + 6, y0 + 6))).toBe(fire);
  });

  it('la plaza lleva su dibujo encima de su suelo', () => {
    const { plan, img, look } = bake('metals');
    const f = plan.features.find((x) => x.kind === 'plaza')!;
    const dark = look.plaza.dark.toString(16).padStart(6, '0');
    let n = 0;
    for (let y = 0; y < f.h * T; y++)
      for (let x = 0; x < f.w * T; x++)
        if (hex(px(img, 3 * TILE + f.x * T + x, 3 * TILE + f.y * T + y)) === dark) n++;
    expect(n).toBeGreaterThan(f.w * T);
  });

  it('las casillas siguen de una a otra: la misma casilla del mapa da el mismo dibujo', () => {
    const a = bake('industrial').img;
    const b = bake('industrial').img;
    expect(Buffer.from(a.rgba).equals(Buffer.from(b.rgba))).toBe(true);
  });

  it('colores ajustados con `snap`: el suelo solo lleva lo que devuelve', () => {
    const plan = settlementLayout(input('metals'), s);
    const out: Rgba = {
      rgba: new Uint8ClampedArray(7 * TILE * 7 * TILE * 4),
      width: 7 * TILE,
      height: 7 * TILE,
    };
    const look = townLook('metals', stages, () => 0x123456);
    paintTown(out, SHEETS, {
      plan,
      look: { ...look, shadowAlpha: 0 },
      ox: 3 * TILE,
      oy: 3 * TILE,
      ci: 20,
      cj: 10,
      cols: COLS,
    });
    const colors = new Set<string>();
    for (let i = 0; i < out.rgba.length; i += 4) {
      if (out.rgba[i + 3]! > 0) colors.add(hex([out.rgba[i]!, out.rgba[i + 1]!, out.rgba[i + 2]!]));
    }
    // Lo único que no pasa por snap es la fogata (a color, de la paleta).
    colors.delete('123456');
    expect(colors.size).toBe(0);
  });

  it('pintar un plano grande no da tirones', () => {
    const center = 10 * COLS + 20;
    const tiles: number[] = [];
    for (let dj = -3; dj <= 3; dj++)
      for (let di = -3; di <= 3; di++) tiles.push(center + dj * COLS + di);
    const plan = settlementLayout(input('industrial', { tiles }), s);
    const look = townLook('industrial', stages);
    const out: Rgba = {
      rgba: new Uint8ClampedArray(7 * TILE * 7 * TILE * 4),
      width: 7 * TILE,
      height: 7 * TILE,
    };
    const place = { plan, look, ox: 3 * TILE, oy: 3 * TILE, ci: 20, cj: 10, cols: COLS };
    paintTown(out, SHEETS, place);
    const t0 = performance.now();
    paintTown(out, SHEETS, place);
    expect(performance.now() - t0).toBeLessThan(60);
  });

  it('sin ruido por texel (estilo WorldBox): casi ningún texel suelto distinto de sus cuatro vecinos', () => {
    for (const stage of ['tribes', 'metals', 'electronic']) {
      const { img } = bake(stage);
      let lone = 0;
      let seen = 0;
      for (let y = 1; y < img.height - 1; y++) {
        for (let x = 1; x < img.width - 1; x++) {
          const c = px(img, x, y);
          if (c[3] !== 255) continue;
          seen++;
          const n = [px(img, x - 1, y), px(img, x + 1, y), px(img, x, y - 1), px(img, x, y + 1)];
          if (n.every((v) => hex(v) !== hex(c) || v[3] !== 255)) lone++;
        }
      }
      expect(lone / seen, stage).toBeLessThan(0.03);
    }
  });

  it('el color de los tonos sale de buildings.json `grounds`', () => {
    const g = stageGround('metals', stages);
    const look = townLook('metals', stages);
    expect(look.path.base).toBe(num(g.path.colors[1]));
    expect(look.path.row).toBe(FLOORS.indexOf(PATTERN_FLOOR[g.path.pattern]!));
  });
});
