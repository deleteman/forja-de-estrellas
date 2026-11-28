// Los efectos con shader de la región (solo Pixi; el Canvas sigue con sus anillos y partículas):
// ondas de choque por evento, pulsos del brillo, la lente de los agujeros negros y cuánto brilla
// cada estrella. Aquí solo hay tablas y cuentas; pixi/region/RegionShaders.ts las pone en marcha.
// Puro: no importa pixi.js.
import { rules as baseRules, type Rules } from '../../../rules/config';
import type { SimEvent } from '../../../sim/events';
import { reachScale } from '../../../rules/physics';

/** Una onda de choque: empieza `delay` s tras el evento, crece hasta `radiusCells` en `seconds`. */
export interface WaveSpec {
  delay: number;
  seconds: number;
  radiusCells: number;
  /** Cuánto desplaza (px de la textura interna) y su anchura (px). */
  amplitude: number;
  wavelength: number;
  /** Brillo del frente de onda (1 = nada). */
  brightness: number;
}

/** Lo que dispara un evento: ondas y un pulso del brillo (bloom) de `boost` durante `seconds`. */
export interface ShaderFx {
  waves: readonly WaveSpec[];
  pulse?: { boost: number; seconds: number };
}

const wave = (more: Partial<WaveSpec> & Pick<WaveSpec, 'radiusCells'>): WaveSpec => ({
  delay: 0,
  seconds: 1.2,
  amplitude: 12,
  wavelength: 24,
  brightness: 1.1,
  ...more,
});

/**
 * Tabla evento → efecto con shader. Supernova: onda hasta donde llega su gas; kilonova: onda y
 * brillo dorado alto; fusión de agujeros: dos ondas concéntricas (la sacudida ya la pone el mapa);
 * nova y fogonazo: onda pequeña y pulso corto del halo.
 */
export const SHADER_FX: Readonly<Record<string, ShaderFx>> = {
  supernova: { waves: [wave({ radiusCells: 14 })], pulse: { boost: 1.5, seconds: 0.8 } },
  supernova_ia: {
    waves: [wave({ radiusCells: 12, amplitude: 10 })],
    pulse: { boost: 1.3, seconds: 0.7 },
  },
  kilonova: {
    waves: [wave({ radiusCells: 8, amplitude: 8, brightness: 1.3 })],
    pulse: { boost: 2.5, seconds: 1.2 },
  },
  black_hole_merge: {
    waves: [
      wave({ radiusCells: 30, seconds: 1.5, amplitude: 6, wavelength: 40, brightness: 1 }),
      wave({
        radiusCells: 30,
        seconds: 1.5,
        amplitude: 6,
        wavelength: 40,
        brightness: 1,
        delay: 0.3,
      }),
    ],
  },
  nova: {
    waves: [wave({ radiusCells: 3, seconds: 0.6, amplitude: 4, wavelength: 10 })],
    pulse: { boost: 0.8, seconds: 0.4 },
  },
  flare: {
    waves: [wave({ radiusCells: 2, seconds: 0.5, amplitude: 3, wavelength: 8 })],
    pulse: { boost: 0.5, seconds: 0.3 },
  },
};

/**
 * El efecto con shader de un evento. El choque de dos estrellas (`merge` de tipo `stars`) lanza
 * su onda al juntarse, tras la espiral (rules.json `collisions.mergeFx`), hasta la cáscara.
 */
export function shaderFxOf(e: SimEvent, rules: Rules = baseRules): ShaderFx | undefined {
  if (e.type === 'merge') {
    if (e.kind !== 'stars') return undefined;
    const m = rules.collisions.mergeFx;
    return {
      waves: [
        wave({
          radiusCells: m.shellCells * 1.5,
          seconds: m.shellSeconds,
          amplitude: 6,
          wavelength: 20,
          delay: m.spiralSeconds,
          brightness: 1.2,
        }),
      ],
    };
  }
  return SHADER_FX[e.type];
}

/** Cómo va una onda `t` segundos después de su evento: radio en celdas y fuerza (0..1), o null. */
export function waveAt(
  spec: WaveSpec,
  t: number,
): { radiusCells: number; strength: number } | null {
  const k = (t - spec.delay) / spec.seconds;
  if (k < 0 || k >= 1) return null;
  // Sale deprisa y frena; se apaga al llegar.
  return { radiusCells: spec.radiusCells * Math.sqrt(k), strength: 1 - k };
}

/** Cuánto suma el pulso al brillo `t` segundos después de su evento. */
export function pulseAt(fx: ShaderFx, t: number): number {
  const p = fx.pulse;
  if (!p || t < 0 || t >= p.seconds) return 0;
  return p.boost * (1 - t / p.seconds);
}

/** Lo que dura un efecto entero (para olvidarlo). */
export function fxSeconds(fx: ShaderFx): number {
  return Math.max(fx.pulse?.seconds ?? 0, ...fx.waves.map((w) => w.delay + w.seconds));
}

/** Parte del alcance de la gravedad que deforma la lente de un agujero negro. */
export const LENS_SHARE = 0.25;
/** Agujeros negros que deforman a la vez (uniforms del shader). */
export const MAX_LENSES = 8;

/**
 * Radio (celdas) de la lente de un agujero negro de `mass` soles: una parte del alcance de su
 * gravedad, que crece con la raíz de la masa (reachScale, con su tope) como en el GDD.
 */
export function lensRadiusCells(mass: number, rules: Rules): number {
  return rules.physics.gravityRange * LENS_SHARE * reachScale(mass, rules);
}

/**
 * Desplazamiento de la lente a `d` de su centro, en fracción del radio: hacia el centro, mayor
 * cuanto más cerca y cero en el borde. Igual que en el shader de RegionShaders.ts.
 */
export function lensPull(d: number, radius: number, strength = LENS_STRENGTH): number {
  if (radius <= 0 || d >= radius) return 0;
  const k = 1 - d / radius;
  return strength * k * k;
}

/** Cuánto encoge la lente lo que hay en su centro (0..1). */
export const LENS_STRENGTH = 0.45;

/**
 * Cuánto brilla (bloom) una estrella de color `hex`: las azules más que las rojas. Entre 0,25 y 1.
 */
export function bloomStrength(hex: string): number {
  const v = parseInt(hex.replace('#', '').slice(0, 6), 16);
  if (!Number.isFinite(v)) return 0.5;
  const r = ((v >> 16) & 255) / 255;
  const b = (v & 255) / 255;
  return Math.max(0.25, Math.min(1, 0.6 + 0.4 * (b - r)));
}

/** Nubecillas de una nebulosa planetaria (solo Pixi): cuántas y cuánto del radio recorren. */
export const NEBULA_PUFFS = 14;

/** Una nubecilla en un momento: desplazamiento (celdas), tamaño (celdas), color y transparencia. */
export interface Puff {
  dx: number;
  dy: number;
  size: number;
  color: number;
  alpha: number;
}

/**
 * Las nubecillas de una nebulosa `t` segundos después de nacer (dura `seconds`, llega a `radius`
 * celdas): salen del centro en todas direcciones, crecen y se apagan. Siempre las mismas para una
 * misma semilla. `colors` es cuántos colores tiene la paleta.
 */
export function nebulaPuffs(
  seed: number,
  t: number,
  seconds: number,
  radius: number,
  colors: number,
): Puff[] {
  if (t < 0 || t >= seconds) return [];
  const k = t / seconds;
  let s = seed >>> 0 || 1;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const out: Puff[] = [];
  for (let i = 0; i < NEBULA_PUFFS; i++) {
    const a = (i / NEBULA_PUFFS) * Math.PI * 2 + rnd() * 0.6;
    const reach = radius * (0.35 + 0.65 * rnd()) * Math.sqrt(k);
    out.push({
      dx: Math.cos(a) * reach,
      dy: Math.sin(a) * reach,
      size: radius * (0.12 + 0.18 * k) * (0.7 + 0.6 * rnd()),
      color: i % Math.max(1, colors),
      // Aparece deprisa y se apaga despacio.
      alpha: Math.min(1, k * 8) * (1 - k) * 0.2,
    });
  }
  return out;
}
