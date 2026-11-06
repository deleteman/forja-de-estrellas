// Puertos de las ciudades de costa (desde la Edad de los metales), con un barco que da vueltas.
import { fishDots } from '../../rules/surfaceDecor';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { columnsOf } from '../surfaceScene';
import { hitsGroup, tileOf, type SurfaceEntity } from './types';

/** Dónde va el barco de un puerto en el momento `time` (desplazamiento en casillas). */
export function boatAt(port: number, time: number): [number, number] {
  const [dx, dy] = fishDots(port, time * 0.4, 1)[0]!;
  return [dx * 1.6, dy * 1.6];
}

export const ports: SurfaceEntity = {
  id: 'ports',
  layer: 'under',
  draw(env) {
    const { scene, frame: f } = env;
    const { cols } = scene.map;
    for (const port of scene.decor.ports) {
      const [dx, dy] = boatAt(port.tile, env.time);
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
    const boat = scene.decor.ports.find((p) =>
      hitsGroup(p.tile, [boatAt(p.tile, time)], x, y, cols, env.reach),
    );
    if (boat) return `Barco · ${env.civName(boat.civId) ?? '?'}`;
    const k = tileOf(scene, x, y);
    const port = scene.decor.ports.find((p) => p.tile === k);
    return port ? `Puerto · ${env.civName(port.civId) ?? '?'}` : null;
  },
};
