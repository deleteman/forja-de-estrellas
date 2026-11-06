// Los gigantes sin suelo: cada banda de nubes corre a su velocidad, unas hacia un lado y otras
// hacia el otro (bandScroll, la misma cuenta para el Canvas y para Pixi), y la escena de
// referencia puede abrir uno (&giant=1).
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { bandScroll } from '../src/render/surfaceLayout';
import { benchSurfacePlanet, buildBenchWorld } from '../src/render/perf/benchScene';
import { findPlanet } from '../src/sim/planets';

const s = rules.surface;

describe('bandas de los gigantes', () => {
  it('quietas en el momento 0: el borde izquierdo es el giro de la vista', () => {
    for (let band = 0; band < 6; band++) expect(bandScroll(band, 12, 0, s.cols, s)).toBe(12);
  });

  it('las pares van hacia un lado y las impares hacia el otro, a tres velocidades', () => {
    const shift = (band: number) => bandScroll(band, 0, 1, s.cols, s);
    expect(shift(0)).toBeGreaterThan(0);
    expect(shift(1)).toBeLessThan(0);
    expect(shift(2)).toBeGreaterThan(0);
    const base = s.bandSpeed * s.cols;
    expect(shift(0)).toBeCloseTo(base);
    expect(Math.abs(shift(1))).toBeCloseTo(base * 1.5);
    expect(shift(2)).toBeCloseTo(base * 2);
    expect(shift(3)).toBeCloseTo(-base);
  });

  it('la escena de referencia abre un gigante si se le pide', () => {
    const world = buildBenchWorld(rules);
    const id = benchSurfacePlanet(world, true);
    expect(id).not.toBeNull();
    expect(findPlanet(world, id!)!.cls).toBe('giant');
    expect(benchSurfacePlanet(world)).not.toBe(id);
  });
});
