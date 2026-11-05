// El icono de cada ciudad, encima del mapa: una tienda en Tribus, chozas en Metales, un pueblo y
// luego una ciudad con torres; ventanas encendidas de noche y una bandera en la capital. Encima,
// el humo de las industriales, los satélites y las naves que despegan.
import { LIFE_LOOK } from '../../rules/surfaceLife';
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

/** El dibujo de una ciudad según sus etapas desde Tribus. */
export function cityShape(rel: number): readonly string[] {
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
): void {
  const { ctx, unit } = env;
  const colors: Record<string, string> = {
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

export const cities: SurfaceEntity = {
  id: 'cities',
  layer: 'over',
  draw(env) {
    const { scene, frame: f, time, unit, ctx } = env;
    const { map } = scene;
    scene.layer.cities.forEach((c, n) => {
      const civ = scene.civs.get(c.civId);
      const shape = cityShape(civ?.rel ?? 0);
      const w = shape[0]!.length * unit;
      const h = shape.length * unit;
      const night = env.isNight(c.tile % map.cols);
      const y = Math.round(f.y + Math.floor(c.tile / map.cols) * f.ch + f.ch / 2 - h / 2);
      for (const sx of columnsOf(c.tile, map, f)) {
        const x = Math.round(sx + f.cw / 2 - w / 2);
        drawShape(env, shape, x, y, civ?.color ?? '#c8c8c8', night);
        if (c.capital) {
          // Bandera: un mástil y un trapo dorado encima.
          ctx.fillStyle = LIFE_LOOK.buildingDark;
          ctx.fillRect(x, y - 2 * unit, unit, 2 * unit);
          ctx.fillStyle = LIFE_LOOK.flag;
          ctx.fillRect(x + unit, y - 2 * unit, unit * 2, unit);
        }
        if (civ?.look?.smoke) {
          const rise = ((time * 2 + n) % 3) * unit;
          ctx.globalAlpha = 0.7;
          ctx.fillStyle = LIFE_LOOK.smoke;
          ctx.fillRect(x + w - unit, y - unit - Math.round(rise), unit, unit);
          ctx.globalAlpha = 1;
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
  },
};
