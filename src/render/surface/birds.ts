// Bandadas de aves que vuelan en V sobre los bosques (con vida compleja).
import { birdDots } from '../../rules/surfaceDecor';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { faunaDot } from './fauna';
import { hitsGroup, type SurfaceEntity } from './types';

export const birds: SurfaceEntity = {
  id: 'birds',
  layer: 'under',
  draw(env) {
    for (const c of env.scene.decor.birds) {
      if (!faunaDot(env.fauna, `flock:${c}`)) continue;
      for (const [dx, dy] of birdDots(c, env.time)) env.at(c, dx, dy, LIFE_LOOK.bird);
    }
  },
  describe(scene, x, y, time, env) {
    const hit = scene.decor.birds.some((c) =>
      hitsGroup(c, birdDots(c, time), x, y, scene.map.cols, env.reach),
    );
    return hit ? 'Bandada de aves' : null;
  },
};
