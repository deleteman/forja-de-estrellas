// Bancos de peces junto a la costa (con vida compleja): unos puntitos que nadan en grupo.
import { fishDots } from '../../rules/surfaceDecor';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { hitsGroup, type SurfaceEntity } from './types';

export const fish: SurfaceEntity = {
  id: 'fish',
  layer: 'under',
  draw(env) {
    for (const c of env.scene.decor.fish) {
      for (const [dx, dy] of fishDots(c, env.time)) env.at(c, dx, dy, LIFE_LOOK.fish);
    }
  },
  describe(scene, x, y, time, env) {
    const hit = scene.decor.fish.some((c) =>
      hitsGroup(c, fishDots(c, time), x, y, scene.map.cols, env.reach),
    );
    return hit ? 'Banco de peces' : null;
  },
};
