// La vida bajo el hielo vista desde la superficie de la luna (anexo 1 § 2): las grietas con vida
// (scene.glowTiles, de rules/moonGlow.ts) laten en verde azulado y en algunas suben burbujas.
// Dibuja por el Painter: igual en Canvas y en Pixi.
import { MOONS } from '../rules/moons';
import { hashSeed } from '../rules/names';
import type { Painter } from './painter';
import { wrapCols } from './surfaceLayout';
import type { SurfaceScene } from './surfaceScene';

export interface GlowDraw {
  scene: SurfaceScene;
  top: number;
  cell: number;
  scroll: number;
  viewW: number;
  clock: number;
  seed: number;
  planetId: number;
}

/** ¿Sube una burbuja por esta grieta? (la misma siempre, con la semilla del planeta). */
export function bubbles(seed: number, planetId: number, k: number, share: number): boolean {
  return ((hashSeed(seed, planetId, k, 0x62756262) >>> 0) % 1000) / 1000 < share;
}

/** Las grietas que brillan; devuelve cuántas casillas dibujó. */
export function drawIceGlow(p: Painter, o: GlowDraw): number {
  const tiles = o.scene.glowTiles;
  if (!tiles || tiles.length === 0) return 0;
  const { map } = o.scene;
  const g = MOONS.surface.glow;
  const mapW = map.cols * o.cell;
  const bubble = Math.max(1, Math.round(o.cell / 4));
  let drawn = 0;
  for (const k of tiles) {
    const i = k % map.cols;
    const y = o.top + Math.floor(k / map.cols) * o.cell;
    // Cada grieta late con su propio desfase: la luz parece correr por ellas.
    const alpha = 0.35 + 0.25 * Math.sin(o.clock * 2 + i * 0.4 + y * 0.05);
    const rising = bubbles(o.seed, o.planetId, k, g.bubbleShare);
    // La burbuja sube por la casilla y vuelve a empezar.
    const phase = (o.clock * 0.8 + (k % 7) / 7) % 1;
    const x0 = wrapCols(i - o.scroll, map.cols) * o.cell;
    for (let x = Math.round(x0); x < o.viewW; x += mapW) {
      p.rect(x, y, o.cell, o.cell, g.color, alpha);
      drawn++;
      if (rising) {
        const by = Math.round(y + (o.cell - bubble) * (1 - phase));
        p.rect(x + Math.round((o.cell - bubble) / 2), by, bubble, bubble, g.bubble, 0.8);
      }
    }
  }
  return drawn;
}
