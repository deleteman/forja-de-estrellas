// Efectos con shader de la región (render Pixi, sesión 5): la tabla evento → onda y pulso, cómo
// avanza una onda, el radio de la lente de los agujeros negros con la masa, cuánto brilla cada
// estrella y que el shader de la lente pueda enlazarse. Los shaders no se compilan aquí (en Node no
// hay WebGL): se prueban con la escena de referencia en el navegador (?bench=region&fx=...).
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { EFFECT_TABLE } from '../src/render/fx/registry';
import { LENS_FRAGMENT, LENS_VERTEX } from '../src/render/pixi/region/lensShader';
import {
  LENS_SHARE,
  MAX_LENSES,
  NEBULA_PUFFS,
  SHADER_FX,
  bloomStrength,
  fxSeconds,
  lensPull,
  lensRadiusCells,
  nebulaPuffs,
  pulseAt,
  waveAt,
} from '../src/render/pixi/region/shaderFx';

describe('tabla de efectos con shader', () => {
  it('supernovas, kilonova, fusión de agujeros, novas y fogonazos tienen onda', () => {
    for (const ev of [
      'supernova',
      'supernova_ia',
      'kilonova',
      'black_hole_merge',
      'nova',
      'flare',
    ]) {
      expect(SHADER_FX[ev]?.waves.length).toBeGreaterThan(0);
    }
  });

  it('cada uno es de un evento que también tiene su efecto en el mapa', () => {
    for (const ev of Object.keys(SHADER_FX)) expect(EFFECT_TABLE.has(ev)).toBe(true);
  });

  it('la fusión de agujeros son dos ondas concéntricas, una tras otra', () => {
    const [a, b] = SHADER_FX.black_hole_merge!.waves;
    expect(b!.delay).toBeGreaterThan(a!.delay);
    expect(fxSeconds(SHADER_FX.black_hole_merge!)).toBeCloseTo(b!.delay + b!.seconds);
  });

  it('la kilonova brilla más que la supernova', () => {
    expect(SHADER_FX.kilonova!.pulse!.boost).toBeGreaterThan(SHADER_FX.supernova!.pulse!.boost);
  });
});

describe('una onda', () => {
  const spec = SHADER_FX.black_hole_merge!.waves[1]!;

  it('no está antes de su retraso ni después de acabar', () => {
    expect(waveAt(spec, spec.delay - 0.01)).toBeNull();
    expect(waveAt(spec, spec.delay + spec.seconds)).toBeNull();
  });

  it('crece hasta su radio y se apaga', () => {
    const early = waveAt(spec, spec.delay + 0.1)!;
    const late = waveAt(spec, spec.delay + spec.seconds * 0.9)!;
    expect(late.radiusCells).toBeGreaterThan(early.radiusCells);
    expect(late.radiusCells).toBeLessThanOrEqual(spec.radiusCells);
    expect(late.strength).toBeLessThan(early.strength);
  });

  it('el pulso del brillo se apaga en su tiempo', () => {
    const fx = SHADER_FX.supernova!;
    expect(pulseAt(fx, 0)).toBe(fx.pulse!.boost);
    expect(pulseAt(fx, fx.pulse!.seconds)).toBe(0);
    expect(pulseAt(SHADER_FX.black_hole_merge!, 0)).toBe(0);
  });
});

describe('lente de los agujeros negros', () => {
  it('el radio crece con la raíz de la masa, con el tope de la gravedad', () => {
    const base = rules.physics.gravityRange * LENS_SHARE;
    expect(lensRadiusCells(1, rules)).toBeCloseTo(base);
    expect(lensRadiusCells(4, rules)).toBeCloseTo(base * 2);
    const cap = rules.physics.reachByMass.maxScale;
    expect(lensRadiusCells(10000, rules)).toBeCloseTo(base * cap);
  });

  it('deforma más cerca del centro y nada en el borde ni fuera', () => {
    expect(lensPull(0, 10)).toBeGreaterThan(lensPull(5, 10));
    expect(lensPull(10, 10)).toBe(0);
    expect(lensPull(12, 10)).toBe(0);
  });

  it('el shader admite tantas lentes como dice MAX_LENSES y puede enlazarse', () => {
    expect(LENS_FRAGMENT).toContain(`uLenses[${MAX_LENSES}]`);
    // Los uniforms compartidos con el de vértice, con la misma precisión (highp).
    for (const u of ['uInputSize', 'uOutputFrame']) {
      expect(LENS_VERTEX).toContain(`uniform vec4 ${u}`);
      expect(LENS_FRAGMENT).toContain(`uniform highp vec4 ${u}`);
    }
  });
});

describe('brillo de cada estrella', () => {
  it('las azules brillan más que las rojas, dentro de 0,25..1', () => {
    expect(bloomStrength('#7aa0ff')).toBeGreaterThan(bloomStrength('#ff5a3a'));
    for (const c of ['#0000ff', '#ff0000', '#ffffff', 'raro']) {
      const b = bloomStrength(c);
      expect(b).toBeGreaterThanOrEqual(0.25);
      expect(b).toBeLessThanOrEqual(1);
    }
  });
});

describe('nubecillas de la nebulosa', () => {
  it('salen del centro, se abren y se apagan; siempre las mismas con la misma semilla', () => {
    const early = nebulaPuffs(7, 0.5, 10, 8, 5);
    const late = nebulaPuffs(7, 8, 10, 8, 5);
    expect(early).toHaveLength(NEBULA_PUFFS);
    const reach = (ps: typeof early) => Math.max(...ps.map((p) => Math.hypot(p.dx, p.dy)));
    expect(reach(late)).toBeGreaterThan(reach(early));
    expect(reach(late)).toBeLessThanOrEqual(8);
    expect(nebulaPuffs(7, 8, 10, 8, 5)).toEqual(late);
    expect(late.every((p) => p.color >= 0 && p.color < 5 && p.alpha >= 0 && p.alpha <= 1)).toBe(
      true,
    );
    expect(nebulaPuffs(7, 10, 10, 8, 5)).toEqual([]);
  });
});
