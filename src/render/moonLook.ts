// Detalle de las lunas de cerca (vista de sistema con zoom): un módulo por tipo en MOON_DETAILS,
// como el aspecto de los cuerpos del mapa. Rocosa y grande con cráteres, helada con grietas, con
// océano bajo el hielo con grietas azuladas que brillan (y laten en verde si hay vida), volcánica
// amarilla con manchas naranjas que relucen, como Ío. Todo con semilla de la luna: no se mueve
// de un fotograma a otro. Dibuja por PixelCtx (igual en Canvas y Pixi).
import { hashSeed, seededRandom } from '../rules/names';
import type { Planet } from '../sim/planets';
import type { PixelCtx } from './painter';

/** Desde este lado (px) una luna se dibuja con sus detalles; por debajo, un punto o un disco liso. */
export const MOON_DETAIL_PX = 6;

export interface MoonDetailCtx {
  ctx: PixelCtx;
  moon: Planet;
  cx: number;
  cy: number;
  r: number;
  clock: number;
  /** Azar fijo de esta luna. */
  rnd: () => number;
}

type MoonDetail = (d: MoonDetailCtx) => void;

/** Un punto al azar dentro del disco (a `margin` del borde). */
function inside(d: MoonDetailCtx, margin: number): [number, number] {
  const a = d.rnd() * Math.PI * 2;
  const k = Math.sqrt(d.rnd()) * Math.max(0, d.r - margin);
  return [Math.round(d.cx + Math.cos(a) * k), Math.round(d.cy + Math.sin(a) * k)];
}

function craters(color: string, rim: string): MoonDetail {
  return (d) => {
    const n = 2 + Math.floor(d.r / 2);
    for (let i = 0; i < n; i++) {
      const size = d.rnd() < 0.3 ? 2 : 1;
      const [x, y] = inside(d, size + 1);
      d.ctx.fillStyle = color;
      d.ctx.fillRect(x, y, size, size);
      d.ctx.fillStyle = rim;
      d.ctx.fillRect(x + size, y + size, 1, 1);
    }
  };
}

/** Grietas: tramos que se tuercen poco a poco desde un punto del disco. */
function cracks(color: (d: MoonDetailCtx, i: number) => string): MoonDetail {
  return (d) => {
    const n = 2 + Math.floor(d.r / 3);
    for (let i = 0; i < n; i++) {
      let [x, y] = inside(d, 2);
      let a = d.rnd() * Math.PI * 2;
      const len = Math.round(d.r * (0.6 + d.rnd() * 0.8));
      d.ctx.fillStyle = color(d, i);
      for (let s = 0; s < len; s++) {
        if (Math.hypot(x - d.cx, y - d.cy) > d.r - 1) break;
        d.ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
        a += (d.rnd() - 0.5) * 0.9;
        x += Math.cos(a);
        y += Math.sin(a);
      }
    }
  };
}

const OCEAN_CRACK = '#6ad8f0';
const LIFE_GLOW = '#7affc8';

export const MOON_DETAILS: Record<string, MoonDetail> = {
  rocky_moon: craters('#6e6e6c', '#b4b4b0'),
  big_moon: craters('#80807c', '#d2d2cc'),
  icy_moon: cracks(() => '#a8bcd0'),
  // Con vida, las grietas laten en verde azulado (anexo 1 § 2: la vida brilla a través del hielo).
  under_ice_ocean: cracks((d, i) =>
    d.moon.life && Math.floor(d.clock * 2 + i) % 3 === 0 ? LIFE_GLOW : OCEAN_CRACK,
  ),
  volcanic_moon: (d) => {
    const n = 2 + Math.floor(d.r / 2);
    for (let i = 0; i < n; i++) {
      const [x, y] = inside(d, 2);
      d.ctx.fillStyle = i % 3 === 0 ? '#c04a1a' : '#e88a2a';
      d.ctx.fillRect(x, y, 2, 1);
      d.ctx.fillRect(x, y + 1, 1, 1);
    }
    // Un volcán que reluce.
    const [x, y] = inside(d, 2);
    d.ctx.fillStyle = Math.floor(d.clock * 3) % 2 ? '#fff0a0' : '#ff7a2a';
    d.ctx.fillRect(x, y, 1, 1);
  },
  // Templada (Pandora): mares azules y nubes; con vida, la tierra se vuelve verde.
  temperate_moon: (d) => {
    const n = 2 + Math.floor(d.r / 2);
    for (let i = 0; i < n; i++) {
      const [x, y] = inside(d, 2);
      d.ctx.fillStyle = i % 2 === 0 ? '#3a6ea8' : d.moon.life ? '#4f9a48' : '#8a8a62';
      d.ctx.fillRect(x, y, 2, 2);
    }
    const [x, y] = inside(d, 2);
    d.ctx.fillStyle = '#eef2f4';
    d.ctx.fillRect(x, y, 2, 1);
  },
};

/** Disco liso del color de la luna, de radio `r` (en píxeles enteros). */
export function moonDisc(ctx: PixelCtx, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  for (let y = -r; y <= r; y++) {
    const w = Math.floor(Math.sqrt(r * r - y * y + r * 0.5));
    ctx.fillRect(cx - w, cy + y, w * 2 + 1, 1);
  }
}

/** Los detalles de su tipo encima del disco (nada si el tipo no tiene). */
export function drawMoonDetail(
  ctx: PixelCtx,
  moon: Planet,
  cx: number,
  cy: number,
  r: number,
  clock: number,
): void {
  const detail = MOON_DETAILS[moon.type];
  if (!detail) return;
  const rnd = seededRandom(hashSeed(moon.id, 0x6d6f6f6e));
  detail({ ctx, moon, cx, cy, r, clock, rnd });
}
