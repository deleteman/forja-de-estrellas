// Efectos que reaccionan a los eventos del diario: onda expansiva y destello de la supernova,
// destello dorado de la kilonova, nebulosa de colores, sacudida de las ondas gravitatorias y el
// disco de polvo que gira antes de condensarse en planetas.
// Solo dibujan: la simulación ya ha hecho su trabajo cuando llegan.
import type { Rules } from '../rules/config';
import { ejectaRadius, factory } from '../rules/nucleosynthesis';
import type { SimEvent } from '../sim/events';
import type { Camera } from './camera';
import { VIEW_H, VIEW_W } from './screen';
import { NEBULA_PALETTE } from './starLayer';

interface Ring {
  x: number;
  y: number;
  /** Radio final en celdas. */
  radius: number;
  colors: readonly string[];
  t: number;
  duration: number;
  thick: number;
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

/** Colores de partícula por fábrica (hierro gris, oro dorado...). */
const PARTICLES: Record<string, readonly string[]> = {
  supernova: ['#ffffff', '#ffd27a', '#ff8a4a', '#a0a4b0', '#7aa0ff'],
  supernova_ia: ['#ffffff', '#fff0a0', '#c0c4cc', '#a0a4b0'],
  kilonova: ['#ffd700', '#ffec80', '#fff6c0', '#e6b422'],
  tidal_disruption: ['#ffb060', '#ff7a4a', '#ffe0b0'],
  erased: ['#c8d0f0', '#7aa0ff', '#ffffff'],
  flare: ['#ffd65a', '#ff8a3a', '#fff6c0'],
};

/** Disco protoplanetario: anillo aplanado que gira y se va apretando. */
interface DiskFx {
  x: number;
  y: number;
  t: number;
  duration: number;
}

const DISK_COLORS = ['#d8b070', '#a08060', '#fff0c0'];

/** Rayo gamma: una línea violeta que se apaga. */
interface Beam {
  x: number;
  y: number;
  dx: number;
  dy: number;
  length: number;
  t: number;
  duration: number;
}

const BEAM_SECONDS = 1;

/** Radio mínimo (celdas) con que se dibuja una nebulosa planetaria. */
const NEBULA_MIN_CELLS = 8;

export class Effects {
  private rings: Ring[] = [];
  private particles: Particle[] = [];
  private disks: DiskFx[] = [];
  private beams: Beam[] = [];
  private flash = { color: '#ffffff', t: 1, duration: 0.25, strength: 0 };
  private shake = { t: 0, amount: 0 };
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
    const mass = Number(e.mass) || 1;
    switch (e.type) {
      case 'supernova':
        this.explosion(
          x,
          y,
          ejectaRadius(factory(this.rules, 'supernova'), mass),
          'supernova',
          '#ffffff',
        );
        break;
      case 'supernova_ia':
        this.explosion(
          x,
          y,
          ejectaRadius(factory(this.rules, 'supernova_ia'), mass),
          'supernova_ia',
          '#fff6d0',
        );
        break;
      case 'kilonova':
        this.explosion(x, y, 6, 'kilonova', '#ffd700');
        break;
      case 'nebula':
        // La nube se dibuja más grande que el gas que deja, para que se vea la «flor».
        for (const [scale, thick] of [
          [1, 4],
          [0.6, 3],
        ] as const) {
          this.rings.push({
            x,
            y,
            radius:
              Math.max(
                NEBULA_MIN_CELLS,
                ejectaRadius(factory(this.rules, 'planetary_nebula'), mass) * 3,
              ) * scale,
            colors: NEBULA_PALETTE,
            t: 0,
            duration: this.rules.stars.phases.nebulaSeconds,
            thick,
          });
        }
        break;
      case 'black_hole_merge':
        this.shake = { t: 1.2, amount: 3 };
        this.rings.push({ x, y, radius: 30, colors: ['#8090c0'], t: 0, duration: 1.5, thick: 1 });
        break;
      case 'flare':
        // Un fogonazo: chispazo naranja pequeño en la estrella, sin aviso (eso es en el sistema).
        this.rings.push({
          x,
          y,
          radius: 2,
          colors: ['#ffd65a', '#ff8a3a'],
          t: 0,
          duration: 0.8,
          thick: 1,
        });
        this.burst(x, y, 10, 'flare', 0.05);
        break;
      case 'tidal_disruption':
        this.burst(x, y, 30, 'tidal_disruption', 0.08);
        break;
      case 'disk_formed':
        this.disks.push({ x, y, t: 0, duration: this.rules.planets.diskSeconds });
        break;
      case 'star_erased':
        // Se deshace: un anillo suave que se abre hasta el radio del gas.
        this.rings.push({
          x,
          y,
          radius: this.rules.powers.eraseRadius,
          colors: ['#c8d0f0', '#7aa0ff'],
          t: 0,
          duration: 0.8,
          thick: 2,
        });
        this.burst(x, y, 20, 'erased', 0.06);
        break;
      case 'black_hole_evaporated':
        // Radiación de Hawking de golpe: destello blanco, onda gravitatoria y sacudida.
        this.flash = { color: '#ffffff', t: 0, duration: 0.35, strength: 0.6 };
        this.shake = { t: 0.8, amount: 3 };
        this.rings.push({ x, y, radius: 20, colors: ['#8090c0'], t: 0, duration: 1.2, thick: 1 });
        break;
      case 'planet_impact':
        // Desde la región, un chispazo junto a la estrella.
        this.rings.push({ x, y, radius: 2, colors: ['#ffd65a'], t: 0, duration: 0.5, thick: 1 });
        break;
      case 'grb_fired':
        this.beams.push({
          x,
          y,
          dx: Number(e.dx) || 0,
          dy: Number(e.dy) || 0,
          length: Number(e.length) || 0,
          t: 0,
          duration: BEAM_SECONDS,
        });
        this.flash = { color: '#d0a0ff', t: 0, duration: 0.2, strength: 0.4 };
        break;
      case 'star_born':
        this.rings.push({ x, y, radius: 2.5, colors: ['#ffffff'], t: 0, duration: 0.4, thick: 1 });
        break;
      case 'nova':
        // Un fogonazo pequeño: la enana blanca quema de golpe el gas que le robó a su pareja.
        this.rings.push({
          x,
          y,
          radius: 2,
          colors: ['#ffffff', '#a0d0ff'],
          t: 0,
          duration: 0.6,
          thick: 1,
        });
        break;
      case 'system_formed':
      case 'system_grew':
        this.rings.push({ x, y, radius: 3.5, colors: ['#9affb0'], t: 0, duration: 0.6, thick: 1 });
        break;
      case 'runaway_star':
        this.rings.push({ x, y, radius: 1.5, colors: ['#ffd65a'], t: 0, duration: 0.5, thick: 1 });
        break;
    }
  }

  private explosion(x: number, y: number, radius: number, kind: string, flash: string) {
    this.flash = { color: flash, t: 0, duration: 0.3, strength: 0.7 };
    this.rings.push({ x, y, radius, colors: [flash, '#ffb060'], t: 0, duration: 1.2, thick: 2 });
    this.burst(x, y, 50, kind, 0.25);
    this.shake = { t: 0.4, amount: 2 };
  }

  private burst(x: number, y: number, n: number, kind: string, speed: number) {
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

  update(dt: number): void {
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
    this.flash.t += dt;
    this.shake.t = Math.max(0, this.shake.t - dt);
  }

  private drawDisk(ctx: CanvasRenderingContext2D, camera: Camera, d: DiskFx): void {
    const k = d.t / d.duration;
    const [sx, sy] = camera.toScreen(d.x, d.y);
    const radius = (3 + 6 * (1 - k)) * camera.zoom;
    const n = 40;
    ctx.globalAlpha = 0.9 - 0.5 * k;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + d.t * 3;
      const rr = radius * (0.6 + (0.4 * ((i * 7) % 5)) / 4);
      ctx.fillStyle = DISK_COLORS[i % DISK_COLORS.length]!;
      ctx.fillRect(
        Math.round(sx + Math.cos(a) * rr),
        Math.round(sy + Math.sin(a) * rr * 0.35),
        1,
        1,
      );
    }
    ctx.globalAlpha = 1;
  }

  private drawBeam(ctx: CanvasRenderingContext2D, camera: Camera, b: Beam): void {
    const [x0, y0] = camera.toScreen(b.x, b.y);
    const [x1, y1] = camera.toScreen(b.x + b.dx * b.length, b.y + b.dy * b.length);
    const steps = Math.hypot(x1 - x0, y1 - y0);
    ctx.globalAlpha = Math.max(0, 1 - b.t / b.duration);
    for (let t = 0; t < steps; t++) {
      ctx.fillStyle = t % 3 ? '#b07aff' : '#ffffff';
      ctx.fillRect(
        Math.round(x0 + ((x1 - x0) * t) / steps),
        Math.round(y0 + ((y1 - y0) * t) / steps),
        1,
        1,
      );
    }
    ctx.globalAlpha = 1;
  }

  /** Desplazamiento de pantalla para la sacudida (en píxeles). */
  shakeOffset(time: number): [number, number] {
    if (this.shake.t <= 0) return [0, 0];
    const a = this.shake.amount * Math.min(1, this.shake.t);
    return [Math.round(Math.sin(time * 70) * a), Math.round(Math.cos(time * 53) * a)];
  }

  draw(ctx: CanvasRenderingContext2D, camera: Camera): void {
    for (const d of this.disks) this.drawDisk(ctx, camera, d);
    for (const b of this.beams) this.drawBeam(ctx, camera, b);
    for (const r of this.rings) {
      const k = r.t / r.duration;
      const [sx, sy] = camera.toScreen(r.x, r.y);
      const radius = r.radius * camera.cellPx * Math.sqrt(k);
      const n = Math.max(16, Math.round(radius * 3));
      ctx.globalAlpha = Math.max(0, 1 - k);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        ctx.fillStyle = r.colors[i % r.colors.length]!;
        for (let w = 0; w < r.thick; w++) {
          const rr = radius - w * 1.5;
          if (rr <= 0) continue;
          ctx.fillRect(Math.round(sx + Math.cos(a) * rr), Math.round(sy + Math.sin(a) * rr), 1, 1);
        }
      }
    }
    for (const p of this.particles) {
      const [sx, sy] = camera.toScreen(p.x, p.y);
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(sx), Math.round(sy), 1, 1);
    }
    if (this.flash.t < this.flash.duration) {
      ctx.globalAlpha = this.flash.strength * (1 - this.flash.t / this.flash.duration);
      ctx.fillStyle = this.flash.color;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    ctx.globalAlpha = 1;
  }
}
