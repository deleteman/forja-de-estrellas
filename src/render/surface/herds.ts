// Manadas que pastan y se mueven despacio por el pasto y el resto de la tierra (con vida compleja).
// De cerca, las que se ven una a una (fauna.ts) ya no son puntos.
import { herdDots } from '../../rules/surfaceDecor';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { faunaDot } from './fauna';
import { creatureDot, hitsGroup, type SurfaceEntity } from './types';

export const herds: SurfaceEntity = {
  id: 'herds',
  layer: 'under',
  draw(env) {
    const size = creatureDot(env.unit);
    const { herds, wild } = env.scene.decor;
    for (const list of [herds, wild]) {
      for (const c of list) {
        if (!faunaDot(env.fauna, `herd:${c}`)) continue;
        for (const [dx, dy] of herdDots(c, env.time)) env.at(c, dx, dy, LIFE_LOOK.herd, size);
      }
    }
  },
  describe(scene, x, y, time, env) {
    const hit = [...scene.decor.herds, ...scene.decor.wild].some((c) =>
      hitsGroup(c, herdDots(c, time), x, y, scene.map.cols, env.reach),
    );
    return hit ? 'Manada de animales' : null;
  },
};
