// Suelo a 48 px (fase 11, paso 2 de docs/fases/fase-11-suelo48.md): parejas de borde por casilla
// con esquinas de dentro, recorte de lo que entra, hojas completas, y el horneado solo de lo que se
// ve con su tope de memoria.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { SURFACE } from '../src/rules/surface';
import { PALETTE } from '../src/render/pixi/assets/Palette';
import { TILESET, type DetailDef } from '../src/render/pixi/assets/Tileset';
import {
  EDGE_COLUMNS,
  clipRow,
  clipSheet,
  clipWaves,
  waveRow,
  type Rgba,
} from '../src/render/pixi/assets/detailSheets';
import { E, N, S, W } from '../src/render/pixi/surface/Autotile';
import {
  CORNER_NE,
  CORNER_NW,
  CORNER_SE,
  CORNER_SW,
  detailLooks,
  pairColumns,
  pairValue,
  type PairCell,
} from '../src/render/pixi/surface/detailLooks';
import {
  detailAlpha,
  detailCells,
  detailGrid,
  detailSigs,
  planDetail,
  visibleDetail,
  type BakedDetail,
} from '../src/render/pixi/surface/detailPlan';
import { lightenColor, shadeColor } from '../src/render/pixi/surface/Shading';
import { tileLooks } from '../src/render/pixi/surface/tileLooks';
import { sceneOf } from '../src/render/surfaceScene';
import { VIEW_H } from '../src/render/screen';
import { formPlanets } from '../src/sim/planets';
import { withWater } from '../src/sim/surfaceEdit';
import { addStar, createWorld, drainEvents } from '../src/sim/world';

const { PNG } = createRequire(import.meta.url)('pngjs') as {
  PNG: { sync: { read(b: Buffer): { width: number; height: number; data: Buffer } } };
};

function png(path: string): Rgba {
  const im = PNG.sync.read(readFileSync(new URL(`../${path}`, import.meta.url)));
  return { rgba: new Uint8ClampedArray(im.data), width: im.width, height: im.height };
}

/** Texeles opacos de la casilla (col, row) de una hoja de `tile` texeles. */
function opaque(s: Rgba, col: number, row: number, tile = 48): number {
  let n = 0;
  for (let y = 0; y < tile; y++) {
    for (let x = 0; x < tile; x++) {
      if (s.rgba[((row * tile + y) * s.width + col * tile + x) * 4 + 3]! >= 128) n++;
    }
  }
  return n;
}

/** Un mapa de letras: '~' mar, 'i' hielo de mar, 'g' pasto, 'd' desierto, 's' nieve. */
function grid(lines: string[]) {
  const rows = lines.length;
  const cols = lines[0]!.length;
  const at = (k: number): PairCell => {
    const c = lines[Math.floor(k / cols)]![k % cols]!;
    const biome = { '~': 'sea', i: 'sea_ice', g: 'grass', d: 'desert', s: 'snow', r: 'grass' }[c]!;
    return { sea: c === '~' || c === 'i', river: c === 'r', biome };
  };
  return { cols, rows, at };
}

describe('parejas de borde a 48 px', () => {
  it('la máscara de lados y las esquinas de dentro (solo si la diagonal está sola)', () => {
    const g = grid(['~gg', 'ggg', 'gg~']);
    const sea = (j: number) => g.at(j).sea;
    // La del centro solo tiene mar en dos diagonales: dos esquinas, ningún lado.
    const v = pairValue(4, g.cols, g.rows, sea);
    expect(v).toBe(CORNER_SE | CORNER_NW);
    expect(pairColumns(v)).toEqual([17, 19]);
    // La de arriba al medio: mar al oeste (lado), nada en diagonal que no tape ese lado.
    expect(pairValue(1, g.cols, g.rows, sea)).toBe(W);
  });

  it('una esquina no cuenta si uno de sus lados ya es «lo otro»', () => {
    const g = grid(['g~g', 'ggg', 'ggg']);
    const v = pairValue(3, g.cols, g.rows, (j) => g.at(j).sea);
    // (0,1): mar al noreste, pero su norte (0,0) es pasto y su este (1,1) pasto: esquina NE.
    expect(v).toBe(CORNER_NE);
    // (0,0): mar al este; al oeste da la vuelta a (2,0), que es pasto.
    expect(pairValue(0, g.cols, g.rows, (j) => g.at(j).sea)).toBe(E);
    // (2,0): mar al oeste; al este da la vuelta a (0,0), pasto.
    expect(pairValue(2, g.cols, g.rows, (j) => g.at(j).sea)).toBe(W);
  });

  it('pairColumns da la máscara y cada esquina en su columna 16-19', () => {
    expect(pairColumns(0)).toEqual([]);
    expect(pairColumns(N | S)).toEqual([5]);
    expect(pairColumns(E | CORNER_NE | CORNER_SW)).toEqual([2, 16, 18]);
  });

  it('una casilla lleva varias parejas a la vez (arena y agua) con el color de su vecina', () => {
    const g = grid(['ddd', 'dgd', '~~~']);
    const out = detailLooks({
      cols: g.cols,
      rows: g.rows,
      detail: TILESET.detail,
      cell: g.at,
      fill: (k) => 100 + k,
      variant: (k) => k,
    });
    const P = TILESET.detail.pairs.length;
    const ids = TILESET.detail.pairs.map((p) => p.id);
    const k = 4; // el pasto del centro
    expect(out.pairs[k * P + ids.indexOf('sand')]).toBe(N | E | W);
    expect(out.pairs[k * P + ids.indexOf('water')]).toBe(S);
    // El agua que entra lleva el color del mar de debajo; la arena, el del desierto de arriba.
    expect(out.pairTint[k * P + ids.indexOf('water')]).toBe(100 + 7);
    expect(out.pairTint[k * P + ids.indexOf('sand')]).toBe(100 + 1);
    expect(out.pairs[k * P + ids.indexOf('ice')]).toBe(0);
    // El mar no lleva parejas; la variante cae en 0..variants-1.
    expect(out.pairs[7 * P + ids.indexOf('water')]).toBe(0);
    for (const v of out.variant) expect(v).toBeLessThan(TILESET.detail.variants);
  });

  it('la nieve entra con su propio dibujo (no el del hielo de mar) por el mismo borde', () => {
    const ids = TILESET.detail.pairs.map((p) => p.id);
    const snow = TILESET.detail.pairs[ids.indexOf('snow')]!;
    const ice = TILESET.detail.pairs[ids.indexOf('ice')]!;
    expect(snow.other).toBe('snow');
    expect(snow.row).toBe(ice.row);
  });

  it('el hielo de mar es la pareja del hielo, no la del agua; la nieve no se bordea a sí misma', () => {
    const g = grid(['iii', 'gsg', 'ggg']);
    const out = detailLooks({
      cols: 3,
      rows: 3,
      detail: TILESET.detail,
      cell: g.at,
      fill: () => 0,
      variant: () => 0,
    });
    const P = TILESET.detail.pairs.length;
    const ids = TILESET.detail.pairs.map((p) => p.id);
    expect(out.pairs[3 * P + ids.indexOf('water')]).toBe(0);
    // El pasto (0,1): el hielo de mar al norte; la nieve del este va en su propia pareja (abajo).
    expect(out.pairs[3 * P + ids.indexOf('ice')]).toBe(N);
    // La nieve del centro: borde con el hielo de mar de arriba, no con otra nieve.
    expect(out.pairs[4 * P + ids.indexOf('ice')]).toBe(N);
    expect(out.pairs[4 * P + ids.indexOf('snow')]).toBe(0);
    // El pasto junto a la nieve: entra la nieve con su dibujo, no el del hielo de mar.
    expect(out.pairs[7 * P + ids.indexOf('snow')]).toBe(N);
    expect(out.pairs[7 * P + ids.indexOf('ice')]).toBe(0);
    expect(out.pairs[3 * P + ids.indexOf('snow')]).toBe(E);
    expect(out.pairs[3 * P + ids.indexOf('ice')]).toBe(N);
    const snow = grid(['sss', 'sss']);
    const flat = detailLooks({
      cols: 3,
      rows: 2,
      detail: TILESET.detail,
      cell: snow.at,
      fill: () => 0,
      variant: () => 0,
    });
    expect([...flat.pairs].every((v) => v === 0)).toBe(true);
  });
});

describe('el borde del bosque a 48 px', () => {
  it('las copas entran en el pasto y en la arena de al lado, no en el bosque ni en el mar', () => {
    const g = grid(['dff', 'gff', '~f~']);
    const at = (k: number): PairCell =>
      ['dff', 'gff', '~f~'][Math.floor(k / 3)]![k % 3] === 'f'
        ? { sea: false, river: false, biome: 'forest' }
        : g.at(k);
    const out = detailLooks({
      cols: 3,
      rows: 3,
      detail: TILESET.detail,
      cell: at,
      fill: (k) => (at(k).biome === 'forest' ? 9 : 1),
      variant: () => 0,
    });
    const P = TILESET.detail.pairs.length;
    const forest = TILESET.detail.pairs.findIndex((p) => p.id === 'forest');
    // El desierto (0,0): bosque al este y al oeste (el mapa da la vuelta).
    expect(out.pairs[0 * P + forest]).toBe(E | W);
    expect(out.pairTint[0 * P + forest]).toBe(9);
    // El pasto (0,1): bosque al este y al oeste; el mar no lleva copas; el bosque, tampoco.
    expect(out.pairs[3 * P + forest]! & (E | W)).toBe(E | W);
    expect(out.pairs[6 * P + forest]).toBe(0);
    expect(out.pairs[4 * P + forest]).toBe(0);
  });

  it('junto a la nieve entran las copas en la nieve, no la nieve en el bosque', () => {
    const lines = ['sss', 'fff', 'sss'];
    const at = (k: number): PairCell =>
      lines[Math.floor(k / 3)]![k % 3] === 'f'
        ? { sea: false, river: false, biome: 'forest' }
        : grid(lines).at(k);
    const out = detailLooks({
      cols: 3,
      rows: 3,
      detail: TILESET.detail,
      cell: at,
      fill: () => 0,
      variant: () => 0,
    });
    const P = TILESET.detail.pairs.length;
    const ids = TILESET.detail.pairs.map((p) => p.id);
    expect(out.pairs[0 * P + ids.indexOf('forest')]).toBe(S);
    expect(out.pairs[4 * P + ids.indexOf('snow')]).toBe(0);
    expect(out.pairs[4 * P + ids.indexOf('ice')]).toBe(0);
  });

  it('por un mismo borde nunca entran las dos casillas una en la otra', () => {
    // Todas las casillas que puede haber (cada bioma en tierra o en mar, según el suyo, y un río),
    // una junto a la otra.
    const kinds: PairCell[] = SURFACE.biomes.map((b) => ({
      sea: b.sea === true,
      river: false,
      biome: b.id,
    }));
    kinds.push({ sea: false, river: true, biome: 'grass' });
    const P = TILESET.detail.pairs.length;
    for (const a of kinds) {
      for (const b of kinds) {
        // Dos filas: a arriba, b abajo (sin vuelta: 3 filas con la de abajo igual a b).
        const cells = [a, b, b];
        const out = detailLooks({
          cols: 1,
          rows: 3,
          detail: TILESET.detail,
          cell: (k) => cells[k]!,
          fill: () => 0,
          variant: () => 0,
        });
        let aTakes = false;
        let bTakes = false;
        for (let p = 0; p < P; p++) {
          if (out.pairs[0 * P + p]! & S) aTakes = true;
          if (out.pairs[1 * P + p]! & N) bTakes = true;
        }
        expect(aTakes && bTakes, `${JSON.stringify(a)} / ${JSON.stringify(b)}`).toBe(false);
      }
    }
  });

  it('se pinta encima de la arena y debajo de la costa', () => {
    const ids = TILESET.detail.pairs.map((p) => p.id);
    expect(ids.indexOf('forest')).toBeGreaterThan(ids.indexOf('sand'));
    expect(ids.indexOf('forest')).toBeLessThan(ids.indexOf('water'));
  });
});

describe('el río a 48 px', () => {
  it('sus orillas entran curvas en la tierra de al lado, sin espuma, y no lleva otras parejas', () => {
    const g = grid(['grd', 'grd', 'grg']);
    const out = detailLooks({
      cols: 3,
      rows: 3,
      detail: TILESET.detail,
      cell: g.at,
      fill: (k) => (g.at(k).river ? 7 : 1),
      variant: () => 0,
    });
    const P = TILESET.detail.pairs.length;
    const ids = TILESET.detail.pairs.map((p) => p.id);
    const river = ids.indexOf('river');
    expect(out.pairs[3 * P + river]).toBe(E);
    expect(out.pairTint[3 * P + river]).toBe(7);
    expect(out.pairs[5 * P + river]).toBe(W);
    // El río mismo no lleva orillas ni arena (aunque su bioma de debajo sea pasto junto al desierto).
    for (let p = 0; p < P; p++) expect(out.pairs[4 * P + p]).toBe(0);
    expect(TILESET.detail.pairs[river]!.foam).toBeFalsy();
  });
});

describe('el planeta con suelo a 48 px', () => {
  const world = createWorld(rules, 9);
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.distance = 1;
  p.heat = 0;
  p.bars = withWater({ iron: 0.1, rock: 0.4, water: 0, gases: 0.2, carbon: 0.02 }, 0.14);
  drainEvents(world);
  const scene = sceneOf(world, rules, p)!;
  const looks = tileLooks({
    scene,
    seed: world.mapSeed,
    planetId: p.id,
    tileset: TILESET,
    palette: PALETTE,
    surface: rules.surface,
  });
  const { cols, rows, rel } = scene.map;
  const P = TILESET.detail.pairs.length;
  const water = TILESET.detail.pairs.findIndex((x) => x.id === 'water');

  it('lo que entra por la costa tiene el color del mar de al lado, y el río el dibujo del agua', () => {
    let checked = 0;
    for (let k = 0; k < cols * rows; k++) {
      const value = looks.detail.pairs[k * P + water]!;
      if (!value || !(value & N)) continue;
      expect(looks.detail.pairTint[k * P + water]).toBe(looks.fill[k - cols]);
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
    const sea = SURFACE.biomes.findIndex((b) => b.id === TILESET.detail.riverBiome);
    const rivers = [...looks.biome.keys()].filter((k) => scene.layer.rivers?.[k] && rel[k]! >= 0);
    for (const k of rivers) expect(looks.biome[k]).toBe(sea);
    // Y su color es el del agua de costa sin vida encima (empalma sin junta con el mar).
    const coast = shadeColor(PALETTE.color(TILESET.water.coast), TILESET.shading.levels.coast!);
    const clean = rivers.filter((k) => !scene.layer.microbes[k] && !scene.layer.owner[k]);
    for (const k of clean) expect(looks.fill[k]).toBe(coast);
  });

  it('cada casilla tiene su bioma (fila de biomas.png) y variante', () => {
    for (const b of looks.biome) expect(b).toBeLessThan(SURFACE.biomes.length);
    expect(new Set(looks.detail.variant).size).toBe(TILESET.detail.variants);
  });

  it('toda la tierra con mar al lado lleva la pareja del agua, y solo ella', () => {
    let coast = 0;
    for (let k = 0; k < cols * rows; k++) {
      const value = looks.detail.pairs[k * P + water]!;
      if (rel[k]! < 0) {
        expect(value).toBe(0);
        continue;
      }
      const j = Math.floor(k / cols);
      const n = j > 0 ? k - cols : -1;
      const s = j < rows - 1 ? k + cols : -1;
      const touches = [n, s].some((x) => x >= 0 && rel[x]! < 0 && looks.biome[x] !== 15);
      if (touches) {
        coast++;
        expect(value & 15).not.toBe(0);
      }
    }
    expect(coast).toBeGreaterThan(10);
  });
});

describe('lo que entra, recortado por su borde', () => {
  const detail: DetailDef = {
    ...TILESET.detail,
    variants: 1,
    pairs: [{ id: 'water', row: 0, other: 'b', rim: 'own', rimShade: 1 }],
  };

  it('un texel queda solo si está en el blanco del borde y en el dibujo del bioma', () => {
    const tile = 2;
    // Bordes: 1 fila × 20 columnas de 2 × 2; la columna 1 tiene blanco en la fila de arriba.
    const edges: Rgba = { rgba: new Uint8ClampedArray(40 * 2 * 4), width: 40, height: 2 };
    const set = (s: Rgba, x: number, y: number) => s.rgba.fill(255, (y * s.width + x) * 4, (y * s.width + x) * 4 + 4);
    set(edges, 2, 0);
    set(edges, 3, 0);
    // Bioma «b» (fila 0): sombra con el texel (0,0) y (1,1); luz vacía.
    const biomes: Rgba = { rgba: new Uint8ClampedArray(4 * 2 * 4), width: 4, height: 2 };
    set(biomes, 0, 0);
    set(biomes, 1, 1);
    const out = clipSheet(edges, biomes, detail, () => 0, tile);
    expect(out.width).toBe(EDGE_COLUMNS * tile);
    expect(out.height).toBe(2 * tile);
    const a = (x: number, y: number) => out.rgba[(y * out.width + x) * 4 + 3];
    expect(a(2, 0)).toBe(255); // blanco y dibujo
    expect(a(3, 1)).toBe(0); // dibujo sin blanco
    expect(a(3, 0)).toBe(0); // blanco sin dibujo
    expect(a(0, 0)).toBe(0); // columna 0: sin blanco
  });

  it('las olas recortadas: solo en las parejas con `waves` y dentro de su borde', () => {
    const edges = png('art/terreno/bordes.png');
    const out = clipWaves(edges, png('art/terreno/agua.png'), TILESET.detail, 48);
    const F = TILESET.detail.waterFrames;
    TILESET.detail.pairs.forEach((pair, p) => {
      let total = 0;
      for (let col = 1; col < EDGE_COLUMNS; col++) {
        const n = opaque(out, col, waveRow(p, 0, 1, F));
        expect(n).toBeLessThanOrEqual(opaque(edges, col, pair.row));
        total += n;
      }
      if (pair.waves) expect(total).toBeGreaterThan(0);
      else expect(total).toBe(0);
    });
  });

  it('las hojas de verdad: lo recortado nunca sale del blanco de su borde', () => {
    const edges = png('art/terreno/bordes.png');
    const biomes = png('art/terreno/biomas.png');
    const ids = SURFACE.biomes.map((b) => b.id);
    const out = clipSheet(edges, biomes, TILESET.detail, (id) => ids.indexOf(id), 48);
    TILESET.detail.pairs.forEach((pair, p) => {
      for (let col = 1; col < EDGE_COLUMNS; col++) {
        const clipped = opaque(out, col, clipRow(p, 0, 0, TILESET.detail.variants));
        expect(clipped).toBeLessThanOrEqual(opaque(edges, col, pair.row));
      }
    });
  });
});

describe('hojas del suelo a 48 px completas', () => {
  it('cada bioma tiene sombra y luz en cada variante', () => {
    const biomes = png('art/terreno/biomas.png');
    const missing: string[] = [];
    SURFACE.biomes.forEach((b, row) => {
      for (let c = 0; c < TILESET.detail.variants * 2; c++) {
        if (opaque(biomes, c, row) === 0) missing.push(`${b.id} ${c}`);
      }
    });
    // El agua quieta y el pozo pueden no tener luz; el resto, todo.
    expect(missing.filter((m) => !/^(open_water|pit|deep_sea|sea|lava) /.test(m))).toEqual([]);
  });

  it('cada pareja tiene sus 15 máscaras y 4 esquinas, con orilla; el agua, sus fotogramas', () => {
    const edges = png('art/terreno/bordes.png');
    const rims = png('art/terreno/bordes-orilla.png');
    for (const pair of TILESET.detail.pairs) {
      expect(opaque(edges, 0, pair.row)).toBe(0);
      for (let col = 1; col < EDGE_COLUMNS; col++) {
        expect(opaque(edges, col, pair.row)).toBeGreaterThan(0);
        expect(opaque(rims, col, pair.row)).toBeGreaterThan(0);
      }
    }
    const water = png('art/terreno/agua.png');
    for (let c = 0; c < TILESET.detail.waterFrames * 2; c++) {
      expect(opaque(water, c, 0)).toBeGreaterThan(0);
    }
  });

  it('aclarar va hacia el blanco sin pasarse', () => {
    expect(lightenColor(0x000000, 0.3)).toBe(0x4d4d4d);
    expect(lightenColor(0xffffff, 0.3)).toBe(0xffffff);
    expect(lightenColor(0x102030, 0)).toBe(0x102030);
  });
});

describe('horneado de cerca: solo lo que se ve', () => {
  const d = rules.surface.lod.detail;

  it('se funde de fadeFrom a from y se ve entero a 48 px por casilla', () => {
    expect(detailAlpha(d.fadeFrom, d)).toBe(0);
    expect(detailAlpha((d.fadeFrom + d.from) / 2, d)).toBeCloseTo(0.5);
    expect(detailAlpha(d.from, d)).toBe(1);
    expect(d.px).toBe(TILESET.atlas.biomes48!.tile);
    expect(d.from).toBeLessThanOrEqual(rules.surface.lod.maxCell);
  });

  it('el tope de memoria cabe en un móvil (≤ 32 MB) y alcanza para la pantalla más ancha', () => {
    const bytes = d.maxChunks * (d.chunk * d.px) ** 2 * 4;
    expect(bytes).toBeLessThanOrEqual(32 * 1024 * 1024);
    // La pantalla lógica más ancha (640 × VIEW_H) con la casilla más pequeña que lo enseña.
    const spots = visibleDetail(
      { cell: d.fadeFrom + 0.5, top: -3.3, scroll: 7.7, viewW: 640, viewH: Math.max(VIEW_H, 256) },
      192,
      96,
      d.chunk,
    );
    expect(new Set(spots.map((s) => s.chunk)).size).toBeLessThanOrEqual(d.maxChunks);
  });

  it('los trozos cubren la pantalla sin rendijas ni encimas, también al dar la vuelta', () => {
    const v = { cell: 37.3, top: -120.4, scroll: 189.6, viewW: 600, viewH: 256 };
    const spots = visibleDetail(v, 192, 96, 8);
    const hits = new Uint8Array(600 * 256);
    for (const s of spots) {
      for (let y = Math.max(0, s.y); y < Math.min(256, s.y + s.h); y++) {
        for (let x = Math.max(0, s.x); x < Math.min(600, s.x + s.w); x++) hits[y * 600 + x]!++;
      }
    }
    expect(hits.every((h) => h === 1)).toBe(true);
    // El borde derecho del mapa (columna 191) y el izquierdo (0) salen los dos.
    const { across } = detailGrid(192, 96, 8);
    const ci = new Set(spots.map((s) => s.chunk % across));
    expect(ci.has(across - 1) && ci.has(0)).toBe(true);
  });

  it('las casillas de un trozo y su firma, que cambia solo si cambia una de ellas', () => {
    expect(detailCells(0, 20, 10, 8)).toHaveLength(64);
    expect(detailCells(2, 20, 10, 8)).toHaveLength(4 * 8); // el último de la fila es estrecho
    const sig = new Uint32Array(200).map((_, k) => k * 7);
    const a = detailSigs(sig, 20, 10, 8);
    sig[199] = 1;
    const b = detailSigs(sig, 20, 10, 8);
    const changed = [...a.keys()].filter((c) => a[c] !== b[c]);
    expect(changed).toEqual([5]);
  });

  it('hornea primero lo que falta, con su tope por fotograma, y suelta lo menos usado', () => {
    const sigs = new Uint32Array(100).fill(1);
    const baked = new Map<number, BakedDetail>([
      [1, { sig: 0, used: 5 }], // viejo y a la vista
      [50, { sig: 1, used: 2 }], // fuera de la vista, el menos usado
      [60, { sig: 1, used: 4 }], // fuera de la vista
    ]);
    const small = { ...d, perFrame: 2, maxChunks: 4 };
    const plan = planDetail([1, 2, 3, 2], baked, sigs, small);
    expect(plan.show).toBe(true);
    expect(plan.bake).toEqual([2, 3]);
    expect(plan.evict).toEqual([50]);
    const later = planDetail([1, 2, 3], new Map([...baked, [2, { sig: 1, used: 6 }], [3, { sig: 1, used: 6 }]]), sigs, small);
    expect(later.bake).toEqual([1]);
    // Si se ven más trozos de los que caben, no se pinta (queda el suelo de 16 px).
    expect(planDetail([1, 2, 3, 4, 5], baked, sigs, small).show).toBe(false);
  });
});
