// Mar abierto (rules/shore.ts): el barco de los puertos y los animales del agua nunca van sobre la
// orilla dibujada ni sobre la tierra, con sus márgenes de rules.json (surface.life.boat.shore y
// surface.fauna.shore).
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { boatLoop, loopPoint, openWater, openWaterNear, wakeRipples } from '../src/rules/shore';
import { boatAt } from '../src/render/surface/ports';
import { buildTownsWorld } from '../src/render/perf/townsScene';
import { sceneOf } from '../src/render/surfaceScene';
import { findPlanet } from '../src/sim/planets';

const BOAT = rules.surface.life.boat;
// 20 × 10 casillas: mar en las columnas 5 a 14, tierra el resto.
const COLS = 20;
const ROWS = 10;
const isSea = (k: number) => k % COLS >= 5 && k % COLS < 15;

describe('mar abierto', () => {
  it('lo que está a menos del margen de la tierra no es mar abierto', () => {
    expect(openWater(isSea, COLS, ROWS, 10, 5, 0.6)).toBe(true);
    expect(openWater(isSea, COLS, ROWS, 5.3, 5, 0.6)).toBe(false);
    expect(openWater(isSea, COLS, ROWS, 5.7, 5, 0.6)).toBe(true);
    expect(openWater(isSea, COLS, ROWS, 2, 5, 0)).toBe(false);
    // Arriba y abajo del mapa no hay mar.
    expect(openWater(isSea, COLS, ROWS, 10, 0.3, 0.6)).toBe(false);
  });

  it('el barco da vueltas alrededor del mar abierto más cercano a su puerto', () => {
    // Puerto en la primera columna de mar (tocando tierra).
    const port = 5 * COLS + 5;
    const home = openWaterNear(isSea, COLS, ROWS, port, BOAT.shore, BOAT.reach)!;
    expect(home).toEqual([6.5, 5.5]);
    expect(openWaterNear(() => false, COLS, ROWS, port, BOAT.shore, BOAT.reach)).toBeNull();
    const loop = boatLoop(isSea, COLS, ROWS, home, BOAT);
    expect(loop).toHaveLength(BOAT.samples);
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      const [x, y] = loopPoint(home, loop, a, BOAT);
      expect(openWater(isSea, COLS, ROWS, x, y, BOAT.shore)).toBe(true);
    }
    // Hacia el mar abierto llega a su radio; hacia la tierra se queda corto.
    expect(loop[0]).toBeGreaterThan(loop[BOAT.samples / 2]!);
  });

  it('la vuelta no da saltos: entre dos instantes seguidos se mueve poco', () => {
    const port = 5 * COLS + 5;
    const home = openWaterNear(isSea, COLS, ROWS, port, BOAT.shore, BOAT.reach)!;
    const loop = boatLoop(isSea, COLS, ROWS, home, BOAT);
    const da = 0.01;
    // Lo más que se mueve en da radianes sin saltos: el arco del radio y lo que cambia el radio.
    const maxStep = BOAT.radius * da * 3;
    let prev = loopPoint(home, loop, 0, BOAT);
    for (let a = da; a < Math.PI * 4; a += da) {
      const p = loopPoint(home, loop, a, BOAT);
      expect(Math.hypot(p[0] - prev[0], p[1] - prev[1])).toBeLessThan(maxStep);
      prev = p;
    }
  });

  it('la estela: ondas que nacen cada period, crecen y se apagan', () => {
    const w = BOAT.wake;
    const t = 10 * w.period + 0.1;
    const rings = wakeRipples(t, BOAT);
    expect(rings).toHaveLength(w.rings);
    // La más nueva acaba de nacer junto al barco; cada una es más grande y más tenue que la anterior.
    expect(rings[0]!.ago).toBeCloseTo(0.1);
    expect(rings[0]!.radius).toBeCloseTo(w.start + 0.1 * w.grow);
    for (let i = 1; i < rings.length; i++) {
      expect(rings[i]!.ago - rings[i - 1]!.ago).toBeCloseTo(w.period);
      expect(rings[i]!.radius).toBeGreaterThan(rings[i - 1]!.radius);
      expect(rings[i]!.alpha).toBeLessThan(rings[i - 1]!.alpha);
    }
    // Ninguna vive más de rings × period.
    for (let x = 0; x < 20; x += 0.07) {
      for (const r of wakeRipples(x, BOAT)) {
        expect(r.ago).toBeLessThan(w.rings * w.period);
        expect(r.alpha).toBeGreaterThan(0);
        expect(r.alpha).toBeLessThanOrEqual(w.alpha);
      }
    }
  });

  it('las ondas salen del casco: debajo del centro del dibujo, dentro de su casilla', () => {
    // art/terreno/objetos/boat.png (28 × 30) va abajo en su casilla de 48 (propSpot, BASE_LIFT 2):
    // el casco está en la fila 40 de 48, un tercio de casilla bajo el centro.
    expect(BOAT.wake.hull).toBeGreaterThan(0.25);
    expect(BOAT.wake.hull).toBeLessThan(0.5);
  });

  it('en los planetas de verdad, ningún barco pasa sobre la orilla ni salta', () => {
    const { world, planets } = buildTownsWorld(rules);
    let boats = 0;
    const dt = 1 / 60;
    for (const tp of planets) {
      const scene = sceneOf(world, rules, findPlanet(world, tp.planetId)!);
      if (!scene) continue;
      const { map } = scene;
      const sea = (k: number) => map.rel[k]! < 0;
      for (const port of scene.decor.ports) {
        let prev: [number, number] | null = null;
        for (let t = 0; t < 40; t += dt) {
          const at = boatAt(map, port.tile, t);
          if (!at) break;
          // Sin saltos de un fotograma al siguiente.
          if (prev) expect(Math.hypot(at[0] - prev[0], at[1] - prev[1])).toBeLessThan(0.05);
          prev = at;
          const x = (port.tile % map.cols) + 0.5 + at[0];
          const y = Math.floor(port.tile / map.cols) + 0.5 + at[1];
          expect(openWater(sea, map.cols, map.rows, x, y, BOAT.shore)).toBe(true);
          boats++;
        }
      }
    }
    expect(boats).toBeGreaterThan(0);
  });
});
