// La superficie de un planeta lista para dibujar: terreno, mar teñido por los microbios, pastos y
// bosques, territorios con su frontera y las ciudades. La usan la vista de superficie y el mini
// mapa de la ficha (su miniatura). Se guarda en caché: el terreno solo se rehace si cambia el
// planeta y la vida solo si cambia algo que se ve. Encima, cada fotograma, van las ciudades, sus
// luces de noche, el humo, los satélites y las naves.
import type { Rules } from '../rules/config';
import { stageAt } from '../rules/life';
import { SURFACE, generateSurface, type SurfaceMap } from '../rules/surface';
import {
  LIFE_LOOK,
  STAGE_LOOKS,
  isBorder,
  lifeLayer,
  type City,
  type LifeLayer,
  type StageLook,
} from '../rules/surfaceLife';
import { findCiv } from '../sim/civ';
import { inFallout, type Planet } from '../sim/planets';
import { findBody, type World } from '../sim/state';
import { lifeKey, surfaceInputOf, surfaceKey, surfaceLifeInput } from '../sim/surface';
import { paletteColor } from './civLayer';

/** Una civilización vista en la superficie: su color y cómo son sus ciudades. */
export interface SceneCiv {
  color: string;
  look: StageLook | null;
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
      const civ = layer.owner[k] ? civs.get(layer.owner[k]!) : undefined;
      if (civ) {
        color = isBorder(layer, map, k)
          ? civ.color
          : mixColor(color, civ.color, LIFE_LOOK.territoryShare);
      }
      // Tras una guerra nuclear, la tierra queda de un tono enfermizo mientras dura la radiación.
      if (fallout && map.rel[k]! >= 0) {
        color = mixColor(color, LIFE_LOOK.falloutTint, LIFE_LOOK.falloutShare);
      }
    }
    out.push(color);
  }
  return out;
}

/** Colores y aspecto de cada civilización que vive en el planeta. */
function civsOf(world: World, rules: Rules, layer: LifeLayer): Map<number, SceneCiv> {
  const out = new Map<number, SceneCiv>();
  for (const c of layer.cities) {
    if (out.has(c.civId)) continue;
    const civ = findCiv(world, c.civId);
    const stage = civ ? stageAt(civ.stage, rules)?.id : undefined;
    out.set(c.civId, {
      color: civ ? paletteColor(civ.flag.colors[0]) : '#c8c8c8',
      look: (stage && STAGE_LOOKS[stage]) || null,
    });
  }
  return out;
}

const cache = new Map<number, SurfaceScene>();
const mapCache = new Map<number, { key: string; map: SurfaceMap }>();
/** Planetas que se guardan en caché a la vez (el que se mira y el de la ficha, de sobra). */
const CACHED = 4;

/** Veces que se ha rehecho una escena (para comprobar que no se rehace en cada fotograma). */
export let sceneBuilds = 0;

function remember<T>(m: Map<number, T>, id: number, value: T): void {
  m.delete(id);
  m.set(id, value);
  while (m.size > CACHED) m.delete(m.keys().next().value as number);
}

/** La escena del planeta tal como está ahora (null si ya no tiene estrella). */
export function sceneOf(world: World, rules: Rules, p: Planet): SurfaceScene | null {
  const host = findBody(world, p.hostId);
  if (!host) return null;
  const input = surfaceInputOf(world, rules, p, host);
  const mapKey = surfaceKey(input);
  let base = mapCache.get(p.id);
  if (base?.key !== mapKey) {
    base = { key: mapKey, map: generateSurface(input, rules.surface) };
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
  const key = `${mapKey}#${lifeKey(lifeIn, base.map)}#${civStages}#${fallout ? 'F' : ''}`;
  const cached = cache.get(p.id);
  if (cached?.key === key) return cached;
  sceneBuilds++;
  const layer = lifeLayer(base.map, lifeIn, rules.surface);
  const civs = civsOf(world, rules, layer);
  const colors = sceneColors(base.map, layer, civs, fallout);
  const scene = { key, map: base.map, layer, colors, civs, fallout };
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
function columnsOf(k: number, map: SurfaceMap, f: SceneFrame): number[] {
  const i = k % map.cols;
  const mapW = map.cols * f.cw;
  let x = (((i - f.scroll) % map.cols) + map.cols) % map.cols;
  x *= f.cw;
  const out: number[] = [];
  for (; x < f.width; x += mapW) out.push(Math.round(f.x + x));
  return out;
}

/**
 * Ciudades y lo que hacen, encima de la superficie: un punto del color de su civilización (más
 * grande cuanto más avanzada), luces en la cara de noche, humo, satélites y naves.
 */
export function drawCities(
  ctx: CanvasRenderingContext2D,
  scene: SurfaceScene,
  f: SceneFrame,
  time: number,
  isNight: (col: number) => boolean,
): void {
  const { map } = scene;
  const unit = Math.max(1, Math.round(Math.min(f.cw, f.ch) / 4));
  scene.layer.cities.forEach((c: City, n) => {
    const civ = scene.civs.get(c.civId);
    const look = civ?.look;
    const size = Math.max(1, Math.min(3, look?.size ?? 1));
    const px = Math.max(1, Math.round(Math.min(f.cw, f.ch) * (0.3 + size * 0.23)));
    const y = Math.round(f.y + Math.floor(c.tile / map.cols) * f.ch + (f.ch - px) / 2);
    for (const sx of columnsOf(c.tile, map, f)) {
      const x = Math.round(sx + (f.cw - px) / 2);
      // Un borde oscuro para que se vea sobre su propio territorio (si hay sitio).
      if (px >= 2) {
        ctx.fillStyle = '#10121e';
        ctx.fillRect(x - 1, y - 1, px + 2, px + 2);
      }
      ctx.fillStyle = civ?.color ?? '#c8c8c8';
      ctx.fillRect(x, y, px, px);
      if (c.capital && px >= 3) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + Math.floor(px / 2), y + Math.floor(px / 2), 1, 1);
      }
      if (look && isNight(c.tile % map.cols)) {
        ctx.fillStyle = look.light;
        ctx.fillRect(x, y, unit, unit);
        if (size >= 2) ctx.fillRect(x + px - unit, y + px - unit, unit, unit);
      }
      if (look?.smoke) {
        const rise = ((time * 2 + n) % 3) * unit;
        ctx.fillStyle = 'rgba(170, 170, 170, 0.7)';
        ctx.fillRect(x + px - unit, y - unit - Math.round(rise), unit, unit);
      }
    }
  });
  const looks = [...scene.civs.values()].map((c) => c.look);
  const mapH = map.rows * f.ch;
  if (looks.some((l) => l?.satellites)) {
    ctx.fillStyle = '#ffffff';
    for (let s = 0; s < 2; s++) {
      const u = (time * (0.15 + s * 0.07) + s * 0.5) % 1;
      ctx.fillRect(
        Math.round(f.x + u * f.width),
        Math.round(f.y + (s ? mapH - 2 * unit : unit)),
        unit,
        unit,
      );
    }
  }
  const shipper = scene.layer.cities.filter((c) => scene.civs.get(c.civId)?.look?.ships);
  if (shipper.length > 0) {
    const c = shipper[Math.floor(time) % shipper.length]!;
    const up = (time % 1) * mapH;
    const y = f.y + Math.floor(c.tile / map.cols) * f.ch - up;
    ctx.fillStyle = scene.civs.get(c.civId)?.color ?? '#ffffff';
    for (const x of columnsOf(c.tile, map, f)) {
      if (y >= f.y) ctx.fillRect(x + Math.floor(f.cw / 2), Math.round(y), unit, unit * 2);
    }
  }
}
