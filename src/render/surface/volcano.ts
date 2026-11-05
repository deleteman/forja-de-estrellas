// Volcán: un cono de roca oscura con lava en la boca y grietas, que brilla a ratos y echa humo.
import { biomeIndex } from '../../rules/surface';
import { tileHash } from '../../rules/surfaceDecor';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { sceneTiles, tileOf, type SurfaceEntity } from './types';

const VOLCANO = biomeIndex('volcano');

export const volcano: SurfaceEntity = {
  id: 'volcano',
  paintTile(scene, k, px, dot) {
    if (scene.map.biome[k] !== VOLCANO) return false;
    // El cono: cada fila un poco más ancha, con la boca de lava arriba.
    for (let y = 0; y < px; y++) {
      const w = Math.max(1, Math.round(((y + 1) / px) * px));
      const x0 = Math.floor((px - w) / 2);
      for (let x = x0; x < x0 + w; x++)
        dot(x, y, y === 0 ? LIFE_LOOK.volcanoLava : LIFE_LOOK.volcanoRock);
    }
    // Una colada que baja por la ladera.
    const side = tileHash(scene.map.cols, k, 0, 31) < 0.5 ? -1 : 1;
    const mid = Math.floor(px / 2);
    for (let y = 1; y < px; y++) dot(mid + Math.floor((y * side) / 2), y, LIFE_LOOK.volcanoLava);
    return true;
  },
  layer: 'under',
  draw(env) {
    const { scene, time } = env;
    const tiles = sceneTiles(scene, 'volcano', (k) => scene.map.biome[k] === VOLCANO);
    for (const k of tiles) {
      const h = tileHash(scene.map.cols, k, 0, 37);
      // La boca brilla y se apaga, cada volcán a su ritmo.
      if (Math.sin(time * 5 + h * 20) > 0.2) env.at(k, 0, -0.4, LIFE_LOOK.volcanoGlow);
      // Humo: una bocanada que sube y se deshace.
      if (h < 0.5) {
        const rise = (time * 0.5 + h * 3) % 1;
        env.ctx.globalAlpha = 1 - rise;
        env.at(k, Math.sin(time + h * 9) * 0.3, -0.6 - rise * 1.5, LIFE_LOOK.smoke);
        env.ctx.globalAlpha = 1;
      }
    }
  },
  describe(scene, x, y) {
    const k = tileOf(scene, x, y);
    return k !== null && scene.map.biome[k] === VOLCANO ? 'Volcán activo' : null;
  },
};
