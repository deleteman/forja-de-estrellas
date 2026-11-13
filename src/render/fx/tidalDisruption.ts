// Una estrella desgarrada junto a un agujero negro: se estira hacia él y cae en espiral
// (tidalStream.ts), con unas chispas calientes en el agujero.
import { starRadius } from '../../rules/stars';
import { starLook } from '../starColors';
import { STREAM_SECONDS } from './tidalStream';
import type { EffectModule } from './types';

export const tidalDisruption: EffectModule = {
  events: ['tidal_disruption'],
  start(fx, at, e, rules) {
    const fromX = Number(e.fromX);
    const fromY = Number(e.fromY);
    if (Number.isFinite(fromX) && Number.isFinite(fromY)) {
      fx.stream({
        x: at.x,
        y: at.y,
        fromX,
        fromY,
        color: starLook(String(e.starType ?? '')).color,
        radius: starRadius(at.mass, rules),
        // La espiral gira hacia un lado u otro según la estrella (siempre igual para la misma).
        spin: Number(e.id) % 2 === 0 ? 1 : -1,
        duration: STREAM_SECONDS,
      });
    }
    fx.burst(at.x, at.y, 12, 'tidal_disruption', 0.04);
  },
};
