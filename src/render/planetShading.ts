// Luz y sombra de los planetas en la vista de sistema (pedido del diseñador, 15 nov 2026). Todo en
// píxeles de pantalla y puro, salvo `shadePlanet`, que pinta encima del disco ya dibujado.
// - Día y noche: la mitad que mira a la estrella va con su color; la de atrás, oscurecida con el
//   color del espacio; en medio, una franja (el terminador). Tres tonos, que se leen aunque el
//   planeta mida 5 px.
// - Eclipses: un planeta más cercano a la estrella proyecta hacia fuera un cono de sombra con la
//   geometría de verdad (triángulos semejantes con el radio de la estrella y el suyo): la umbra
//   se estrecha hasta acabarse y la penumbra se abre. Un planeta grande hace sombra más larga.
import type { PixelCtx } from './painter';

/** La estrella que alumbra: centro y radio en pantalla, y si da luz (un agujero negro no). */
export interface Light {
  x: number;
  y: number;
  radius: number;
  shines: boolean;
}

/** Un planeta que puede tapar la luz a otro. */
export interface Occluder {
  x: number;
  y: number;
  r: number;
}

/** 0 = iluminado, 1 = penumbra o terminador, 2 = sombra. */
export type Tone = 0 | 1 | 2;

/** Cuánto se oscurece cada tono (transparencia del color del espacio encima). */
export const TONE_ALPHA: readonly number[] = [0, 0.35, 0.68];
/** Ancho del terminador: |coseno| por debajo de esto es la franja de en medio. */
export const TERMINATOR = 0.2;

/**
 * Tono de día o noche del píxel (dx, dy) de un disco de radio r centrado en (cx, cy), con la
 * estrella en `light`. La luz llega en el plano de la vista, así que el terminador es la recta
 * por el centro perpendicular a la dirección de la estrella.
 */
export function dayTone(
  dx: number,
  dy: number,
  r: number,
  cx: number,
  cy: number,
  light: Light,
): Tone {
  if (!light.shines) return 1;
  const lx = light.x - cx;
  const ly = light.y - cy;
  const len = Math.hypot(lx, ly);
  if (len === 0 || r <= 0) return 0;
  const cos = (dx * lx + dy * ly) / (len * r);
  if (cos > TERMINATOR) return 0;
  return cos > -TERMINATOR ? 1 : 2;
}

/**
 * Eclipse en el punto (px, py): lo tapa alguno de los `occluders` que esté entre él y la
 * estrella. Umbra = 2; la mitad interior de la penumbra = 1; fuera, 0.
 */
export function eclipseTone(
  px: number,
  py: number,
  light: Light,
  occluders: readonly Occluder[],
): Tone {
  let tone: Tone = 0;
  for (const o of occluders) {
    const ax = o.x - light.x;
    const ay = o.y - light.y;
    const d1 = Math.hypot(ax, ay);
    if (d1 <= o.r) continue;
    const ux = ax / d1;
    const uy = ay / d1;
    // Distancia detrás del que tapa, a lo largo de la recta estrella → él, y separación de esa recta.
    const qx = px - o.x;
    const qy = py - o.y;
    const behind = qx * ux + qy * uy;
    if (behind <= 0) continue;
    const off = Math.abs(qx * uy - qy * ux);
    const umbra = o.r - (behind * (light.radius - o.r)) / d1;
    const penumbra = o.r + (behind * (light.radius + o.r)) / d1;
    if (umbra > 0 && off <= umbra) return 2;
    const inner = (Math.max(0, umbra) + penumbra) / 2;
    if (off <= inner) tone = 1;
  }
  return tone;
}

/** Los que pueden tapar a un planeta: los demás que están más cerca de la estrella. */
export function occludersFor(
  self: Occluder,
  all: readonly Occluder[],
  light: Pick<Light, 'x' | 'y'>,
): Occluder[] {
  const mine = Math.hypot(self.x - light.x, self.y - light.y);
  return all.filter((o) => o !== self && Math.hypot(o.x - light.x, o.y - light.y) < mine);
}

/**
 * Oscurece el disco ya dibujado (mismas filas que drawPlanet) con `color` (el del espacio), por
 * tramos de igual tono en cada fila: pocos rectángulos aunque el planeta sea grande.
 */
export function shadePlanet(
  ctx: PixelCtx,
  cx: number,
  cy: number,
  r: number,
  light: Light,
  occluders: readonly Occluder[],
  color: string,
): void {
  const alpha = ctx.globalAlpha;
  ctx.fillStyle = color;
  for (let y = -r; y <= r; y++) {
    const w = Math.floor(Math.sqrt(r * r - y * y + r * 0.5));
    let start = -w;
    let run: Tone = 0;
    for (let x = -w; x <= w + 1; x++) {
      const t: Tone =
        x > w
          ? 0
          : (Math.max(
              dayTone(x, y, r, cx, cy, light),
              eclipseTone(cx + x, cy + y, light, occluders),
            ) as Tone);
      if (x <= w && t === run) continue;
      if (run > 0) {
        ctx.globalAlpha = alpha * TONE_ALPHA[run]!;
        ctx.fillRect(cx + start, cy + y, x - start, 1);
      }
      start = x;
      run = t;
    }
  }
  ctx.globalAlpha = alpha;
}
