// El cielo de una luna de gigante en la vista de superficie (anexo 1 § 2): en el globo, el gigante
// ocupa media bóveda detrás de la luna; una vez por vuelta pasa por delante del sol y oscurece el
// mapa unos segundos (`eclipseShade` de rules/moons.ts). Va en el lienzo de la interfaz, encima de
// lo que pinte el render de la escena: igual en Canvas y en Pixi.
import { MOONS, eclipseIndex } from '../rules/moons';
import { findPlanet, type Planet } from '../sim/planets';
import type { World } from '../sim/state';
import type { Globe } from './surfaceGlobe';

const TAU = Math.PI * 2;
/** Color de la sombra del eclipse (encima, con la oscuridad como transparencia). */
const ECLIPSE_COLOR = '#000008';
/** Bandas del gigante en el cielo: cuántas y cuánto oscurecen. */
const SKY_BANDS = 7;
const BAND_ALPHA = 0.18;

/** El gigante alrededor del que gira esta luna, o null si no es luna de un gigante. */
export function skyGiant(world: World, p: Planet): Planet | null {
  if (!p.moon?.giant || p.hostPlanetId === undefined) return null;
  const host = findPlanet(world, p.hostPlanetId);
  return host && host.cls === 'giant' ? host : null;
}

/** Dónde se ve el gigante en el cielo del globo: arriba a la izquierda, de `giantShare` del alto. */
export function giantDisc(
  viewW: number,
  viewH: number,
  m = MOONS,
): { x: number; y: number; r: number } {
  return {
    x: Math.round(viewW * 0.18),
    y: Math.round(viewH * 0.24),
    r: Math.round(viewH * m.sky.giantShare),
  };
}

/** El gigante detrás del globo (nunca encima de él), con sus bandas. */
export function drawGiantSky(
  ctx: CanvasRenderingContext2D,
  g: Globe,
  color: string,
  viewW: number,
  viewH: number,
): void {
  const d = giantDisc(viewW, viewH);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, viewW, viewH);
  ctx.arc(g.cx, g.cy, g.r, 0, TAU);
  ctx.clip('evenodd');
  ctx.beginPath();
  ctx.arc(d.x, d.y, d.r, 0, TAU);
  ctx.clip();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = color;
  ctx.fillRect(d.x - d.r, d.y - d.r, d.r * 2, d.r * 2);
  ctx.globalAlpha = BAND_ALPHA;
  ctx.fillStyle = '#000000';
  const band = (d.r * 2) / (SKY_BANDS * 2);
  for (let i = 0; i < SKY_BANDS; i++) {
    ctx.fillRect(d.x - d.r, Math.round(d.y - d.r + band * (i * 2 + 1)), d.r * 2, Math.ceil(band));
  }
  ctx.restore();
}

/** La sombra del eclipse sobre lo que se ve del suelo (un rectángulo o el disco del globo). */
export function drawEclipse(
  ctx: CanvasRenderingContext2D,
  shade: number,
  area: { x: number; y: number; w: number; h: number } | Globe,
): void {
  if (shade <= 0) return;
  ctx.save();
  ctx.globalAlpha = shade;
  ctx.fillStyle = ECLIPSE_COLOR;
  if ('r' in area) {
    ctx.beginPath();
    ctx.arc(area.cx, area.cy, area.r, 0, TAU);
    ctx.fill();
  } else {
    ctx.fillRect(area.x, area.y, area.w, area.h);
  }
  ctx.restore();
}

/** Avisa una sola vez de cada eclipse que se ve (por luna y número de eclipse). */
export class EclipseWatch {
  private last = '';

  /** true la primera vez que se ve este eclipse de esta luna. */
  fresh(planetId: number, dayClock: number, daySeconds: number): boolean {
    const index = eclipseIndex(dayClock, daySeconds);
    if (index === null) return false;
    const key = `${planetId}:${index}`;
    if (key === this.last) return false;
    this.last = key;
    return true;
  }
}
