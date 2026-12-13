// Las casillas de una ciudad: chozas en Tribus y Metales, casas y bloques después; de noche, una
// luz por casa (más cuanto más grande la ciudad). Tocar una casilla de ciudad dice cuál es.
import { tileHash } from '../../rules/surfaceDecor';
import { LIFE_LOOK, tileDistance } from '../../rules/surfaceLife';
import { sceneTiles, tileOf, type SurfaceEntity } from './types';

export const town: SurfaceEntity = {
  id: 'town',
  glow: true,
  paintTile(scene, k, px, dot) {
    const id = scene.decor.urban[k];
    if (!id) return false;
    const rel = scene.civs.get(id)?.rel ?? 0;
    const h = tileHash(scene.map.cols, scene.map.rows, k, 41);
    if (rel <= 1) {
      // Una choza con su techo.
      const x = Math.floor(h * Math.max(1, px - 2));
      dot(x + 1, 1, LIFE_LOOK.tent);
      dot(x, 2, LIFE_LOOK.tent);
      dot(x + 1, 2, LIFE_LOOK.buildingDark);
      dot(x + 2, 2, LIFE_LOOK.tent);
      return true;
    }
    // Casas y bloques de distinta altura, con su sombra.
    for (let b = 0; b < 2; b++) {
      const x = (Math.floor(h * 4) + b * 2) % (px - 1);
      const top = Math.floor(tileHash(scene.map.cols, k, b, 43) * (px - 1));
      for (let y = top; y < px; y++) {
        dot(x, y, LIFE_LOOK.building);
        dot(x + 1, y, LIFE_LOOK.buildingDark);
      }
    }
    return true;
  },
  layer: 'over',
  draw(env) {
    const { scene } = env;
    const { urban } = scene.decor;
    // De cerca, el plano del pueblo (buildings.ts) trae sus propias ventanas.
    if ((env.towns?.alpha ?? 0) >= 0.5) return;
    for (const k of sceneTiles(scene, 'urban', (t) => urban[t] !== 0)) {
      const id = urban[k]!;
      if (!env.isNight(k % scene.map.cols)) continue;
      const look = scene.civs.get(id)?.look;
      if (!look) continue;
      for (let n = 0; n < Math.max(1, Math.min(3, look.size)); n++) {
        const hx = tileHash(scene.map.cols, k, n, 21) - 0.5;
        const hy = tileHash(scene.map.rows, k, n, 23) - 0.5;
        env.at(k, hx * 0.7, hy * 0.7, look.light);
      }
    }
  },
  describe(scene, x, y, _time, env) {
    const k = tileOf(scene, x, y);
    const id = k === null ? 0 : scene.decor.urban[k]!;
    if (!id) return null;
    // La ciudad de esa civilización más cercana a la casilla.
    const cities = scene.layer.cities.filter((c) => c.civId === id);
    const city = cities.reduce<(typeof cities)[number] | undefined>(
      (best, c) =>
        !best ||
        tileDistance(c.tile, k!, scene.map.cols) < tileDistance(best.tile, k!, scene.map.cols)
          ? c
          : best,
      undefined,
    );
    if (!city) return null;
    const name = env.cityName(city.tile);
    return `${name}${city.capital ? ' (capital)' : ''} · ${env.civName(id) ?? '?'}`;
  },
};
