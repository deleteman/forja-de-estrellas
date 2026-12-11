// Pinceles de terreno (fase 5, sección 7 del GDD): lo que el jugador pinta en la superficie se
// guarda como ediciones (planet.surface) y tiene efecto real en el planeta. La barra de agua se
// recalcula para que cuadre con el mar que queda (y con ella el tipo del planeta y la condición de
// agua de la vida), un volcán añade roca y gases, y una civilización que se queda sin tierra se
// ahoga. Cada herramienta es una entrada de SURFACE_TOOLS: añadir una no toca nada más.
import type { Rules } from '../rules/config';
import { BAR_KEYS, normalizeBars, type Bars } from '../rules/planets';
import {
  editIsSea,
  editedHeight,
  isSeaLevel,
  levelHeight,
  nextLevel,
  tileLevel,
  waterForSeaFraction,
  type SurfaceMap,
} from '../rules/surface';
import { landmasses } from '../rules/landmasses';
import { hasAir } from '../rules/moonGlow';
import { moonSurfaceStyle } from '../rules/moonSurfaces/registry';
import { planetCivIds } from './civ';
import { endLife } from './lifeState';
import { isUnderIce, markOceanFound } from './moonLife';
import { planetName, rememberPlanet, reclassify, type Planet } from './planets';
import { emit, findBody, type World } from './state';
import { planetSurface } from './surface';

/** Una herramienta de terreno: qué deja en cada casilla y qué añade al planeta. */
export interface SurfaceTool {
  /** El código nuevo de la casilla k (un bioma), o null si ahí no hace nada. */
  edit?(map: SurfaceMap, k: number): string | null;
  /** Relieve: sube (+1) o baja (−1) un nivel cada casilla (llano → montaña, costa → fosa...). */
  step?: 1 | -1;
  /** Lo que suma a las barras por cada casilla cambiada (de rules.json). */
  bars?(rules: Rules): Partial<Bars>;
}

const isSea = (map: SurfaceMap, k: number) => map.rel[k]! < 0;
/** Solo sobre tierra: pintar un bioma de tierra en el mar no hace nada. */
const onLand = (id: string) => (map: SurfaceMap, k: number) => (isSea(map, k) ? null : id);

export const SURFACE_TOOLS: Record<string, SurfaceTool> = {
  /** Subir: fosa → costa → llano → montaña, un nivel por pasada. */
  raise: { step: 1 },
  /** Hundir: montaña → llano → costa → fosa. */
  sink: { step: -1 },
  forest: { edit: onLand('forest') },
  desert: { edit: onLand('desert') },
  /** Hielo: nieve en tierra y mar helado en el mar. */
  ice: { edit: (map, k) => (isSea(map, k) ? 'sea_ice' : 'snow') },
  /** Volcán: levanta una montaña humeante (también en el mar: una isla). */
  volcano: {
    edit: () => 'volcano',
    bars: (rules) => rules.surface.volcanoBars,
  },
};

/** Lo que pasó al pintar. */
export interface PaintResult {
  /** Casillas que cambiaron. */
  tiles: number;
  /** El planeta cambió de tipo (rocoso ↔ oceánico...). */
  typeChanged: boolean;
  /** Una civilización se quedó sin tierra y se ahogó. */
  flooded: boolean;
}

const NOTHING: PaintResult = { tiles: 0, typeChanged: false, flooded: false };

/** Las barras con el agua fijada en `water` y el resto repartido en lo que queda. */
export function withWater(bars: Bars, water: number): Bars {
  const rest = normalizeBars({ ...bars, water: 0 });
  const w = Math.min(1, Math.max(0, water));
  const out = { ...rest, water: w };
  for (const k of BAR_KEYS) if (k !== 'water') out[k] = rest[k] * (1 - w);
  return out;
}

/** Pinta con la herramienta `toolId` las casillas `tiles` del planeta. */
export function paintSurface(
  world: World,
  rules: Rules,
  p: Planet,
  toolId: string,
  tiles: readonly number[],
): PaintResult {
  const tool = SURFACE_TOOLS[toolId];
  const host = findBody(world, p.hostId);
  if (!tool || !host || p.cls === 'giant') return NOTHING;
  const map = planetSurface(world, rules, p, host);
  const n = map.rel.length;
  const edits = { ...(p.surface ?? {}) };
  const relief = { ...(p.relief ?? {}) };
  const s = rules.surface;
  let changed = 0;
  let sea = map.seaCount;
  // Qué es tierra después de pintar (el resto del mapa no cambia: el nivel del mar se queda).
  const land = new Uint8Array(n);
  for (let k = 0; k < n; k++) land[k] = map.rel[k]! >= 0 ? 1 : 0;
  for (const k of tiles) {
    if (!(k >= 0 && k < n)) continue;
    if (tool.step) {
      const next = nextLevel(tileLevel(map.rel[k]!, s), tool.step);
      if (!next) continue;
      relief[k] = next;
      // Lo pintado que la sacaría de su nivel (un volcán, mar sobre tierra...) se va.
      const code = edits[k];
      if (
        code !== undefined &&
        tileLevel(editedHeight(levelHeight(next, s), code, s), s) !== next
      ) {
        delete edits[k];
      }
      changed++;
      sea += (isSeaLevel(next) ? 1 : 0) - (isSea(map, k) ? 1 : 0);
      land[k] = isSeaLevel(next) ? 0 : 1;
      continue;
    }
    const code = tool.edit?.(map, k) ?? null;
    if (code === null || edits[k] === code) continue;
    edits[k] = code;
    // Un bioma de mar en tierra subida a mano (o al revés): el relieve deja de mandar.
    if (relief[k] && isSeaLevel(relief[k]) !== editIsSea(code)) delete relief[k];
    changed++;
    sea += (editIsSea(code) ? 1 : 0) - (isSea(map, k) ? 1 : 0);
    land[k] = editIsSea(code) ? 0 : 1;
  }
  if (changed === 0) return NOTHING;
  // Un planeta sin tierra al que se le sube tierra (para Arquitecto de continentes).
  if (map.seaCount >= n && sea < n) p.builtLand = true;
  p.surface = edits;
  if (Object.keys(relief).length > 0) p.relief = relief;
  else delete p.relief;

  // Lo que añade la herramienta, y luego el agua justa para el mar que ha quedado: así el nivel
  // del mar no se mueve y solo cambia lo pintado.
  let bars = p.bars;
  const extra = tool.bars?.(rules);
  if (extra) {
    bars = { ...bars };
    for (const k of BAR_KEYS) bars[k] += (extra[k] ?? 0) * changed;
  }
  // Si el mar no cambia, el agua tampoco (aunque no cuadre al millonésimo con las casillas). En
  // una luna seca, lo hundido no es mar de la barra: el agua (si hay) sigue bajo el hielo.
  const style = moonSurfaceStyle(p.type);
  const water =
    style || sea === map.seaCount ? p.bars.water : waterForSeaFraction(sea / n, rules.surface);
  p.bars = withWater(bars, water);

  const before = p.type;
  reclassify(world, rules, p, host, 'surface');
  emit(world, {
    type: 'surface_edited',
    id: p.id,
    hostId: p.hostId,
    tool: toolId,
    tiles: changed,
    // Masas de tierra que quedan (Pangea, Archipiélago); una luna seca no tiene continentes.
    ...(style ? {} : landmasses(land, map.cols, map.rows, rules.surface.minIslandTiles)),
    x: host.x,
    y: host.y,
  });
  if (style?.ice && sea > map.seaCount) openIce(world, p, sea - map.seaCount);
  const flooded = sea >= n && drown(world, rules, p);
  return { tiles: changed, typeChanged: p.type !== before, flooded };
}

/**
 * Hundir hasta el agua abre el hielo de una luna helada (anexo 1 § 2): con océano debajo, se ve el
 * océano (`moon_ocean_found` por `opened`); sin aire, el agua hierve en el vacío y la vida de las
 * grietas de alrededor muere (se deriva de lo abierto: render/moonGlow.ts). Historia y `ice_opened`.
 */
function openIce(world: World, p: Planet, tiles: number): void {
  const ocean = isUnderIce(p);
  const killed = ocean && p.life !== null && !hasAir(p.bars.gases);
  rememberPlanet(p, { year: world.year, kind: 'ice_opened', from: killed ? 'killed' : undefined });
  const host = findBody(world, p.hostId);
  emit(world, {
    type: 'ice_opened',
    id: p.id,
    planetId: p.hostPlanetId,
    hostId: p.hostId,
    tiles,
    ocean,
    killed,
    name: planetName(p),
    x: host?.x,
    y: host?.y,
  });
  if (ocean) markOceanFound(world, p, 'opened');
}

/** Sin una casilla de tierra, la civilización del planeta se ahoga, y con ella su vida. */
function drown(world: World, rules: Rules, p: Planet): boolean {
  if (!p.life || planetCivIds(p).length === 0) return false;
  endLife(world, rules, p, 'flood');
  return true;
}
