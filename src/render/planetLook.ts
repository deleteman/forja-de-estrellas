// Aspecto de los planetas: nombre y color de cada tipo y de cada barra (data/planets.json), y el
// dibujo de un planeta en píxeles. Los sprites del diseñador (art/) llegarán más adelante.
import planetsJson from '../../data/planets.json';
import { rules } from '../rules/config';
import { MOONS } from '../rules/moons';
import { radiusPx } from '../rules/planetSizes';
import type { Planet } from '../sim/planets';
import { massOf } from '../sim/planetSize';
import type { PixelCtx } from './painter';
import { GLOBE_FROM_R, drawGlobeDisc, globeCenter, type GlobeSurface } from './planetGlobe';
import { shadePlanet, type Light, type Occluder } from './planetShading';

interface Look {
  label: string;
  color: string;
}

// Los tipos de luna (fase 10) tienen su nombre y color en data/moons.json.
const TYPES: Record<string, Look> = {
  ...MOONS.types,
  ...(planetsJson.types as Record<string, Look>),
};
const BARS = planetsJson.bars as Record<string, Look>;

export function planetLook(type: string): Look {
  return TYPES[type] ?? { label: type, color: '#ffffff' };
}

export function barLook(bar: string): Look {
  return BARS[bar] ?? { label: bar, color: '#ffffff' };
}

/**
 * Radio en píxeles con que se dibuja en la vista de sistema: sale de su masa (de 1 a 3 px los
 * rocosos y de 3 a 5 los gigantes, `planets.sizes.px`). El tamaño no depende de las leyes.
 */
export function planetRadiusPx(p: Planet): number {
  return radiusPx(p.cls, massOf(p, rules), rules);
}

/**
 * Disco pixelado del color del tipo, con un detalle por tipo (nubes, grietas, franjas). Con
 * `shade`, la mitad de atrás y lo que tapa otro planeta salen más oscuros.
 */
export function drawPlanet(
  ctx: PixelCtx,
  p: Planet,
  sx: number,
  sy: number,
  r: number,
  timeSec: number,
  shade?: PlanetShade,
  /** Su superficie: desde GLOBE_FROM_R se dibuja como globo que gira (render/planetGlobe.ts). */
  globe?: GlobeSurface | null,
): void {
  const cx = Math.round(sx);
  const cy = Math.round(sy);
  if (globe && r >= GLOBE_FROM_R) {
    drawGlobeDisc(ctx, globe, cx, cy, r, globeCenter(p.angle, timeSec, globe.cols));
  } else drawDisc(ctx, p, cx, cy, r, timeSec);
  // Luz y sombra encima de todo el disco (también de sus detalles): planetShading.ts.
  if (shade) shadePlanet(ctx, cx, cy, r, shade.light, shade.occluders, shade.color);
}

/** Con qué se ilumina: la estrella, los planetas que pueden taparla y el color de la sombra. */
export interface PlanetShade {
  light: Light;
  occluders: readonly Occluder[];
  color: string;
}

function drawDisc(ctx: PixelCtx, p: Planet, cx: number, cy: number, r: number, timeSec: number) {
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
