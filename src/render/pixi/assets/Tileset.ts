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

export interface TilesetData {
  atlas: Record<string, AtlasDef>;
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
