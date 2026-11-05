// Bosque: copas de árbol de dos tonos, colocadas a su aire en cada casilla.
import { SURFACE } from '../../rules/surface';
import { tileHash } from '../../rules/surfaceDecor';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import type { SurfaceScene } from '../surfaceScene';
import type { SurfaceEntity } from './types';

const FOREST = SURFACE.biomes.findIndex((b) => b.id === 'forest');

/** ¿Hay bosque en la casilla (de su bioma o crecido con la vida) y nada construido encima? */
export function isForest(scene: SurfaceScene, k: number): boolean {
  if (scene.decor.urban[k] || scene.decor.fields[k] || scene.decor.roads[k]) return false;
  const g = scene.layer.growth[k]!;
  return g >= 0 ? g === FOREST : scene.map.biome[k] === FOREST;
}

export const forest: SurfaceEntity = {
  id: 'forest',
  paintTile(scene, k, px, dot) {
    if (!isForest(scene, k)) return false;
    const { cols, rows } = scene.map;
    for (let t = 0; t < 2; t++) {
      const x = Math.floor(tileHash(cols, k, t, 11) * (px - 1));
      const y = Math.floor(tileHash(rows, k, t, 13) * (px - 1));
      dot(x, y + 1, LIFE_LOOK.treeDark);
      dot(x + 1, y + 1, LIFE_LOOK.treeDark);
      dot(x, y, LIFE_LOOK.treeLight);
    }
    return true;
  },
};
