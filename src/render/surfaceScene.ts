// La superficie de un planeta lista para dibujar: terreno, mar teñido por los microbios, pastos y
// bosques, territorios con su frontera y las ciudades. La usan la vista de superficie y el mini
// mapa de la ficha (su miniatura). Se guarda en caché: el terreno solo se rehace si cambia el
// planeta y la vida solo si cambia algo que se ve. Lo que se dibuja encima en cada fotograma está
// en render/surface/ (una cosa por módulo).
import type { Rules } from '../rules/config';
import { glowsThroughIce, stageIndex } from '../rules/life';
import { hasAir, liveCracks } from '../rules/moonGlow';
import { isStyledMoon } from '../rules/surface';
import { surfaceDecor, type SurfaceDecor } from '../rules/surfaceDecor';
import { SURFACE, type SurfaceMap } from '../rules/surface';
import { surfaceWithClimate } from '../rules/surfaceClimate';
import {
  LIFE_LOOK,
  isBorder,
  stageLookAt,
  lifeLayer,
  type LifeLayer,
  type StageLook,
} from '../rules/surfaceLife';
import { findCiv } from '../sim/civ';
import { isUnderIce } from '../sim/moonLife';
import { inFallout, type Planet } from '../sim/planets';
import { findBody, type World } from '../sim/state';
import { lifeKey, scorched, surfaceInputOf, surfaceKey, surfaceLifeInput } from '../sim/surface';
import { paletteColor } from './civLayer';

/** Una civilización vista en la superficie: su color y cómo son sus ciudades. */
export interface SceneCiv {
  color: string;
  look: StageLook | null;
  /** Etapas desde Tribus (0: Tribus). */
  rel: number;
  /** Raza (data/races.json): de ella salen los edificios del plano (rules/settlementLayout.ts). */
  race?: string;
}

export interface SurfaceScene {
  key: string;
  map: SurfaceMap;
  layer: LifeLayer;
  /** Color final de cada casilla (sin noche ni ciudades). */
  colors: string[];
  civs: Map<number, SceneCiv>;
  /** Radiactivo tras una guerra nuclear. */
  fallout: boolean;
  /** Quemado por una supernova cercana o un rayo gamma (marrón y sin plantas). */
  scorched?: boolean;
  /** Ciudades con su tamaño, campos, caminos, puertos, peces y manadas. */
  decor: SurfaceDecor;
  /** Casillas de mar con microbios (las que brillan). */
  microbeTiles: number[];
  /** Luna seca (rules/moonSurfaces/): sin nubes ni mar propio. */
  dryMoon?: boolean;
  /** Grietas de una luna helada por las que brilla la vida de debajo (render/moonGlow.ts). */
  glowTiles?: number[];
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mezcla dos colores: t = 0 es `a`, t = 1 es `b`. */
export function mixColor(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const c = (x: number, y: number) => Math.round(x + (y - x) * t);
  return `#${((1 << 24) | (c(ar, br) << 16) | (c(ag, bg) << 8) | c(ab, bb)).toString(16).slice(1)}`;
}

/** Los colores de cada casilla: bioma, vida encima y el tinte de su dueño. */
export function sceneColors(
  map: SurfaceMap,
  layer: LifeLayer,
  civs: Map<number, SceneCiv>,
  fallout = false,
  decor?: SurfaceDecor,
  scorched = false,
): string[] {
  const palette = map.banded
    ? (SURFACE.bands[map.type] ?? SURFACE.bands.gas_giant ?? ['#e0a050'])
    : SURFACE.biomes.map((b) => b.color);
  const out: string[] = [];
  for (let k = 0; k < map.biome.length; k++) {
    let color = palette[map.biome[k]!] ?? '#000000';
    if (!map.banded) {
      if (layer.microbes[k]) color = mixColor(color, LIFE_LOOK.microbeTint, LIFE_LOOK.tintShare);
      const g = layer.growth[k]!;
      if (g >= 0) color = SURFACE.biomes[g]?.color ?? color;
      if (layer.rivers?.[k]) color = LIFE_LOOK.river;
      const civ = layer.owner[k] ? civs.get(layer.owner[k]!) : undefined;
      const border = !!civ && isBorder(layer, map, k);
      if (civ) color = border ? civ.color : mixColor(color, civ.color, LIFE_LOOK.territoryShare);
      // Lo que construyen (la frontera sigue viéndose encima).
      if (decor && !border) {
        const town = decor.urban[k] ? civs.get(decor.urban[k]!) : undefined;
        if (decor.urban[k]) color = mixColor(LIFE_LOOK.urban, town?.color ?? LIFE_LOOK.urban, 0.3);
        else if (decor.roads[k]) color = LIFE_LOOK.road;
        else if (decor.fields[k]) color = LIFE_LOOK.field;
      }
      // Tras una guerra nuclear, la tierra queda de un tono enfermizo mientras dura la radiación.
      if (fallout && map.rel[k]! >= 0) {
        color = mixColor(color, LIFE_LOOK.falloutTint, LIFE_LOOK.falloutShare);
      }
      // Tras una supernova o un rayo gamma, todo queda marrón y quemado (también el mar).
      if (scorched) color = mixColor(color, LIFE_LOOK.scorchTint, LIFE_LOOK.scorchShare);
    }
    out.push(color);
  }
  if (decor) for (const port of decor.ports) out[port.tile] = LIFE_LOOK.port;
  return out;
}

/** Colores y aspecto de cada civilización que vive en el planeta. */
function civsOf(world: World, rules: Rules, layer: LifeLayer): Map<number, SceneCiv> {
  const out = new Map<number, SceneCiv>();
  const civFrom = stageIndex(rules.life.civFrom, rules);
  for (const c of layer.cities) {
    if (out.has(c.civId)) continue;
    const civ = findCiv(world, c.civId);
    out.set(c.civId, {
      color: civ ? paletteColor(civ.flag.colors[0]) : '#c8c8c8',
      look: civ ? stageLookAt(rules.life.stages, civ.stage) : null,
      rel: civ ? civ.stage - civFrom : 0,
      ...(civ ? { race: civ.race } : {}),
    });
  }
  return out;
}

const cache = new Map<number, SurfaceScene>();
const mapCache = new Map<number, { key: string; map: SurfaceMap }>();
/** Planetas que se guardan en caché a la vez (el que se mira y el de la ficha, de sobra). */
// Con zoom, la vista de sistema enseña la superficie de varios planetas a la vez (planetGlobe.ts).
const CACHED = 12;

/** Veces que se ha rehecho una escena (para comprobar que no se rehace en cada fotograma). */
export let sceneBuilds = 0;

function remember<T>(m: Map<number, T>, id: number, value: T): void {
  m.delete(id);
  m.set(id, value);
  while (m.size > CACHED) m.delete(m.keys().next().value as number);
}

/** La última escena hecha de ese planeta, aunque ya no esté al día (null si no hay ninguna). */
export function lastScene(planetId: number): SurfaceScene | null {
  return cache.get(planetId) ?? null;
}

/** La escena del planeta tal como está ahora (null si ya no tiene estrella). */
export function sceneOf(world: World, rules: Rules, p: Planet): SurfaceScene | null {
  const host = findBody(world, p.hostId);
  if (!host) return null;
  const input = surfaceInputOf(world, rules, p, host);
  const mapKey = surfaceKey(input);
  let base = mapCache.get(p.id);
  if (base?.key !== mapKey) {
    base = { key: mapKey, map: surfaceWithClimate(input, rules.surface) };
    remember(mapCache, p.id, base);
  }
  const lifeIn = surfaceLifeInput(world, rules, p);
  const civStages = lifeIn.peoples
    .map(
      (pp) =>
        `${pp.civId}:${findCiv(world, pp.civId)?.stage}:${findCiv(world, pp.civId)?.flag.colors[0]}`,
    )
    .join(',');
  const fallout = inFallout(world, p);
  const burnt = scorched(world, p);
  // Bajo el hielo, la vida se ve por las grietas desde la etapa en que brilla (y sin aire, no junto
  // al agua abierta).
  const glow =
    isUnderIce(p) && p.life !== null && glowsThroughIce(p.life.stage, rules)
      ? hasAir(p.bars.gases)
        ? 'A'
        : 'G'
      : '';
  const key = `${mapKey}#${lifeKey(lifeIn, base.map)}#${civStages}#${fallout ? 'F' : ''}${burnt ? 'S' : ''}${glow}`;
  const cached = cache.get(p.id);
  if (cached?.key === key) return cached;
  sceneBuilds++;
  const layer = lifeLayer(base.map, lifeIn, rules.surface);
  const civs = civsOf(world, rules, layer);
  const decor = surfaceDecor(
    base.map,
    layer,
    (id) => civs.get(id) ?? null,
    world.mapSeed,
    p.id,
    rules.surface.life,
    lifeIn.complex > 0,
    SURFACE.biomes,
    rules.surface.levels,
    rules.surface.rivers.fieldReach,
  );
  const colors = sceneColors(base.map, layer, civs, fallout, decor, burnt);
  const microbeTiles: number[] = [];
  for (let k = 0; k < layer.microbes.length; k++) if (layer.microbes[k]) microbeTiles.push(k);
  const scene = {
    key,
    map: base.map,
    layer,
    colors,
    civs,
    fallout,
    scorched: burnt,
    decor,
    microbeTiles,
    ...(isStyledMoon(p.type) ? { dryMoon: true } : {}),
    ...(glow ? { glowTiles: liveCracks(base.map, glow === 'A') } : {}),
  };
  remember(cache, p.id, scene);
  return scene;
}

/** Dónde dibujar: esquina, píxeles por casilla y columna del borde izquierdo (decimal). */
export interface SceneFrame {
  x: number;
  y: number;
  /** Píxeles por casilla en horizontal y en vertical (la miniatura no es cuadrada). */
  cw: number;
  ch: number;
  /** Columna en el borde izquierdo y ancho visible en píxeles (se repite si da la vuelta). */
  scroll: number;
  width: number;
}

/** La columna de pantalla de la casilla k (o las varias, si el mapa se repite a lo ancho). */
export function columnsOf(k: number, map: SurfaceMap, f: SceneFrame): number[] {
  const i = k % map.cols;
  const mapW = map.cols * f.cw;
  let x = (((i - f.scroll) % map.cols) + map.cols) % map.cols;
  x *= f.cw;
  const out: number[] = [];
  for (; x < f.width; x += mapW) out.push(Math.round(f.x + x));
  return out;
}
