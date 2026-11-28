// Efectos del mapa que reaccionan a los eventos: anillos, partículas, destellos de pantalla,
// sacudidas, discos de polvo y rayos. Qué hace cada evento está en su módulo (registry.ts); aquí
// solo se guarda lo que está en marcha, se avanza y se dibuja. La simulación ya ha hecho su trabajo
// cuando llegan.
import type { Rules } from '../../rules/config';
import type { SimEvent } from '../../sim/events';
import type { Camera } from '../camera';
import type { Painter } from '../painter';
import { VIEW_H, VIEW_W } from '../screen';
import { EFFECT_TABLE } from './registry';
import { drawStarMerge, mergePop, mergeSeconds, type MergeSpec } from './starMerge';
import { drawTidalStream, type StreamSpec } from './tidalStream';
import type { EffectHost, RingSpec } from './types';

interface Ring extends RingSpec {
  t: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  t: number;
  life: number;
}

interface DiskFx {
  x: number;
  y: number;
  t: number;
  duration: number;
}

interface Beam {
  x: number;
  y: number;
  dx: number;
  dy: number;
  length: number;
  t: number;
  duration: number;
}

/** Colores de partícula por fábrica (hierro gris, oro dorado...). */
export const PARTICLES: Record<string, readonly string[]> = {
  supernova: ['#ffffff', '#ffd27a', '#ff8a4a', '#a0a4b0', '#7aa0ff'],
  supernova_ia: ['#ffffff', '#fff0a0', '#c0c4cc', '#a0a4b0'],
  kilonova: ['#ffd700', '#ffec80', '#fff6c0', '#e6b422'],
  tidal_disruption: ['#ffb060', '#ff7a4a', '#ffe0b0'],
  erased: ['#c8d0f0', '#7aa0ff', '#ffffff'],
  flare: ['#ffd65a', '#ff8a3a', '#fff6c0'],
  merge: ['#fff6d0', '#ffd27a', '#ff8a4a'],
};

const DISK_COLORS = ['#d8b070', '#a08060', '#fff0c0'];
const BEAM_SECONDS = 1;

export class Effects implements EffectHost {
  private rings: Ring[] = [];
  private particles: Particle[] = [];
  private disks: DiskFx[] = [];
  private beams: Beam[] = [];
  private streams: Array<StreamSpec & { t: number }> = [];
  private merges: Array<{ m: MergeSpec; t: number; popped: boolean }> = [];
  private readonly hiddenSet = new Set<number>();
  private flashFx = { color: '#ffffff', t: 1, duration: 0.25, strength: 0 };
  private shakeFx = { t: 0, amount: 0 };
  private seed = 1;

  constructor(private readonly rules: Rules) {}

  private rnd(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  onEvent(e: SimEvent): void {
    const x = Number(e.x);
    const y = Number(e.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    EFFECT_TABLE.get(e.type)?.start(this, { x, y, mass: Number(e.mass) || 1 }, e, this.rules);
  }

  /** Cuántas cosas hay en marcha (para las pruebas y el panel). */
  get active(): number {
    return (
      this.rings.length +
      this.particles.length +
      this.disks.length +
      this.beams.length +
      this.streams.length +
      this.merges.length
    );
  }

  /** Estrellas que el mapa no dibuja: las que salen de un choque mientras se ve (starMerge.ts). */
  get hidden(): ReadonlySet<number> {
    return this.hiddenSet;
  }

  ring(r: RingSpec): void {
    this.rings.push({ ...r, t: 0 });
  }

  explosion(x: number, y: number, radius: number, kind: string, flash: string): void {
    this.flash(flash, 0.3, 0.7);
    this.ring({ x, y, radius, colors: [flash, '#ffb060'], duration: 1.2, thick: 2 });
    this.burst(x, y, 50, kind, 0.25);
    this.shake(0.4, 2);
  }

  burst(x: number, y: number, n: number, kind: string, speed: number): void {
    const colors = PARTICLES[kind] ?? ['#ffffff'];
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * Math.PI * 2;
      const v = speed * (0.3 + this.rnd());
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        color: colors[i % colors.length]!,
        t: 0,
        life: 0.8 + this.rnd() * 0.9,
      });
    }
  }

  flash(color: string, duration: number, strength: number): void {
    this.flashFx = { color, t: 0, duration, strength };
  }

  shake(seconds: number, amount: number): void {
    this.shakeFx = { t: seconds, amount };
  }

  disk(x: number, y: number, duration: number): void {
    this.disks.push({ x, y, t: 0, duration });
  }

  beam(x: number, y: number, dx: number, dy: number, length: number): void {
    this.beams.push({ x, y, dx, dy, length, t: 0, duration: BEAM_SECONDS });
  }

  stream(spec: StreamSpec): void {
    this.streams.push({ ...spec, t: 0 });
  }

  merge(m: MergeSpec): void {
    this.merges.push({ m, t: 0, popped: false });
    this.hiddenSet.add(m.id);
  }

  private updateMerges(dt: number): void {
    for (const g of this.merges) {
      g.t += dt;
      if (!g.popped && g.t >= g.m.fx.spiralSeconds) {
        g.popped = true;
        mergePop(this, g.m);
      }
    }
    this.merges = this.merges.filter((g) => g.t < mergeSeconds(g.m));
    this.hiddenSet.clear();
    for (const g of this.merges) this.hiddenSet.add(g.m.id);
  }

  update(dt: number): void {
    this.updateMerges(dt);
    for (const s of this.streams) s.t += dt;
    this.streams = this.streams.filter((s) => s.t < s.duration);
    for (const b of this.beams) b.t += dt;
    this.beams = this.beams.filter((b) => b.t < b.duration);
    for (const d of this.disks) d.t += dt;
    this.disks = this.disks.filter((d) => d.t < d.duration);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < r.duration);
    for (const p of this.particles) {
      p.t += dt;
      p.x += p.vx * dt * 30;
      p.y += p.vy * dt * 30;
      p.vx *= 0.97;
      p.vy *= 0.97;
    }
    this.particles = this.particles.filter((p) => p.t < p.life);
    this.flashFx.t += dt;
    this.shakeFx.t = Math.max(0, this.shakeFx.t - dt);
  }

  /** Desplazamiento de pantalla para la sacudida (en píxeles). */
  shakeOffset(time: number): [number, number] {
    if (this.shakeFx.t <= 0) return [0, 0];
    const a = this.shakeFx.amount * Math.min(1, this.shakeFx.t);
    return [Math.round(Math.sin(time * 70) * a), Math.round(Math.cos(time * 53) * a)];
  }

  private drawDisk(p: Painter, camera: Camera, d: DiskFx): void {
    const k = d.t / d.duration;
    const [sx, sy] = camera.toScreen(d.x, d.y);
    const radius = (3 + 6 * (1 - k)) * camera.zoom;
    const n = 40;
    const alpha = 0.9 - 0.5 * k;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + d.t * 3;
      const rr = radius * (0.6 + (0.4 * ((i * 7) % 5)) / 4);
      p.rect(
        Math.round(sx + Math.cos(a) * rr),
        Math.round(sy + Math.sin(a) * rr * 0.35),
        1,
        1,
        DISK_COLORS[i % DISK_COLORS.length]!,
        alpha,
      );
    }
  }

  private drawBeam(p: Painter, camera: Camera, b: Beam): void {
    const [x0, y0] = camera.toScreen(b.x, b.y);
    const [x1, y1] = camera.toScreen(b.x + b.dx * b.length, b.y + b.dy * b.length);
    const steps = Math.hypot(x1 - x0, y1 - y0);
    const alpha = Math.max(0, 1 - b.t / b.duration);
    for (let t = 0; t < steps; t++) {
      p.rect(
        Math.round(x0 + ((x1 - x0) * t) / steps),
        Math.round(y0 + ((y1 - y0) * t) / steps),
        1,
        1,
        t % 3 ? '#b07aff' : '#ffffff',
        alpha,
      );
    }
  }

  draw(p: Painter, camera: Pick<Camera, 'toScreen' | 'cellPx' | 'zoom'>): void {
    for (const d of this.disks) this.drawDisk(p, camera as Camera, d);
    for (const b of this.beams) this.drawBeam(p, camera as Camera, b);
    for (const s of this.streams) drawTidalStream(p, camera, s, s.t);
    for (const g of this.merges) drawStarMerge(p, camera, g.m, g.t);
    p.layer('glow');
    for (const r of this.rings) {
      const k = r.t / r.duration;
      const [sx, sy] = camera.toScreen(r.x, r.y);
      const radius = r.radius * camera.cellPx * Math.sqrt(k);
      const n = Math.max(16, Math.round(radius * 3));
      const alpha = Math.max(0, 1 - k);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const color = r.colors[i % r.colors.length]!;
        for (let w = 0; w < r.thick; w++) {
          const rr = radius - w * 1.5;
          if (rr <= 0) continue;
          p.rect(
            Math.round(sx + Math.cos(a) * rr),
            Math.round(sy + Math.sin(a) * rr),
            1,
            1,
            color,
            alpha,
          );
        }
      }
    }
    for (const q of this.particles) {
      const [sx, sy] = camera.toScreen(q.x, q.y);
      p.rect(Math.round(sx), Math.round(sy), 1, 1, q.color, Math.max(0, 1 - q.t / q.life));
    }
    p.layer('base');
    const f = this.flashFx;
    if (f.t < f.duration) {
      p.rect(0, 0, VIEW_W, VIEW_H, f.color, f.strength * (1 - f.t / f.duration));
    }
  }
}
