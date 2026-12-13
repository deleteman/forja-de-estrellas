// Naves que despegan de las ciudades de las civilizaciones que ya viajan al espacio: cada segundo
// sale una de otra ciudad, sube con su llama parpadeando y deja una nube en la plataforma.
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { columnsOf } from '../surfaceScene';
import type { SurfaceEntity } from './types';

export const launches: SurfaceEntity = {
  id: 'launches',
  layer: 'over',
  draw({ ctx, scene, frame: f, time, unit: tileUnit, towns }) {
    const { map } = scene;
    // Con el plano de los pueblos a la vista, una nave del tamaño de los edificios y no un cuadro
    // que crece con la casilla.
    const unit = towns ? Math.max(1, Math.round(f.cw / 16)) : tileUnit;
    const pads = scene.layer.cities.filter((c) => scene.civs.get(c.civId)?.look?.ships);
    if (pads.length === 0) return;
    const c = pads[Math.floor(time) % pads.length]!;
    const t = time % 1;
    // Acelera: despacio al despegar, deprisa al salir del mapa.
    const up = t * t * map.rows * f.ch;
    const base = f.y + Math.floor(c.tile / map.cols) * f.ch;
    const y = Math.round(base - up);
    const color = scene.civs.get(c.civId)?.color ?? '#ffffff';
    for (const sx of columnsOf(c.tile, map, f)) {
      const x = sx + Math.floor(f.cw / 2);
      // La nube de la plataforma, al principio.
      if (t < 0.4) {
        ctx.globalAlpha = 0.6 * (1 - t / 0.4);
        ctx.fillStyle = LIFE_LOOK.smoke;
        ctx.fillRect(x - unit, Math.round(base), unit * 3, unit);
        ctx.globalAlpha = 1;
      }
      if (y < f.y) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, unit, unit * 2);
      // La llama parpadea debajo.
      if (Math.floor(time * 20) % 2 === 0) {
        ctx.fillStyle = LIFE_LOOK.rocketFlame;
        ctx.fillRect(x, y + unit * 2, unit, unit);
      }
    }
  },
};
