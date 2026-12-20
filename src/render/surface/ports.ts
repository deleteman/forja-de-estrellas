// Puertos de las ciudades de costa (desde la Edad de los metales), con un barco que da vueltas
// en el mar abierto más cercano (rules/shore.ts): nunca sobre la orilla ni la tierra.
import { rules as RULES } from '../../rules/config';
import {
  boatLoop,
  loopPoint,
  openWaterNear,
  openWater,
  wakeRipples,
  type BoatLoop,
  type BoatRules,
} from '../../rules/shore';
import type { SurfaceMap } from '../../rules/surface';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { columnsOf } from '../surfaceScene';
import { hitsGroup, tileOf, type DrawEnv, type SurfaceEntity } from './types';

/** La vuelta del barco de cada puerto (null: no hay mar abierto cerca), por mapa. */
type Route = { home: [number, number]; loop: BoatLoop } | null;
const routes = new WeakMap<SurfaceMap, Map<number, Route>>();

function routeOf(map: SurfaceMap, port: number, boat: BoatRules): Route {
  let byPort = routes.get(map);
  if (!byPort) routes.set(map, (byPort = new Map()));
  let route = byPort.get(port);
  if (route === undefined) {
    const { cols, rows } = map;
    const isSea = (k: number) => map.rel[k]! < 0;
    const home = openWaterNear(isSea, cols, rows, port, boat.shore, boat.reach);
    route = home && { home, loop: boatLoop(isSea, cols, rows, home, boat) };
    byPort.set(port, route);
  }
  return route;
}

/**
 * Dónde va el barco de un puerto en el momento `time` (desplazamiento en casillas desde el centro
 * del puerto), o null si no tiene mar abierto a `boat.reach` casillas.
 */
export function boatAt(
  map: SurfaceMap,
  port: number,
  time: number,
  boat: BoatRules = RULES.surface.life.boat,
): [number, number] | null {
  const route = routeOf(map, port, boat);
  if (!route) return null;
  const { cols } = map;
  const angle = time * boat.turn + (port % 97) * 0.37;
  const [x, y] = loopPoint(route.home, route.loop, angle, boat);
  return [x - ((port % cols) + 0.5), y - (Math.floor(port / cols) + 0.5)];
}

/**
 * La estela: ondas que salen de donde pasó el barco y se abren en elipse mientras se apagan,
 * hechas de píxeles del tamaño del dibujo. Lo que cae cerca de la tierra no se pinta.
 */
function drawWake(env: DrawEnv, port: number): void {
  const boat = RULES.surface.life.boat;
  const w = boat.wake;
  const { scene, frame: f, ctx } = env;
  const { map } = scene;
  const isSea = (k: number) => map.rel[k]! < 0;
  const px = Math.max(1, Math.round(w.size * f.cw));
  const pi = port % map.cols;
  const pj = Math.floor(port / map.cols);
  const before = ctx.globalAlpha;
  ctx.fillStyle = LIFE_LOOK.wake;
  for (const r of wakeRipples(env.time, boat)) {
    const at = boatAt(map, port, env.time - r.ago);
    if (!at) continue;
    const cx = pi + 0.5 + at[0];
    // Con el dibujo del barco, desde su casco (debajo del centro); con el puntito, desde él.
    const cy = pj + 0.5 + at[1] + (env.tiled ? w.hull : 0);
    const rx = r.radius;
    const ry = r.radius * w.flatten;
    // Tantos puntos como píxeles tiene el contorno, para que la onda sea una línea seguida.
    const n = Math.max(8, Math.ceil((Math.PI * (rx + ry) * f.cw) / px));
    ctx.globalAlpha = before * r.alpha;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = cx + Math.cos(a) * rx;
      const y = cy + Math.sin(a) * ry;
      if (!openWater(isSea, map.cols, map.rows, x, y, w.shore)) continue;
      for (const sx of columnsOf(port, map, f)) {
        const ox = Math.floor((sx + (x - pi) * f.cw) / px) * px;
        const oy = Math.floor((f.y + y * f.ch) / px) * px;
        ctx.fillRect(ox, oy, px, px);
      }
    }
  }
  ctx.globalAlpha = before;
}

export const ports: SurfaceEntity = {
  id: 'ports',
  layer: 'under',
  draw(env) {
    const { scene, frame: f } = env;
    const { cols } = scene.map;
    for (const port of scene.decor.ports) {
      const at = boatAt(scene.map, port.tile, env.time);
      if (!at) continue;
      const [dx, dy] = at;
      drawWake(env, port.tile);
      // Con tiles, el barco de la hoja; si no (o no está), el puntito de siempre.
      if (env.tiled && env.painter) {
        const y = Math.round(f.y + (Math.floor(port.tile / cols) + 0.5 + dy) * f.ch - f.ch / 2);
        let drawn = false;
        for (const sx of columnsOf(port.tile, scene.map, f)) {
          const x = Math.round(sx + dx * f.cw);
          drawn = env.painter.tile('boat', x, y, f.cw, LIFE_LOOK.boat) || drawn;
        }
        if (drawn) continue;
      }
      env.at(port.tile, dx, dy, LIFE_LOOK.boat, env.unit * 2);
    }
  },
  describe(scene, x, y, time, env) {
    const { cols } = scene.map;
    const boat = scene.decor.ports.find((p) => {
      const at = boatAt(scene.map, p.tile, time);
      return at !== null && hitsGroup(p.tile, [at], x, y, cols, env.reach);
    });
    if (boat) return `Barco · ${env.civName(boat.civId) ?? '?'}`;
    const k = tileOf(scene, x, y);
    const port = scene.decor.ports.find((p) => p.tile === k);
    return port ? `Puerto · ${env.civName(port.civId) ?? '?'}` : null;
  },
};
