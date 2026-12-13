// data/tileset.json: qué tile de qué hoja dibuja cada cosa de la superficie. Aquí se leen los
// nombres a casillas y rectángulos de la hoja y se comprueba que todo lo que se nombra existe (los
// tiles, los roles de la paleta, los biomas de surface.json). Puro: no importa pixi.js.
import tilesetJson from '../../../../data/tileset.json';

export interface AtlasDef {
  file: string;
  tile: number;
  margin: number;
  spacing: number;
  cols: number;
  rows: number;
}

/** Una casilla de la hoja: [columna, fila], o con `todo` si el diseñador debe revisarla. */
export type NameEntry = [number, number] | { at: [number, number]; todo?: boolean };

export interface BiomeTiles {
  fill: string;
  props: string[];
  propDensity: number;
}

export interface ShadingDef {
  levels: Record<string, number>;
  slope: number;
  min: number;
  max: number;
}

/** Una pareja de borde a 48 px: qué entra en la casilla y de qué color es su orilla. */
export interface DetailPair {
  id: string;
  /** Fila de edges48 y rims48. */
  row: number;
  /** Bioma de surface.json cuya textura entra en la casilla. */
  other: string;
  /** La orilla toma el color de la casilla («own») o el de lo que entra («other»), × rimShade. */
  rim: 'own' | 'other';
  rimShade: number;
  /** Lleva espuma (fila foamRow) por encima, con sus mismas columnas. */
  foam?: boolean;
  /** Lo que entra es agua que se mueve: lleva las olas de water48, recortadas por el borde. */
  waves?: boolean;
}

/** El suelo a 48 px (fase 11): hojas de art/terreno/ y cómo se tiñen. */
export interface DetailDef {
  variants: number;
  dark: number;
  light: number;
  pairs: DetailPair[];
  foamRow: number;
  waterFrames: number;
  waterShade: number;
  waterLight: string;
  /** Bioma cuyo dibujo lleva una casilla de río. */
  riverBiome: string;
}

export interface TilesetData {
  atlas: Record<string, AtlasDef>;
  detail: DetailDef;
  names: Record<string, NameEntry>;
  biomes: Record<string, BiomeTiles>;
  water: { deep: string; coast: string; frames: string[]; framesPerSecond: number; foam: string };
  edges: { set: string; mode: string; pairs: Array<[string, string]> };
  shading: ShadingDef;
  cities: Record<string, string[]>;
  life: Record<string, string | string[] | null>;
  effects: Record<string, string | string[]>;
}

export const TILESET = tilesetJson as unknown as TilesetData;

/** La casilla [columna, fila] de un nombre de la hoja de Kenney. */
export function nameCell(data: TilesetData, name: string): [number, number] | null {
  const e = data.names[name];
  if (!e) return null;
  return Array.isArray(e) ? e : e.at;
}

/** Rectángulo en píxeles de una casilla de una hoja. */
export function cellRect(atlas: AtlasDef, col: number, row: number) {
  const step = atlas.tile + atlas.spacing;
  return {
    x: atlas.margin + col * step,
    y: atlas.margin + row * step,
    w: atlas.tile,
    h: atlas.tile,
  };
}

/** Todas las referencias «hoja:nombre» que hay en el archivo (fuera de names y atlas). */
export function tileRefs(data: TilesetData): string[] {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === 'string') {
      if (/^(kenney|terrain):/.test(v)) out.push(v);
    } else if (Array.isArray(v)) {
      v.forEach(walk);
    } else if (v && typeof v === 'object') {
      Object.values(v).forEach(walk);
    }
  };
  for (const [key, value] of Object.entries(data)) {
    if (key !== 'names' && key !== 'atlas') walk(value);
  }
  return out;
}

/** Los nombres de la hoja a los que apunta una referencia (con «*», todos los que empiezan así). */
export function resolveRef(data: TilesetData, ref: string): string[] {
  const [sheet, name = ''] = ref.split(':');
  if (sheet !== 'kenney') return [];
  if (!name.endsWith('*')) return data.names[name] ? [name] : [];
  const prefix = name.slice(0, -1);
  return Object.keys(data.names).filter((n) => n.startsWith(prefix));
}

/** Lo que el diseñador tiene que revisar: los nombres marcados con `todo`. */
export function todoNames(data: TilesetData): string[] {
  return Object.entries(data.names)
    .filter(([, e]) => !Array.isArray(e) && e.todo)
    .map(([n]) => n);
}

export interface TilesetContext {
  /** Roles de data/palette.json. */
  roles: ReadonlySet<string>;
  /** Biomas de data/surface.json. */
  biomes: readonly string[];
  /** Etapas de data/surface.json (stages). */
  stages: readonly string[];
}

/** Problemas del tileset (vacío si está bien). */
export function validateTileset(data: TilesetData, ctx: TilesetContext): string[] {
  const errors: string[] = [];
  const kenney = data.atlas.kenney;
  if (!kenney) errors.push('falta el atlas «kenney»');
  for (const [name, e] of Object.entries(data.names)) {
    const [c, r] = Array.isArray(e) ? e : (e?.at ?? [-1, -1]);
    if (kenney && (c < 0 || r < 0 || c >= kenney.cols || r >= kenney.rows)) {
      errors.push(`«${name}» cae fuera de la hoja: [${c}, ${r}]`);
    }
  }
  for (const ref of tileRefs(data)) {
    const [sheet] = ref.split(':');
    if (!data.atlas[sheet!]) errors.push(`«${ref}» usa la hoja «${sheet}», que no existe`);
    else if (sheet === 'kenney' && resolveRef(data, ref).length === 0) {
      errors.push(`«${ref}» no está en names`);
    }
  }
  const role = (r: string, where: string) => {
    if (!ctx.roles.has(r)) errors.push(`${where}: el rol «${r}» no está en la paleta`);
  };
  for (const [id, b] of Object.entries(data.biomes)) {
    role(b.fill, `bioma «${id}»`);
    if (!(b.propDensity >= 0 && b.propDensity <= 1)) {
      errors.push(`bioma «${id}»: propDensity fuera de 0..1`);
    }
    if (!ctx.biomes.includes(id)) errors.push(`el bioma «${id}» no está en surface.json`);
  }
  for (const id of ctx.biomes) {
    if (!data.biomes[id]) errors.push(`falta el bioma «${id}» de surface.json`);
  }
  role(data.water.deep, 'agua');
  role(data.water.coast, 'agua');
  errors.push(...validateDetail(data, ctx));
  for (const stage of ctx.stages) {
    if (!data.cities[stage]) errors.push(`falta el tile de ciudad de la etapa «${stage}»`);
  }
  const s = data.shading;
  for (const level of ['deep', 'coast', 'plain', 'mountain']) {
    if (!(s.levels[level]! > 0)) errors.push(`sombreado: falta el nivel «${level}»`);
  }
  if (!(s.min > 0 && s.max >= s.min)) errors.push('sombreado: min y max no valen');
  return errors;
}

/** Problemas del suelo a 48 px: hojas que cuadran con los biomas, parejas y variantes. */
function validateDetail(data: TilesetData, ctx: TilesetContext): string[] {
  const errors: string[] = [];
  const d = data.detail;
  const { biomes48, edges48, rims48, water48 } = data.atlas;
  if (!d || !biomes48 || !edges48 || !rims48 || !water48) return ['falta el suelo a 48 px'];
  if (biomes48.rows !== ctx.biomes.length) errors.push('biomes48: una fila por bioma');
  if (biomes48.cols !== d.variants * 2) errors.push('biomes48: sombra y luz de cada variante');
  if (water48.cols !== d.waterFrames * 2) errors.push('water48: sombra y luz de cada fotograma');
  if (edges48.cols !== 20 || rims48.cols !== 20) errors.push('bordes: 16 máscaras y 4 esquinas');
  if (rims48.rows !== edges48.rows) errors.push('rims48 y edges48 con las mismas filas');
  if (!(d.dark > 0 && d.dark < 1 && d.light > 0 && d.light < 1)) errors.push('dark y light en 0..1');
  for (const p of d.pairs) {
    if (!(p.row >= 0 && p.row < edges48.rows)) errors.push(`pareja «${p.id}»: fila fuera`);
    if (!ctx.biomes.includes(p.other)) errors.push(`pareja «${p.id}»: «${p.other}» no es bioma`);
    if (!(p.rimShade > 0)) errors.push(`pareja «${p.id}»: rimShade`);
  }
  if (!(d.foamRow >= 0 && d.foamRow < edges48.rows)) errors.push('foamRow fuera de edges48');
  if (!ctx.biomes.includes(d.riverBiome)) errors.push(`riverBiome «${d.riverBiome}» no es bioma`);
  if (!ctx.roles.has(d.waterLight)) errors.push(`el rol «${d.waterLight}» no está en la paleta`);
  return errors;
}
