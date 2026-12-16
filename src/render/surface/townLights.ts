// Las luces de noche del plano de un pueblo (fase 11, anexo 2 §6: «de noche se encienden las
// luces»). Con gente a la vista, la luz de una casa está encendida si hay alguien dentro (Crowd
// `litBuildings`: quien vuelve a casa al caer la noche la enciende); de más lejos, sin gente, se
// enciende `lights.share` de las casas, siempre las mismas. Cada luz es una ventana del color de luz
// de la civilización con su halo, encima de la noche (entidad `glow`: en Pixi se suma).
import { tileHash } from '../../rules/surfaceDecor';
import type { SettlementPlan } from '../../rules/settlementLayout';
import { spriteSource } from '../spriteUrls';
import { originsOf, planOf } from './buildings';
import type { SurfaceEntity } from './types';

/**
 * Los edificios con la luz encendida: los de `lit` (con alguien dentro) o, si no hay gente a la
 * vista (`lit` null), `share` de las casas por su número (siempre las mismas).
 */
export function litBuildings(
  plan: SettlementPlan,
  lit: ReadonlySet<number> | null,
  share: number,
): number[] {
  if (lit) return [...lit].filter((n) => n >= 0 && n < plan.buildings.length).sort((a, b) => a - b);
  const out: number[] = [];
  plan.buildings.forEach((b, n) => {
    if (b.def.use === 'house' && tileHash(plan.tile, n, 0, 0x119) < share) out.push(n);
  });
  return out;
}

export const townLights: SurfaceEntity = {
  id: 'townLights',
  glow: true,
  layer: 'over',
  draw(env) {
    const t = env.towns;
    if (!t || t.alpha <= 0 || !t.lights) return;
    const { scene, frame: f, ctx } = env;
    const { cols } = scene.map;
    const L = t.lights;
    const scale = f.cw / t.rules.spritePxPerTile;
    scene.layer.cities.forEach((c, index) => {
      if (!env.isNight(c.tile % cols)) return;
      const light = scene.civs.get(c.civId)?.look?.light;
      if (!light) return;
      const origins = originsOf(c.tile, scene, f, t.reach);
      if (origins.length === 0) return;
      const plan = planOf(scene, index, t);
      if (!plan) return;
      const subPx = f.cw / plan.sub;
      for (const n of litBuildings(plan, t.lit?.(index) ?? null, L.share)) {
        const b = plan.buildings[n]!;
        const w = b.w * subPx;
        const src = b.def.sprite ? spriteSource(b.def.sprite) : null;
        const tall = src ? src.h * scale : b.h * subPx * 1.5;
        const win = Math.max(1, Math.round(w * L.window));
        const halo = Math.max(win + 2, Math.round(w * L.halo));
        for (const [ox, oy] of origins) {
          const cx = ox! + (b.x + b.w / 2) * subPx;
          const cy = oy! + (b.y + b.h) * subPx - tall * 0.4;
          ctx.globalAlpha = t.alpha * L.haloAlpha;
          ctx.fillStyle = light;
          ctx.fillRect(Math.round(cx - halo / 2), Math.round(cy - halo / 2), halo, halo);
          ctx.globalAlpha = t.alpha;
          ctx.fillRect(Math.round(cx - win / 2), Math.round(cy - win / 2), win, win);
        }
      }
    });
    ctx.globalAlpha = 1;
  },
};
