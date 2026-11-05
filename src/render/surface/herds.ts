// Manadas que pastan y se mueven despacio por el pasto (con vida compleja).
import { herdDots } from '../../rules/surfaceDecor';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { hitsGroup, type SurfaceEntity } from './types';

export const herds: SurfaceEntity = {
  id: 'herds',
  layer: 'under',
  draw(env) {
    for (const c of env.scene.decor.herds) {
      for (const [dx, dy] of herdDots(c, env.time)) env.at(c, dx, dy, LIFE_LOOK.herd);
    }
  },
  describe(scene, x, y, time, env) {
    const hit = scene.decor.herds.some((c) =>
      hitsGroup(c, herdDots(c, time), x, y, scene.map.cols, env.reach),
    );
    return hit ? 'Manada de animales' : null;
  },
};
