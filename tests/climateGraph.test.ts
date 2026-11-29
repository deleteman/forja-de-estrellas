// Gráfica de clima de la pestaña Vida (fase 9): muestras con el clima, escala y barras.
import { describe, expect, it } from 'vitest';
import { CLIMATE } from '../src/rules/climate';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import type { PopulationSample } from '../src/rules/population';
import {
  CLIMATE_GRAPH_H,
  climateBarPx,
  climateGraphRow,
  climateGraphShown,
  climateSeries,
  climateSpan,
} from '../src/render/ui/climateGraph';
import { CLIMATE_COLD, CLIMATE_WARM } from '../src/render/ui/climateText';
import { lifeRows } from '../src/render/ui/lifeTab';
import { startLife } from '../src/sim/life';
import { formPlanets } from '../src/sim/planets';
import { hasLived, samplePopulations } from '../src/sim/population';
import { addStar, createWorld, drainEvents } from '../src/sim/world';

/** Un ctx que apunta el color de cada fillRect. */
function recordingCtx(): { ctx: CanvasRenderingContext2D; fills: string[] } {
  const fills: string[] = [];
  const state: Record<string | symbol, unknown> = { fillStyle: '', imageSmoothingEnabled: true };
  const ctx = new Proxy(state, {
    get: (t, k) => {
      if (k === 'fillRect') return () => fills.push(String(t.fillStyle));
      return k in t ? t[k] : () => undefined;
    },
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, fills };
}

function lifePlanet() {
  const world = createWorld(rules, 3);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const s = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, s, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  startLife(world, p, s);
  drainEvents(world);
  return { world, p };
}

describe('muestras con clima', () => {
  it('cada muestra apunta el clima de la ficha (con Calentar), redondeado a una décima', () => {
    const { world, p } = lifePlanet();
    p.climate = 1.234;
    p.heat = 1;
    samplePopulations(world, rules);
    expect(p.stats!.samples.at(-1)![3]).toBe(2.2);
  });

  it('sin vida, el planeta se apunta en cuanto su clima se mueve, sin contar como vida', () => {
    const { world, p } = lifePlanet();
    p.life = null;
    p.stats = undefined;
    samplePopulations(world, rules);
    expect(p.stats).toBeUndefined();
    p.climate = -1;
    samplePopulations(world, rules);
    expect(p.stats!.samples.at(-1)).toEqual([world.year, 0, 0, -1]);
    expect(hasLived(p)).toBe(false);
  });

  it('las estadísticas de antes (sin la marca) y las que ven llegar la vida cuentan como vida', () => {
    const { world, p } = lifePlanet();
    p.stats = { samples: [[0, 0, 0]], every: 10, max: 0 };
    const life = p.life;
    p.life = null;
    expect(hasLived(p)).toBe(true);
    p.stats = { samples: [], every: 10, max: 0, lived: false };
    expect(hasLived(p)).toBe(false);
    p.life = life;
    world.year += rules.life.checkYears;
    samplePopulations(world, rules);
    p.life = null;
    expect(hasLived(p)).toBe(true);
  });

  it('las muestras viejas, sin clima, no cuentan para la gráfica', () => {
    const samples: PopulationSample[] = [
      [0, 1, 0],
      [10, 1, 0, 0.5],
      [20, 1, 0, 1.5],
    ];
    expect(climateSeries(samples)).toEqual([0.5, 1.5]);
  });
});

describe('cuándo hay gráfica', () => {
  it('hace falta más de una muestra y que el clima se haya movido de 0', () => {
    expect(climateGraphShown([1])).toBe(false);
    expect(climateGraphShown([0, 0, 0])).toBe(false);
    expect(climateGraphShown([0, 0.3])).toBe(true);
    expect(climateGraphShown([0, -1])).toBe(true);
  });

  it('la pestaña Vida gana la fila debajo de la de población cuando el clima se mueve', () => {
    const { world, p } = lifePlanet();
    p.stats = {
      samples: [
        [0, 0, 10, 0],
        [10, 0, 10, 0],
      ],
      every: 10,
      max: 0,
    };
    const flat = lifeRows(world, rules, p, null, 0);
    p.stats.samples.push([20, 0, 10, 2.5]);
    const warm = lifeRows(world, rules, p, null, 0);
    expect(warm).toHaveLength(flat.length + 1);
    expect(warm.at(-1)!.h).toBeGreaterThanOrEqual(CLIMATE_GRAPH_H);
  });
});

describe('sin vida', () => {
  it('la pestaña Vida dice que no hay vida y, si el clima se ha movido, enseña su gráfica', () => {
    const { world, p } = lifePlanet();
    p.life = null;
    p.stats = undefined;
    expect(lifeRows(world, rules, p, null, 0)).toHaveLength(1);
    p.climate = 1.5;
    for (let i = 0; i < 3; i++) {
      world.year += rules.life.checkYears;
      samplePopulations(world, rules);
    }
    const rows = lifeRows(world, rules, p, null, 0);
    expect(rows).toHaveLength(2);
    expect(rows[1]!.h).toBeGreaterThanOrEqual(CLIMATE_GRAPH_H);
  });
});

describe('escala y barras', () => {
  it('la escala llega al menos a warnAtC, para que la raya del umbral siempre se vea', () => {
    expect(CLIMATE.warnAtC).toBe(2);
    expect(climateSpan([0.4, -0.2])).toBe(2);
    expect(climateSpan([0.4, 3.5])).toBe(3.5);
    expect(climateSpan([-4, 1])).toBe(4);
  });

  it('lo cálido sube, lo frío baja y nada pasa de media gráfica', () => {
    expect(climateBarPx(2, 4, 14)).toBe(7);
    expect(climateBarPx(-2, 4, 14)).toBe(-7);
    expect(climateBarPx(0, 4, 14)).toBe(0);
    expect(climateBarPx(9, 4, 14)).toBe(14);
  });

  it('se pinta en cálido y frío según el signo', () => {
    const warm = climateGraphRow([
      [0, 0, 0, 0],
      [10, 0, 0, 3],
    ])!;
    const a = recordingCtx();
    warm.draw(a.ctx, 0, 0, 60);
    const cold = climateGraphRow([
      [0, 0, 0, 0],
      [10, 0, 0, -3],
    ])!;
    const b = recordingCtx();
    cold.draw(b.ctx, 0, 0, 60);
    // Además de las rayas punteadas (de los dos colores), barras de su color.
    const count = (f: string[], c: string) => f.filter((x) => x === c).length;
    expect(count(a.fills, CLIMATE_WARM)).toBeGreaterThan(count(a.fills, CLIMATE_COLD));
    expect(count(b.fills, CLIMATE_COLD)).toBeGreaterThan(count(b.fills, CLIMATE_WARM));
  });
});
