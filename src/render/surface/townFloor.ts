// El suelo de los pueblos de cerca (fase 11, paso 4 de docs/fases/fase-11-suelo48.md), compuesto
// solo con las hojas pregeneradas de art/terreno/pueblo/ (ver su LEEME), como pueblo-vista.png:
// suelos teñidos con los tres tonos de data/buildings.json `grounds` y muestreados por texel de su
// casilla, piezas de borde blando (camino sobre suelo, suelo sobre hierba), calles con bordillo y
// raya por máscara de lados, la plaza, la fogata y la sombra al pie de cada edificio y objeto. La
// hierba no se pinta: es el suelo de 48 px de debajo (transparente aquí). Puro: escribe RGBA.
import { BUILDINGS, KIND, type SettlementPlan } from '../../rules/settlementLayout';

/** Una hoja (o un lienzo) RGBA en memoria, sin premultiplicar. */
export interface Rgba {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Las hojas de art/terreno/pueblo/ que usa el suelo. */
export interface TownSheets {
  /** suelos.png: una fila por suelo (FLOORS) y VARIANTS × (sombra, luz) columnas de una casilla. */
  floors: Rgba;
  /** calles.png: fila 0 bordillo, fila 1 raya; 16 columnas por máscara de lados con calle. */
  streets: Rgba;
  /** bordes.png: EDGE_ROWS × 20 piezas de una subcelda (máscara de lados y 4 esquinas). */
  edges: Rgba;
  /** plaza.png: sombra y luz de la plaza entera. */
  plaza: Rgba;
  /** fogata.png, a color. */
  fire: Rgba;
  /** sombras.png: una fila por ancho de pie (SHADOW_ROWS), blancas. */
  shadows: Rgba;
}

/** Las filas de suelos.png, en su orden (scripts/sprites/terreno_pueblo.py `SUELOS`). */
export const FLOORS = [
  'tierra',
  'empedrado',
  'adoquin',
  'baldosa_oscura',
  'baldosa_clara',
  'asfalto',
];
/** Qué suelo dibuja cada `pattern` de buildings.json `grounds` (las calles van en asfalto). */
export const PATTERN_FLOOR: Record<string, string> = {
  dirt: 'tierra',
  cobble: 'empedrado',
  tiles: 'baldosa_oscura',
};
export const STREET_FLOOR = 'asfalto';
/** Variantes de cada suelo (columnas de dos en dos) y de cada pieza de borde. */
export const VARIANTS = 3;
export const EDGE_VARIANTS = 2;
/** Primera fila de bordes.png de cada pieza: camino sobre suelo y suelo sobre hierba. */
export const EDGE_ROWS = { path: 0, grass: 2 } as const;
/** Filas de sombras.png: edificios de 1 a 12 subceldas de ancho y objetos de 1 a 3. */
export const SHADOW_ROWS = { buildings: 12, props: 3 } as const;
/** Columnas de las esquinas de dentro (NE, SE, SO, NO) en bordes.png. */
const CORNER_COLS = 16;

const SIDES: ReadonlyArray<[number, number, number]> = [
  [1, 0, -1],
  [2, 1, 0],
  [4, 0, 1],
  [8, -1, 0],
];
const CORNERS: ReadonlyArray<[number, number, number]> = [
  [CORNER_COLS, 1, -1],
  [CORNER_COLS + 1, 1, 1],
  [CORNER_COLS + 2, -1, 1],
  [CORNER_COLS + 3, -1, -1],
];

// ---------------------------------------------------------------- el aspecto de cada etapa

interface GroundLook {
  pattern: string;
  colors: [string, string, string];
}

/** Lo que dice buildings.json `grounds` de una etapa. */
export interface StageGround {
  ground: GroundLook;
  path: GroundLook;
  plaza: GroundLook;
  street?: { colors: [string, string, string]; curb: string; mark: string | null };
}

interface GroundsData {
  shadow: { color: string; alpha: number };
  [stage: string]: StageGround | { color: string; alpha: number } | string;
}

const GROUNDS = (BUILDINGS as unknown as { grounds: GroundsData }).grounds;

/** El suelo de una etapa (el de la última que lo tenga, si esa no). */
export function stageGround(stage: string, stageIds: readonly string[]): StageGround {
  for (let i = stageIds.indexOf(stage); i >= 0; i--) {
    const g = GROUNDS[stageIds[i]!];
    if (g && typeof g === 'object' && 'ground' in g) return g;
  }
  return GROUNDS.tribes as StageGround;
}

/** Un suelo ya resuelto: su fila de suelos.png y sus tres tonos (0xRRGGBB). */
export interface Floor {
  row: number;
  base: number;
  dark: number;
  light: number;
}

/** Lo que necesita el horneado de una etapa, con los colores ya ajustados. */
export interface TownLook {
  ground: Floor;
  path: Floor;
  plaza: Floor;
  street: Floor | null;
  curb: number;
  mark: number | null;
  shadow: number;
  shadowAlpha: number;
}

const parseHex = (hex: string) => parseInt(hex.slice(1, 7), 16) || 0;

/**
 * El aspecto del suelo de una etapa. `snap` ajusta cada color (en Pixi, a la paleta); sin él, el hex
 * tal cual.
 */
export function townLook(
  stage: string,
  stageIds: readonly string[],
  snap: (hex: string) => number = parseHex,
): TownLook {
  const g = stageGround(stage, stageIds);
  const floor = (name: string, colors: readonly string[]): Floor => ({
    row: Math.max(0, FLOORS.indexOf(name)),
    dark: snap(colors[0]!),
    base: snap(colors[1]!),
    light: snap(colors[2]!),
  });
  const of = (l: GroundLook) => floor(PATTERN_FLOOR[l.pattern] ?? FLOORS[0]!, l.colors);
  return {
    ground: of(g.ground),
    path: of(g.path),
    plaza: of(g.plaza),
    street: g.street ? floor(STREET_FLOOR, g.street.colors) : null,
    curb: snap(g.street?.curb ?? g.ground.colors[2]),
    mark: g.street?.mark ? snap(g.street.mark) : null,
    shadow: snap(GROUNDS.shadow.color),
    shadowAlpha: GROUNDS.shadow.alpha,
  };
}

// ---------------------------------------------------------------- el horneado

/** Dónde va un plano: la esquina de su casilla central en `out` y esa casilla en el mapa. */
export interface TownPlace {
  plan: SettlementPlan;
  look: TownLook;
  /** Texel de `out` de la esquina de arriba a la izquierda de la casilla central. */
  ox: number;
  oy: number;
  /** La casilla central (columna, fila) y el ancho del mapa (las variantes siguen a la casilla). */
  ci: number;
  cj: number;
  cols: number;
}

/** Lado en texeles de una casilla de las hojas (una casilla de suelos.png). */
export function sheetTile(s: TownSheets): number {
  return s.floors.width / (VARIANTS * 2);
}

const OPAQUE = 128;
const on = (s: Rgba, x: number, y: number) => s.rgba[(y * s.width + x) * 4 + 3]! >= OPAQUE;

/** Rango (mayor = encima) de cada tipo de subcelda en los bordes blandos; -1 = no entra. */
function rank(k: number): number {
  if (k === KIND.nature) return 0;
  if (k === KIND.ground || k === KIND.building) return 1;
  if (k === KIND.path || k === KIND.plaza) return 2;
  return -1;
}

/** El trozo opaco de cada fila de sombras.png (x, y, ancho, alto), una vez por hoja. */
const shadowBoxes = new WeakMap<Rgba, Array<[number, number, number, number]>>();

function shadowBox(s: Rgba, row: number): [number, number, number, number] | null {
  let boxes = shadowBoxes.get(s);
  if (!boxes) {
    boxes = [];
    const rows = SHADOW_ROWS.buildings + SHADOW_ROWS.props;
    const h = s.height / rows;
    for (let r = 0; r < rows; r++) {
      let x0 = Infinity;
      let x1 = -1;
      let y0 = Infinity;
      let y1 = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < s.width; x++) {
          if (!on(s, x, r * h + y)) continue;
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
      }
      boxes.push(x1 < 0 ? [0, 0, 0, 0] : [x0, r * h + y0, x1 - x0 + 1, y1 - y0 + 1]);
    }
    shadowBoxes.set(s, boxes);
  }
  const b = boxes[row];
  return b && b[2] > 0 ? b : null;
}

/**
 * Pinta el suelo del plano en `out` (solo lo que cae dentro). Devuelve si pintó algún texel. Lo que
 * no es del pueblo (hierba sin borde, agua) queda como estaba.
 */
export function paintTown(out: Rgba, sheets: TownSheets, p: TownPlace): boolean {
  const g = p.plan.ground;
  if (!g) return false;
  const S = p.plan.sub;
  const tile = sheetTile(sheets);
  const t = tile / S;
  const { look } = p;
  const W = out.width;
  const H = out.height;
  let painted = false;

  const put = (x: number, y: number, c: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    out.rgba[i] = (c >> 16) & 255;
    out.rgba[i + 1] = (c >> 8) & 255;
    out.rgba[i + 2] = c & 255;
    out.rgba[i + 3] = 255;
    painted = true;
  };
  const kindAt = (cx: number, cy: number) =>
    cx < 0 || cy < 0 || cx >= g.w || cy >= g.h ? KIND.out : g.kind[cy * g.w + cx]!;
  const floorOf = (k: number): Floor =>
    k === KIND.path
      ? look.path
      : k === KIND.plaza
        ? look.plaza
        : k === KIND.street
          ? (look.street ?? look.ground)
          : look.ground;
  const mod = (a: number, n: number) => ((a % n) + n) % n;

  /** El texel (lx, ly) de la subcelda (x, y) del plano con el suelo `f`; `mask` dice cuáles. */
  const floorTexels = (
    f: Floor,
    x: number,
    y: number,
    mask?: (lx: number, ly: number) => boolean,
  ) => {
    const tx0 = p.ox + x * t;
    const ty0 = p.oy + y * t;
    // La casilla del mapa de esta subcelda y su variante (como pueblo-vista.png).
    const ti = mod(p.ci + Math.floor(x / S), p.cols);
    const tj = p.cj + Math.floor(y / S);
    const v = mod(ti * 5 + tj * 3, VARIANTS);
    const sx = mod(x, S) * t;
    const sy = mod(y, S) * t;
    const shadowX = v * 2 * tile;
    const lightX = shadowX + tile;
    const rowY = f.row * tile;
    for (let ly = 0; ly < t; ly++) {
      for (let lx = 0; lx < t; lx++) {
        if (mask && !mask(lx, ly)) continue;
        const fx = sx + lx;
        const fy = rowY + sy + ly;
        const c = on(sheets.floors, shadowX + fx, fy)
          ? f.dark
          : on(sheets.floors, lightX + fx, fy)
            ? f.light
            : f.base;
        put(tx0 + lx, ty0 + ly, c);
      }
    }
  };

  for (let cy = 0; cy < g.h; cy++) {
    for (let cx = 0; cx < g.w; cx++) {
      const own = kindAt(cx, cy);
      if (own === KIND.out) continue;
      const x = g.x + cx;
      const y = g.y + cy;
      const tx0 = p.ox + x * t;
      const ty0 = p.oy + y * t;
      if (tx0 >= W || ty0 >= H || tx0 + t <= 0 || ty0 + t <= 0) continue;
      if (own !== KIND.nature) floorTexels(floorOf(own), x, y);
      if (own === KIND.street) {
        // Bordillo en los lados sin calle y raya en los tramos rectos.
        let m = 0;
        for (const [bit, dx, dy] of SIDES) if (kindAt(cx + dx, cy + dy) === KIND.street) m |= bit;
        const piece = (row: number, c: number) => {
          for (let ly = 0; ly < t; ly++) {
            for (let lx = 0; lx < t; lx++) {
              if (on(sheets.streets, m * t + lx, row * t + ly)) put(tx0 + lx, ty0 + ly, c);
            }
          }
        };
        piece(0, look.curb);
        if (look.mark !== null) piece(1, look.mark);
        continue;
      }
      // Bordes blandos: lo de rango mayor de alrededor entra en esta subcelda con su suelo.
      const mine = rank(own);
      const uppers = new Set<number>();
      for (const [, dx, dy] of [...SIDES, ...CORNERS]) {
        const k = kindAt(cx + dx, cy + dy);
        if (rank(k) > mine) uppers.add(k);
      }
      if (uppers.size === 0) continue;
      const row =
        (own === KIND.nature ? EDGE_ROWS.grass : EDGE_ROWS.path) + mod(x + y, EDGE_VARIANTS);
      for (const u of [...uppers].sort((a, b) => rank(a) - rank(b))) {
        const cols: number[] = [];
        let m = 0;
        for (const [bit, dx, dy] of SIDES) if (kindAt(cx + dx, cy + dy) === u) m |= bit;
        if (m) cols.push(m);
        for (const [col, dx, dy] of CORNERS) {
          if (
            kindAt(cx + dx, cy + dy) === u &&
            kindAt(cx + dx, cy) !== u &&
            kindAt(cx, cy + dy) !== u
          ) {
            cols.push(col);
          }
        }
        for (const col of cols) {
          floorTexels(floorOf(u), x, y, (lx, ly) => on(sheets.edges, col * t + lx, row * t + ly));
        }
      }
    }
  }

  // La plaza (su dibujo encima de su suelo) y la fogata, a color.
  const pw = sheets.plaza.width / 2;
  const ph = sheets.plaza.height;
  for (const f of p.plan.features) {
    const x0 = p.ox + f.x * t;
    const y0 = p.oy + f.y * t;
    if (f.kind === 'plaza') {
      for (let y = 0; y < Math.min(ph, f.h * t); y++) {
        for (let x = 0; x < Math.min(pw, f.w * t); x++) {
          if (on(sheets.plaza, x, y)) put(x0 + x, y0 + y, look.plaza.dark);
          else if (on(sheets.plaza, pw + x, y)) put(x0 + x, y0 + y, look.plaza.light);
        }
      }
    } else if (f.kind === 'fire') {
      const fire = sheets.fire;
      const fx = x0 + Math.floor((f.w * t - fire.width) / 2);
      const fy = y0 + Math.floor((f.h * t - fire.height) / 2);
      for (let y = 0; y < fire.height; y++) {
        for (let x = 0; x < fire.width; x++) {
          const i = (y * fire.width + x) * 4;
          if (fire.rgba[i + 3]! < OPAQUE) continue;
          put(fx + x, fy + y, (fire.rgba[i]! << 16) | (fire.rgba[i + 1]! << 8) | fire.rgba[i + 2]!);
        }
      }
    }
  }

  // Sombras al pie: el color de `shadow` con su alfa, encima de lo que haya (también la hierba).
  const a = look.shadowAlpha;
  const sr = (look.shadow >> 16) & 255;
  const sg = (look.shadow >> 8) & 255;
  const sb = look.shadow & 255;
  const shade = (x: number, y: number, w: number, h: number, row: number) => {
    const box = shadowBox(sheets.shadows, row);
    if (!box) return;
    const [bx, by, bw, bh] = box;
    const x0 = p.ox + x * t + Math.floor((w * t - bw) / 2);
    const y0 = p.oy + (y + h) * t - Math.floor(bh / 2) - 1;
    for (let j = 0; j < bh; j++) {
      for (let i = 0; i < bw; i++) {
        const X = x0 + i;
        const Y = y0 + j;
        if (X < 0 || Y < 0 || X >= W || Y >= H || !on(sheets.shadows, bx + i, by + j)) continue;
        const o = (Y * W + X) * 4;
        const da = out.rgba[o + 3]! / 255;
        const oa = a + da * (1 - a);
        out.rgba[o] = Math.round((sr * a + out.rgba[o]! * da * (1 - a)) / oa);
        out.rgba[o + 1] = Math.round((sg * a + out.rgba[o + 1]! * da * (1 - a)) / oa);
        out.rgba[o + 2] = Math.round((sb * a + out.rgba[o + 2]! * da * (1 - a)) / oa);
        out.rgba[o + 3] = Math.round(oa * 255);
        painted = true;
      }
    }
  };
  const clamp = (v: number, n: number) => Math.min(n, Math.max(1, v));
  for (const b of p.plan.buildings)
    shade(b.x, b.y, b.w, b.h, clamp(b.w, SHADOW_ROWS.buildings) - 1);
  for (const q of p.plan.props) {
    shade(q.x, q.y, q.w, q.h, SHADOW_ROWS.buildings + clamp(q.w, SHADOW_ROWS.props) - 1);
  }
  return painted;
}
