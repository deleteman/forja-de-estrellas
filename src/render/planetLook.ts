// Aspecto de los planetas: nombre y color de cada tipo y de cada barra (data/planets.json), y el
// dibujo de un planeta en píxeles. Los sprites del diseñador (art/) llegarán más adelante.
import planetsJson from '../../data/planets.json';
import type { Planet } from '../sim/planets';
import type { PixelCtx } from './painter';

interface Look {
  label: string;
  color: string;
}

const TYPES = planetsJson.types as Record<string, Look>;
const BARS = planetsJson.bars as Record<string, Look>;

export function planetLook(type: string): Look {
  return TYPES[type] ?? { label: type, color: '#ffffff' };
}

export function barLook(bar: string): Look {
  return BARS[bar] ?? { label: bar, color: '#ffffff' };
}

/** Radio en píxeles con que se dibuja en la vista de sistema. */
export function planetRadiusPx(p: Planet): number {
  return p.cls === 'giant' ? 4 : 2;
}

/** Disco pixelado del color del tipo, con un detalle por tipo (nubes, grietas, franjas). */
export function drawPlanet(
  ctx: PixelCtx,
  p: Planet,
  sx: number,
  sy: number,
  r: number,
  timeSec: number,
): void {
  const cx = Math.round(sx);
  const cy = Math.round(sy);
  ctx.fillStyle = planetLook(p.type).color;
  for (let y = -r; y <= r; y++) {
    const w = Math.floor(Math.sqrt(r * r - y * y + r * 0.5));
    ctx.fillRect(cx - w, cy + y, w * 2 + 1, 1);
  }
  if (r < 2) return;
  // Los detalles crecen con el planeta (con zoom): un «píxel» del dibujo mide k.
  const k = Math.max(1, Math.floor(r / 4));
  switch (p.type) {
    case 'ocean':
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - k, cy - k, k, k);
      break;
    case 'lava':
      ctx.fillStyle = Math.floor(timeSec * 3) % 2 ? '#ffd27a' : '#ffa040';
      ctx.fillRect(cx, cy, k, k);
      break;
    case 'carbon':
      ctx.fillStyle = Math.floor(timeSec * 2) % 2 ? '#ffffff' : '#8a8aff';
      ctx.fillRect(cx + k, cy - k, k, k);
      break;
    case 'gas_giant':
      ctx.fillStyle = '#b06a30';
      ctx.fillRect(cx - r + k, cy - k, r * 2 - 2 * k + 1, k);
      ctx.fillRect(cx - r + k, cy + 2 * k, r * 2 - 2 * k + 1, k);
      break;
  }
}
