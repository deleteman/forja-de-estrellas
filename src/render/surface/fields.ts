// Campos de cultivo alrededor de las ciudades de Tribus y Metales: surcos en una dirección u otra.
import { tileHash } from '../../rules/surfaceDecor';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { tileOf, type SurfaceEntity } from './types';

export const fields: SurfaceEntity = {
  id: 'fields',
  paintTile(scene, k, px, dot) {
    if (!scene.decor.fields[k]) return false;
    const vertical = tileHash(scene.map.cols, scene.map.rows, k, 7) < 0.5;
    for (let a = 0; a < px; a += 2) {
      for (let b = 0; b < px; b++) {
        if (vertical) dot(a, b, LIFE_LOOK.fieldDark);
        else dot(b, a, LIFE_LOOK.fieldDark);
      }
    }
    return true;
  },
  describe(scene, x, y, _time, env) {
    const k = tileOf(scene, x, y);
    if (k === null || !scene.decor.fields[k]) return null;
    const owner = env.civName(scene.layer.owner[k]!);
    return owner ? `Campos de cultivo · ${owner}` : 'Campos de cultivo';
  },
};
