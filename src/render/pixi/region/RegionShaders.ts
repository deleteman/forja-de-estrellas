// Los shaders de la vista de región (render Pixi): la lente de cada agujero negro, que deforma lo
// que hay detrás, y las ondas de choque de la tabla SHADER_FX (supernovas, kilonova, fusión de
// agujeros, novas, fogonazos), más el pulso que dan al brillo. Se aplican como filtros sobre la
// escena de la región; la interfaz va en otro lienzo y no se deforma. En modo ligero, nada.
import { Filter, GlProgram, Rectangle, type Container } from 'pixi.js';
import { ShockwaveFilter } from 'pixi-filters';
import type { Rules } from '../../../rules/config';
import type { Body } from '../../../sim/bodies';
import type { SimEvent } from '../../../sim/events';
import type { Camera } from '../../camera';
import { nebulaRadius } from '../../fx/nebula';
import type { Painter } from '../../painter';
import { NEBULA_PALETTE } from '../../starColors';
import { LENS_FRAGMENT, LENS_VERTEX } from './lensShader';
import {
  LENS_STRENGTH,
  MAX_LENSES,
  SHADER_FX,
  fxSeconds,
  lensRadiusCells,
  nebulaPuffs,
  pulseAt,
  waveAt,
  type ShaderFx,
} from './shaderFx';

/** Ondas a la vez (las más viejas se olvidan). */
const MAX_WAVES = 4;
/** Por pequeño que se vea, el radio de la lente en pantalla no baja de esto (px). */
const MIN_LENS_PX = 6;

interface Running {
  fx: ShaderFx;
  x: number;
  y: number;
  /** Reloj al empezar (se pone en el primer fotograma tras el evento). */
  at: number | null;
}

export interface RegionShaderFrame {
  bodies: readonly Body[];
  rules: Rules;
  camera: Pick<Camera, 'toScreen' | 'cellPx'>;
  clock: number;
  viewW: number;
  viewH: number;
}

export class RegionShaders {
  /** En modo ligero no hay lente, ni ondas, ni pulsos. */
  enabled = true;
  private readonly lens: Filter;
  private readonly lensData = new Float32Array(MAX_LENSES * 4);
  private readonly waves: ShockwaveFilter[] = [];
  private running: Running[] = [];
  /** Nebulosas planetarias que se están abriendo (sus nubecillas). */
  private nebulas: Array<{ x: number; y: number; mass: number; seed: number; at: number | null }> =
    [];

  constructor(private readonly target: Container) {
    this.lens = new Filter({
      glProgram: GlProgram.from({
        vertex: LENS_VERTEX,
        fragment: LENS_FRAGMENT,
        name: 'black-hole-lens',
      }),
      resources: {
        lensUniforms: {
          uLenses: { value: this.lensData, type: 'vec4<f32>', size: MAX_LENSES },
          uCount: { value: 0, type: 'f32' },
        },
      },
    });
    for (let i = 0; i < MAX_WAVES; i++) this.waves.push(new ShockwaveFilter({ speed: 1 }));
  }

  onEvent(e: SimEvent): void {
    if (e.type === 'nebula') this.addNebula(e);
    const fx = SHADER_FX[e.type];
    const x = Number(e.x);
    const y = Number(e.y);
    if (!fx || !Number.isFinite(x) || !Number.isFinite(y)) return;
    this.running.push({ fx, x, y, at: null });
    if (this.running.length > MAX_WAVES) this.running.shift();
  }

  /** Pone los filtros del fotograma; devuelve el brillo de más (pulsos) para el Painter. */
  render(f: RegionShaderFrame): number {
    for (const r of this.running) r.at ??= f.clock;
    this.running = this.running.filter((r) => f.clock - r.at! < fxSeconds(r.fx));
    if (!this.enabled) {
      this.target.filters = null;
      return 0;
    }
    const filters: Filter[] = [];
    if (this.updateLenses(f) > 0) filters.push(this.lens);
    let boost = 0;
    let used = 0;
    for (const r of this.running) {
      const t = f.clock - r.at!;
      boost += pulseAt(r.fx, t);
      const [sx, sy] = f.camera.toScreen(r.x, r.y);
      for (const spec of r.fx.waves) {
        const w = waveAt(spec, t);
        if (!w || used >= this.waves.length) continue;
        const filter = this.waves[used++]!;
        const radius = Math.max(4, w.radiusCells * f.camera.cellPx);
        filter.center = { x: sx, y: sy };
        filter.time = radius;
        filter.radius = radius + spec.wavelength;
        filter.amplitude = spec.amplitude * w.strength;
        filter.wavelength = spec.wavelength;
        filter.brightness = 1 + (spec.brightness - 1) * w.strength;
        filters.push(filter);
      }
    }
    this.target.filterArea = new Rectangle(0, 0, f.viewW, f.viewH);
    this.target.filters = filters.length > 0 ? filters : null;
    return boost;
  }

  private addNebula(e: SimEvent): void {
    const x = Number(e.x);
    const y = Number(e.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const seed = Math.round(x * 131 + y * 977) + (Number(e.id) || 0);
    this.nebulas.push({ x, y, mass: Number(e.mass) || 1, seed, at: null });
    if (this.nebulas.length > MAX_WAVES) this.nebulas.shift();
  }

  /**
   * Las nubecillas de las nebulosas: discos de sus colores que se suman a lo de debajo (capa de
   * luz), encima de los anillos que dibuja el mapa.
   */
  paint(p: Painter, f: RegionShaderFrame): void {
    const seconds = f.rules.stars.phases.nebulaSeconds;
    for (const n of this.nebulas) n.at ??= f.clock;
    this.nebulas = this.nebulas.filter((n) => f.clock - n.at! < seconds);
    if (!this.enabled || this.nebulas.length === 0) return;
    p.layer('light');
    for (const n of this.nebulas) {
      const radius = nebulaRadius(n.mass, f.rules);
      const [cx, cy] = f.camera.toScreen(n.x, n.y);
      const puffs = nebulaPuffs(n.seed, f.clock - n.at!, seconds, radius, NEBULA_PALETTE.length);
      for (const puff of puffs) {
        const color = NEBULA_PALETTE[puff.color]!;
        const sx = cx + puff.dx * f.camera.cellPx;
        const sy = cy + puff.dy * f.camera.cellPx;
        const r = Math.max(1, puff.size * f.camera.cellPx);
        // Un borde tenue y un centro más vivo: nubes suaves con píxeles.
        p.annulus(sx, sy, 0, r, color, puff.alpha * 0.5);
        p.annulus(sx, sy, 0, r * 0.55, color, puff.alpha);
      }
    }
    p.layer('base');
  }

  /** Las lentes de los agujeros negros que se ven; devuelve cuántas. */
  private updateLenses(f: RegionShaderFrame): number {
    let n = 0;
    for (const b of f.bodies) {
      if (b.phase !== 'black_hole' || n >= MAX_LENSES) continue;
      const [sx, sy] = f.camera.toScreen(b.x, b.y);
      const r = Math.max(MIN_LENS_PX, lensRadiusCells(b.mass, f.rules) * f.camera.cellPx);
      if (sx < -r || sy < -r || sx > f.viewW + r || sy > f.viewH + r) continue;
      this.lensData.set([sx, sy, r, LENS_STRENGTH], n * 4);
      n++;
    }
    const u = this.lens.resources.lensUniforms.uniforms;
    u.uCount = n;
    return n;
  }

  destroy(): void {
    this.target.filters = null;
    this.lens.destroy();
    for (const w of this.waves) w.destroy();
  }
}
