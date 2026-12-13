// El mar con microbios brilla a ratos: cada trocito a su ritmo, una fracción a la vez. Es un
// puntito (`creatureDot`): sin tope crecía con el zoom y de cerca eran cuadrados de 16 px.
import { shimmerOn, tileHash } from '../../rules/surfaceDecor';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { creatureDot, type SurfaceEntity } from './types';

export const shimmer: SurfaceEntity = {
  id: 'shimmer',
  layer: 'under',
  draw(env) {
    const { scene } = env;
    if (env.shimmerShare <= 0) return;
    for (const k of scene.microbeTiles) {
      if (!shimmerOn(k, env.time, env.shimmerShare)) continue;
      const h = tileHash(scene.map.cols, scene.map.rows, k, 3);
      env.at(k, h - 0.5, ((h * 7) % 1) - 0.5, LIFE_LOOK.shimmer, creatureDot(env.unit));
    }
  },
};
