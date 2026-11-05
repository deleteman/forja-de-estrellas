// Rendimiento de la superficie con vida: la escena no se rehace en cada fotograma mientras la vida
// se extiende (crece a saltos, `visualSteps`), la imagen se escribe píxel a píxel en un ImageData
// y las huellas de las ediciones se calculan una vez por pincelada.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { sceneBuilds, sceneOf } from '../src/render/surfaceScene';
import { paintScene, rgbOf } from '../src/render/surfaceTexture';
import { startLife } from '../src/sim/life';
import { formPlanets } from '../src/sim/planets';
import { surfaceLifeInput, visualStep } from '../src/sim/surface';
import { addStar, createWorld } from '../src/sim/world';

function livingPlanet() {
  const world = createWorld(rules, 9);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = 1;
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.1, gases: 0.18, carbon: 0.02 };
  p.elements = [1, 6, 7, 8, 15, 16];
  startLife(world, p, star);
  return { world, p };
}

describe('la vida crece a saltos en la superficie', () => {
  it('visualStep redondea hacia abajo a visualSteps saltos; lo que empieza ya se ve', () => {
    expect(visualStep(0, 32)).toBe(0);
    expect(visualStep(0.0001, 32)).toBe(1 / 32);
    expect(visualStep(0.5, 32)).toBe(0.5);
    expect(visualStep(0.52, 32)).toBe(16 / 32);
    expect(visualStep(1.3, 32)).toBe(1);
    expect(visualStep(Number.NaN, 32)).toBe(0);
  });

  it('los microbios de la superficie van a saltos', () => {
    const { world, p } = livingPlanet();
    const steps = rules.surface.life.visualSteps;
    for (let i = 0; i < 50; i++) {
      world.year += 3e6;
      const m = surfaceLifeInput(world, rules, p).microbes;
      expect(Math.abs(m * steps - Math.round(m * steps))).toBeLessThan(1e-9);
    }
  });

  it('mientras se extiende, la escena se rehace pocas veces (no en cada fotograma)', () => {
    const { world, p } = livingPlanet();
    const before = sceneBuilds;
    // 600 fotogramas a mucha velocidad: 120 millones de años.
    for (let f = 0; f < 600; f++) {
      world.year += 2e5;
      sceneOf(world, rules, p);
    }
    expect(sceneBuilds - before).toBeLessThanOrEqual(rules.surface.life.visualSteps);
  });
});

describe('la imagen se escribe píxel a píxel', () => {
  it('con ImageData: un solo putImageData y ningún fillRect', () => {
    const { world, p } = livingPlanet();
    world.year += 1e9;
    const scene = sceneOf(world, rules, p)!;
    let rects = 0;
    let puts = 0;
    let data: Uint8ClampedArray | null = null;
    const ctx = {
      createImageData: (w: number, h: number) => ({
        width: w,
        height: h,
        data: (data = new Uint8ClampedArray(w * h * 4)),
      }),
      putImageData: () => puts++,
      fillRect: () => rects++,
      fillStyle: '',
    } as unknown as CanvasRenderingContext2D;
    paintScene(ctx, scene, 4);
    expect(puts).toBe(1);
    expect(rects).toBe(0);
    // La primera casilla lleva su color.
    const rgb = rgbOf(scene.colors[0]!);
    expect([data![0], data![1], data![2], data![3]]).toEqual([
      (rgb >> 16) & 255,
      (rgb >> 8) & 255,
      rgb & 255,
      255,
    ]);
  });

  it('rgbOf lee colores de 6 y de 3 cifras', () => {
    expect(rgbOf('#ff8000')).toBe(0xff8000);
    expect(rgbOf('#f80')).toBe(0xff8800);
  });
});
