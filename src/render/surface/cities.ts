// El icono de cada ciudad, encima del mapa: una tienda en Tribus, chozas en Metales, un pueblo y
// luego una ciudad con torres; ventanas encendidas de noche y una bandera en la capital. Encima,
// el humo de las industriales, los satélites y las naves que despegan. La Galáctica (`dome`,
// `beacon` en surface.json) vive bajo una cúpula de cristal y cada ciudad tiene una baliza que late.
import { LIFE_LOOK, type StageLook } from '../../rules/surfaceLife';
import { columnsOf } from '../surfaceScene';
import type { DrawEnv, SurfaceEntity } from './types';

/**
 * Dibujos de ciudad, de la más pequeña a la más grande. C: color de su civilización, T: tienda,
 * B: edificio, D: sombra o puerta, W: ventana (encendida de noche).
 */
export const CITY_SHAPES: readonly (readonly string[])[] = [
  ['..C..', '.TTT.', 'TTDTT'],
  ['.CC.CC.', 'CCCCCCC', 'BDB.BDB'],
  ['..BB...', 'C.BW.BB', 'BBBBCBW', 'BWBWBBB'],
  ['...B....', '..BW..B.', 'B.BB.BW.', 'BWBBCBBB', 'BBWBBWBB'],
];

/** La ciudad bajo la cúpula (G: el cristal, del color de su baliza). */
export const DOME_SHAPE: readonly string[] = [
  '...GGG...',
  '..G.B.G..',
  '.G.BWB.G.',
  '.GBWBWBG.',
  'BBBBCBBBB',
];

/** El dibujo de una ciudad según sus etapas desde Tribus (y su aspecto, si lo tiene). */
export function cityShape(rel: number, look?: StageLook | null): readonly string[] {
  if (look?.dome) return DOME_SHAPE;
  if (rel <= 0) return CITY_SHAPES[0]!;
  if (rel === 1) return CITY_SHAPES[1]!;
  if (rel <= 3) return CITY_SHAPES[2]!;
  return CITY_SHAPES[3]!;
}

function drawShape(
  env: DrawEnv,
  shape: readonly string[],
  x: number,
  y: number,
  civColor: string,
  night: boolean,
  glass = LIFE_LOOK.window,
): void {
  const { ctx, unit } = env;
  const colors: Record<string, string> = {
    G: glass,
    C: civColor,
    T: LIFE_LOOK.tent,
    B: LIFE_LOOK.building,
    D: LIFE_LOOK.buildingDark,
    W: night ? LIFE_LOOK.window : LIFE_LOOK.buildingDark,
  };
  // Sombra oscura detrás, para que se lea sobre cualquier terreno.
  ctx.fillStyle = '#10121e';
  shape.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== '.') ctx.fillRect(x + (i + 1) * unit, y + (j + 1) * unit, unit, unit);
    }
  });
  shape.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const color = colors[row[i]!];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x + i * unit, y + j * unit, unit, unit);
    }
  });
}

/** Alto de la baliza en unidades y lo que dura un latido (segundos). */
const BEACON_HEIGHT = 4;
const BEACON_PERIOD = 1.6;

/**
 * Brillo de cada punto de la baliza en el instante `time` (de abajo arriba): una onda de luz que
 * sube por la columna. `offset` desfasa una ciudad de otra.
 */
export function beaconAlphas(time: number, offset: number): number[] {
  const phase = ((time + offset) / BEACON_PERIOD) % 1;
  return Array.from({ length: BEACON_HEIGHT }, (_, k) => {
    const d = Math.abs(phase * BEACON_HEIGHT - k);
    return Math.max(0.15, 1 - d * 0.6);
  });
}

function drawBeacon(env: DrawEnv, x: number, y: number, color: string, time: number, n: number) {
  const { ctx, unit } = env;
  ctx.fillStyle = color;
  beaconAlphas(time, n * 0.37).forEach((a, k) => {
    ctx.globalAlpha = a;
    ctx.fillRect(x, y - (k + 1) * unit, unit, unit);
  });
  ctx.globalAlpha = 1;
}

/** Fotogramas del humo con tiles (data/tileset.json, effects.smoke). */
const SMOKE_TILES = ['smoke_1', 'smoke_2'];

/**
 * Una bocanada de humo que sube: un tile de humo que cambia de dibujo si hay tiles, un punto si
 * no. `phase` avanza 1 por cada bocanada; (sx, tileTop) es la esquina de la casilla en pantalla.
 */
function drawSmoke(
  env: DrawEnv,
  x: number,
  y: number,
  phase: number,
  sx: number,
  tileTop: number,
): void {
  const { ctx, unit, frame: f } = env;
  const rise = (phase % 3) * unit;
  if (env.tiled && env.painter) {
    // Sale por encima de la casilla y se aclara al subir.
    const name = SMOKE_TILES[Math.floor(phase) % SMOKE_TILES.length]!;
    const top = Math.round(tileTop - f.ch * 0.75 - rise);
    const alpha = 0.8 * (1 - (phase % 3) / 3);
    if (env.painter.tile(name, sx, top, f.cw, LIFE_LOOK.smoke, alpha)) return;
  }
  ctx.globalAlpha = 0.7;
  ctx.fillStyle = LIFE_LOOK.smoke;
  ctx.fillRect(x, y - Math.round(rise), unit, unit);
  ctx.globalAlpha = 1;
}

export const cities: SurfaceEntity = {
  id: 'cities',
  layer: 'over',
  draw(env) {
    const { scene, frame: f, time, unit, ctx } = env;
    const { map } = scene;
    // De cerca el plano del pueblo (buildings.ts) ocupa su sitio: ni el icono ni lo que va encima
    // de él (bandera, baliza, humo), que crecen con la casilla y lo taparían.
    const planned = (env.towns?.alpha ?? 0) >= 0.5;
    scene.layer.cities.forEach((c, n) => {
      if (planned) return;
      const civ = scene.civs.get(c.civId);
      const shape = cityShape(civ?.rel ?? 0, civ?.look);
      const w = shape[0]!.length * unit;
      const h = shape.length * unit;
      const night = env.isNight(c.tile % map.cols);
      const tileTop = f.y + Math.floor(c.tile / map.cols) * f.ch;
      const y = Math.round(f.y + Math.floor(c.tile / map.cols) * f.ch + f.ch / 2 - h / 2);
      for (const sx of columnsOf(c.tile, map, f)) {
        const x = Math.round(sx + f.cw / 2 - w / 2);
        // Con tiles, la ciudad ya está en el suelo (el tile de su etapa, de su color).
        const glass = civ?.look?.beacon ?? LIFE_LOOK.window;
        if (!env.tiled) drawShape(env, shape, x, y, civ?.color ?? '#c8c8c8', night, glass);
        if (civ?.look?.beacon) {
          drawBeacon(env, Math.round(sx + f.cw / 2 - unit / 2), y, civ.look.beacon, time, n);
        }
        if (c.capital) {
          // Bandera: un mástil y un trapo dorado encima.
          ctx.fillStyle = LIFE_LOOK.buildingDark;
          ctx.fillRect(x, y - 2 * unit, unit, 2 * unit);
          ctx.fillStyle = LIFE_LOOK.flag;
          ctx.fillRect(x + unit, y - 2 * unit, unit * 2, unit);
        }
        if (civ?.look?.smoke) drawSmoke(env, x + w - unit, y - unit, time * 2 + n, sx, tileTop);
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
  },
};
