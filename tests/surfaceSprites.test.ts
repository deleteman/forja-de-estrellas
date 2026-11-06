// Más sprites animados en la superficie (opcional de la fase 5): aves que vuelan en V sobre los
// bosques, ballenas que salen a respirar en mar abierto (solo en el profundo) y naves que despegan
// de las ciudades espaciales. Todo con semilla: nada se guarda.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { SURFACE, type SurfaceMap } from '../src/rules/surface';
import { birdDots, surfaceDecor, whaleAt } from '../src/rules/surfaceDecor';
import { LIFE_LOOK, STAGE_LOOKS, type LifeLayer } from '../src/rules/surfaceLife';
import { SURFACE_ENTITIES } from '../src/render/surface/registry';
import { describeAt, drawLifeDetails } from '../src/render/surfaceCreatures';
import { sceneColors, type SceneCiv, type SurfaceScene } from '../src/render/surfaceScene';

const s = rules.surface;
const B = (id: string) => SURFACE.biomes.findIndex((b) => b.id === id);
const COLS = 60;
const ROWS = 30;
const at = (i: number, j: number) => j * COLS + i;

/** Mar profundo en las columnas < 20 (costa en 20-21), bosque en 30-45 y llano el resto. */
function scene(stage = 'space', seed = 1): SurfaceScene {
  const n = COLS * ROWS;
  const rel = new Float32Array(n);
  const biome = new Uint8Array(n);
  const growth = new Int16Array(n).fill(-1);
  let seaCount = 0;
  for (let k = 0; k < n; k++) {
    const i = k % COLS;
    if (i < 20) {
      rel[k] = -0.2;
      biome[k] = B('deep_sea');
    } else if (i < 22) {
      rel[k] = -0.02;
      biome[k] = B('sea');
    } else {
      rel[k] = 0.05;
      biome[k] = B('grass');
      if (i >= 30 && i < 46) growth[k] = B('forest');
    }
    if (rel[k]! < 0) seaCount++;
  }
  const map: SurfaceMap = {
    cols: COLS,
    rows: ROWS,
    banded: false,
    rel,
    biome,
    seaCount,
    type: 'ocean',
    tempK: 288,
    water: 0.3,
  };
  const layer: LifeLayer = {
    microbes: new Uint8Array(n),
    growth,
    cities: [
      { tile: at(50, 10), civId: 1, capital: true },
      { tile: at(52, 20), civId: 1, capital: false },
    ],
    owner: new Int32Array(n),
  };
  const civ: SceneCiv = { color: '#ff0000', look: STAGE_LOOKS[stage] ?? null, rel: 5 };
  const civs = new Map([[1, civ]]);
  const decor = surfaceDecor(
    map,
    layer,
    () => civ,
    seed,
    1,
    s.life,
    true,
    SURFACE.biomes,
    s.levels,
  );
  const colors = sceneColors(map, layer, civs, false, decor);
  return { key: 'k', map, layer, colors, civs, fallout: false, decor, microbeTiles: [] };
}

/** Un contexto que apunta el color de cada rectángulo. */
function recorder(): { ctx: CanvasRenderingContext2D; fills: string[] } {
  const fills: string[] = [];
  const ctx = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect() {
      fills.push(String(this.fillStyle));
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, fills };
}

const FRAME = { x: 0, y: 0, cw: 4, ch: 4, scroll: 0, width: COLS * 4 };

describe('dónde salen', () => {
  it('las aves sobre el bosque y las ballenas en el mar profundo, lejos de la costa', () => {
    const sc = scene();
    // Tantas como quepan con su separación, sin pasar de rules.json.
    expect(sc.decor.birds.length).toBeGreaterThan(0);
    expect(sc.decor.birds.length).toBeLessThanOrEqual(s.life.birdFlocks);
    expect(sc.decor.whales.length).toBeGreaterThan(0);
    expect(sc.decor.whales.length).toBeLessThanOrEqual(s.life.whalePods);
    for (const k of sc.decor.birds) expect(sc.layer.growth[k]).toBe(B('forest'));
    for (const k of sc.decor.whales) {
      expect(sc.map.rel[k]!).toBeLessThan(s.levels.deepBelow);
      // Ninguna tierra a 2 casillas (dando la vuelta a lo ancho).
      const i = k % COLS;
      const j = Math.floor(k / COLS);
      for (let dj = -2; dj <= 2; dj++) {
        for (let di = -2; di <= 2; di++) {
          if (j + dj < 0 || j + dj >= ROWS) continue;
          expect(sc.map.rel[(j + dj) * COLS + ((i + di + COLS) % COLS)]!).toBeLessThan(0);
        }
      }
    }
  });

  it('con la misma semilla, en el mismo sitio; con otra, en otro', () => {
    expect(scene('space', 1).decor.birds).toEqual(scene('space', 1).decor.birds);
    expect(scene('space', 1).decor.whales).toEqual(scene('space', 1).decor.whales);
    expect(scene('space', 2).decor.birds).not.toEqual(scene('space', 1).decor.birds);
  });

  it('sin niveles (sin mar profundo) no hay ballenas', () => {
    const sc = scene();
    const d = surfaceDecor(sc.map, sc.layer, () => null, 1, 1, s.life, true);
    expect(d.whales).toEqual([]);
  });
});

describe('cómo se mueven', () => {
  it('la bandada es una V de cinco que da vueltas y bate las alas', () => {
    const a = birdDots(100, 0);
    const b = birdDots(100, 3);
    expect(a).toHaveLength(5);
    expect(a).not.toEqual(b);
    expect(birdDots(100, 3)).toEqual(b);
    // Cerca de su sitio.
    for (const [dx, dy] of b) expect(Math.hypot(dx, dy)).toBeLessThan(4.5);
  });

  it('la ballena solo se ve cuando sale a respirar, y entonces echa el chorro', () => {
    let seen = 0;
    let spouts = 0;
    const steps = 600;
    for (let i = 0; i < steps; i++) {
      const w = whaleAt(77, i * 0.05);
      if (w) seen++;
      if (w?.spout) spouts++;
    }
    expect(seen).toBeGreaterThan(0);
    expect(seen).toBeLessThan(steps * 0.6);
    expect(spouts).toBeGreaterThan(0);
    expect(spouts).toBeLessThan(seen);
  });
});

describe('se dibujan y se tocan', () => {
  it('están en la tabla de cosas de la superficie', () => {
    const ids = SURFACE_ENTITIES.map((e) => e.id);
    for (const id of ['birds', 'whales', 'launches']) expect(ids).toContain(id);
  });

  it('aves y ballenas se pintan con sus colores', () => {
    const sc = scene();
    const { ctx, fills } = recorder();
    // En t = 0,1 alguna ballena está fuera (la fase de cada una es distinta): se busca un momento.
    let time = 0;
    while (!sc.decor.whales.some((c) => whaleAt(c, time)) && time < 10) time += 0.1;
    drawLifeDetails(ctx, sc, FRAME, time, () => false, {
      layer: 'under',
      creatures: true,
      shimmerShare: 0,
    });
    expect(fills).toContain(LIFE_LOOK.bird);
    expect(fills).toContain(LIFE_LOOK.whale);
  });

  it('las naves despegan con llama solo de las ciudades que ya viajan al espacio', () => {
    const launch = (stage: string) => {
      const sc = scene(stage);
      const { ctx, fills } = recorder();
      // Un poco después de despegar, en un fotograma con llama.
      drawLifeDetails(ctx, sc, FRAME, 0.3, () => false, {
        layer: 'over',
        creatures: true,
        shimmerShare: 0,
      });
      return fills;
    };
    expect(launch('space')).toContain(LIFE_LOOK.rocketFlame);
    expect(launch('industrial')).not.toContain(LIFE_LOOK.rocketFlame);
  });

  it('tocar una bandada dice qué es', () => {
    const sc = scene();
    const c = sc.decor.birds[0]!;
    const [dx, dy] = birdDots(c, 2)[0]!;
    const x = (c % COLS) + 0.5 + dx;
    const y = Math.floor(c / COLS) + 0.5 + dy;
    const env = { civName: () => undefined, cityName: () => '', reach: 0.6 };
    expect(describeAt(sc, x, y, 2, env)).toBe('Bandada de aves');
  });
});
