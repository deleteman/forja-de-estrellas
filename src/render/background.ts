// Fondo casi negro con estrellas lejanas que parpadean un poco y se mueven poco con la cámara.
import { VIEW_H, VIEW_W } from './screen';
import type { Camera } from './camera';

interface FarStar {
  x: number;
  y: number;
  phase: number;
  speed: number;
  base: number;
}

const PARALLAX = 0.3;
/** Las estrellas se reparten en un campo fijo que se repite, más grande que cualquier pantalla. */
const FIELD_W = 1024;
const FIELD_H = 768;
const COUNT = 360;

export class Background {
  private readonly stars: FarStar[] = [];

  constructor(seed = 7) {
    let s = seed;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < COUNT; i++) {
      this.stars.push({
        x: rnd() * FIELD_W,
        y: rnd() * FIELD_H,
        phase: rnd() * Math.PI * 2,
        speed: 0.5 + rnd() * 1.5,
        base: 40 + rnd() * 70,
      });
    }
  }

  draw(ctx: CanvasRenderingContext2D, camera: Camera, timeSec: number): void {
    ctx.fillStyle = '#04040a';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const ox = camera.x * camera.cellPx * PARALLAX;
    const oy = camera.y * camera.cellPx * PARALLAX;
    for (const st of this.stars) {
      const x = Math.round((((st.x - ox) % FIELD_W) + FIELD_W) % FIELD_W);
      const y = Math.round((((st.y - oy) % FIELD_H) + FIELD_H) % FIELD_H);
      if (x >= VIEW_W || y >= VIEW_H) continue;
      const v = Math.round(st.base * (0.75 + 0.25 * Math.sin(timeSec * st.speed + st.phase)));
      ctx.fillStyle = `rgb(${v},${v},${Math.min(255, v + 30)})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}
