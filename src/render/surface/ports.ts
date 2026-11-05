// Puertos de las ciudades de costa (desde la Edad de los metales), con un barco que da vueltas.
import { fishDots } from '../../rules/surfaceDecor';
import { LIFE_LOOK } from '../../rules/surfaceLife';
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
    for (const port of env.scene.decor.ports) {
      const [dx, dy] = boatAt(port.tile, env.time);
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
