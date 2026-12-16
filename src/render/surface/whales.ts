// Ballenas en mar abierto: solo se ven cuando salen a respirar, y echan un chorro de agua.
import { whaleAt } from '../../rules/surfaceDecor';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { faunaDot } from './fauna';
import { hitsGroup, type SurfaceEntity } from './types';

export const whales: SurfaceEntity = {
  id: 'whales',
  layer: 'under',
  draw(env) {
    for (const c of env.scene.decor.whales) {
      if (!faunaDot(env.fauna, `pod:${c}`)) continue;
      const w = whaleAt(c, env.time);
      if (!w) continue;
      for (const [dx, dy] of w.body) env.at(c, dx, dy, LIFE_LOOK.whale);
      if (w.spout) env.at(c, w.spout[0], w.spout[1], LIFE_LOOK.spout);
    }
  },
  describe(scene, x, y, time, env) {
    const hit = scene.decor.whales.some((c) => {
      const w = whaleAt(c, time);
      return !!w && hitsGroup(c, w.body, x, y, scene.map.cols, env.reach);
    });
    return hit ? 'Ballenas' : null;
  },
};
