// Caminos entre las ciudades de una civilización; desde la Electrónica, con farolas de noche.
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { sceneTiles, tileOf, type SurfaceEntity } from './types';

export const roads: SurfaceEntity = {
  id: 'roads',
  glow: true,
  layer: 'over',
  draw(env) {
    const { scene } = env;
    let lit = false;
    for (const civ of scene.civs.values()) if (civ.look?.roadLights) lit = true;
    if (!lit) return;
    const { roads: road } = scene.decor;
    // Una farola cada dos casillas de camino; de cerca (con el plano de los pueblos), una farola
    // de verdad y no un cuadro que crece con la casilla.
    const size = env.towns ? Math.max(1, Math.round(env.frame.cw / 16)) : env.unit;
    for (const k of sceneTiles(scene, 'roadLights', (t) => road[t] === 1 && t % 2 === 0)) {
      if (env.isNight(k % scene.map.cols)) env.at(k, 0, 0, LIFE_LOOK.roadLight, size);
    }
  },
  describe(scene, x, y, _time, env) {
    const k = tileOf(scene, x, y);
    if (k === null || !scene.decor.roads[k]) return null;
    const owner = env.civName(scene.layer.owner[k]!);
    return owner ? `Camino · ${owner}` : 'Camino';
  },
};
