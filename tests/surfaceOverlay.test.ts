// Lo de encima del suelo de la superficie (surfaceOverlay.ts), igual para los dos renders: la noche
// en su capa de sombra, las luces en la de luz, la ciudad que no se repite si el suelo ya lleva su
// tile, barco y humo con tiles cuando los hay, y el brillo de los cráteres con radiación.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { SURFACE, type SurfaceMap } from '../src/rules/surface';
import { surfaceDecor } from '../src/rules/surfaceDecor';
import { LIFE_LOOK, STAGE_LOOKS, type LifeLayer } from '../src/rules/surfaceLife';
import { SurfaceFx } from '../src/render/surfaceFx';
import {
  NIGHT_DARK,
  NIGHT_DUSK,
  paintSurfaceOverlay,
  type OverlayDraw,
} from '../src/render/surfaceOverlay';
import { sceneColors, type SceneCiv, type SurfaceScene } from '../src/render/surfaceScene';
import { multiplyAlpha } from '../src/render/pixi/surface/Shading';
import { RecordingPainter } from './helpers/recordingPainter';

const B = (id: string) => SURFACE.biomes.findIndex((b) => b.id === id);
const COLS = 40;
const ROWS = 20;
const CELL = 8;
const at = (i: number, j: number) => j * COLS + i;

/** Mar en las columnas < 10, pasto el resto; dos ciudades, la capital en la costa. */
function scene(stageId: string, opts: { fallout?: boolean } = {}): SurfaceScene {
  const n = COLS * ROWS;
  const rel = new Float32Array(n);
  const biome = new Uint8Array(n);
  let seaCount = 0;
  for (let k = 0; k < n; k++) {
    const sea = k % COLS < 10;
    rel[k] = sea ? -0.1 : 0.1;
    biome[k] = sea ? B('sea') : B('grass');
    if (sea) seaCount++;
  }
  if (opts.fallout) biome[at(25, 5)] = B('crater');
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
    growth: new Int16Array(n).fill(-1),
    cities: [
      { tile: at(10, 10), civId: 1, capital: true },
      { tile: at(30, 15), civId: 1, capital: false },
    ],
    owner: new Int32Array(n),
  };
  const civ: SceneCiv = { color: '#ff0000', look: STAGE_LOOKS[stageId] ?? null, rel: 2 };
  const civs = new Map([[1, civ]]);
  const decor = surfaceDecor(map, layer, () => civ, 1, 1, rules.surface.life, true);
  const colors = sceneColors(map, layer, civs, false, decor);
  return {
    key: 'k',
    map,
    layer,
    colors,
    civs,
    fallout: opts.fallout === true,
    decor,
    microbeTiles: [],
  };
}

function draw(s: SurfaceScene, more: Partial<OverlayDraw> = {}): OverlayDraw {
  return {
    scene: s,
    rules,
    top: 0,
    cell: CELL,
    scroll: 0,
    viewW: COLS * CELL,
    dayClock: 0,
    clock: 0,
    seed: 1,
    planetId: 1,
    painting: false,
    tiled: false,
    fx: new SurfaceFx(),
    ...more,
  };
}

describe('la noche y las luces', () => {
  it('la noche va en la capa de sombra: medio mapa oscuro y una franja de penumbra a cada lado', () => {
    const p = new RecordingPainter();
    paintSurfaceOverlay(p, draw(scene('industrial')));
    const shade = p.layers.indexOf('shade');
    expect(shade).toBeGreaterThanOrEqual(0);
    expect(p.layers[shade + 1]).toBe('base');
    const night = p.rects.filter((r) => r.color === '#000010');
    const dark = night.filter((r) => r.alpha === NIGHT_DARK);
    const dusk = night.filter((r) => r.alpha === NIGHT_DUSK);
    // Lo que cae dentro de la pantalla (las copias se repiten a lo ancho).
    const visible = (r: { x: number; w: number }) =>
      Math.max(0, Math.min(COLS * CELL, r.x + r.w) - Math.max(0, r.x));
    expect(dark.reduce((sum, r) => sum + visible(r), 0)).toBe((COLS / 2) * CELL);
    expect(dusk.length).toBeGreaterThanOrEqual(2);
    expect(night.every((r) => r.h === ROWS * CELL)).toBe(true);
  });

  it('las ventanas y farolas van en la capa de luz (en Pixi se suman)', () => {
    const p = new RecordingPainter();
    paintSurfaceOverlay(p, draw(scene('electronic')));
    expect(p.layers).toContain('light');
    // Cada vez que se abre la de luz se vuelve a la normal.
    p.layers.forEach((l, i) => {
      if (l === 'light') expect(p.layers[i + 1]).toBe('base');
    });
  });

  it('para oscurecer igual, la sombra que multiplica necesita más transparencia cuanto más claro su color', () => {
    expect(multiplyAlpha(0.62, 0x000000)).toBeCloseTo(0.62);
    expect(multiplyAlpha(0.62, 0xffffff)).toBe(0);
    const night = 0x262b44;
    const a = multiplyAlpha(0.62, night);
    expect(a).toBeGreaterThan(0.62);
    expect(a).toBeLessThanOrEqual(1);
    // Lo que queda de luz, de media, es lo mismo que con el negro del Canvas.
    const mean = (((night >> 16) & 255) + ((night >> 8) & 255) + (night & 255)) / (3 * 255);
    expect(1 - a * (1 - mean)).toBeCloseTo(1 - 0.62);
    expect(multiplyAlpha(5, night)).toBe(1);
  });
});

describe('con tiles en el suelo', () => {
  it('la ciudad no se dibuja encima otra vez: su tile ya está en el suelo', () => {
    const civRects = (tiled: boolean) => {
      const p = new RecordingPainter();
      paintSurfaceOverlay(p, draw(scene('metals'), { tiled }));
      return p.rects.filter((r) => r.color === '#ff0000').length;
    };
    expect(civRects(false)).toBeGreaterThan(0);
    expect(civRects(true)).toBe(0);
  });

  it('la capital sigue llevando su bandera', () => {
    const p = new RecordingPainter();
    paintSurfaceOverlay(p, draw(scene('metals'), { tiled: true }));
    expect(p.rects.some((r) => r.color === LIFE_LOOK.flag)).toBe(true);
  });

  it('barcos y humo con su tile si el render los tiene', () => {
    const p = new RecordingPainter();
    p.withTiles = true;
    paintSurfaceOverlay(p, draw(scene('industrial'), { tiled: true }));
    const names = p.tiles.map((t) => t.name);
    expect(names).toContain('boat');
    expect(names.some((n) => n.startsWith('smoke_'))).toBe(true);
    expect(p.tiles.every((t) => t.size === CELL)).toBe(true);
    // El barco no sale además como puntito.
    expect(p.rects.some((r) => r.color === LIFE_LOOK.boat)).toBe(false);
  });

  it('sin tiles en el render (o sin tiles en el suelo), los puntitos de siempre', () => {
    for (const tiled of [true, false]) {
      const p = new RecordingPainter();
      paintSurfaceOverlay(p, draw(scene('industrial'), { tiled }));
      expect(p.tiles).toEqual([]);
      expect(p.rects.some((r) => r.color === LIFE_LOOK.boat)).toBe(true);
      expect(p.rects.some((r) => r.color === LIFE_LOOK.smoke)).toBe(true);
    }
  });
});

describe('nubes y radiación', () => {
  it('las nubes se piden como imagen de una tinta, tenues con un pincel en la mano', () => {
    const p = new RecordingPainter();
    paintSurfaceOverlay(p, draw(scene('metals'), { painting: true }));
    expect(p.masks.length).toBeGreaterThan(0);
    expect(p.masks[0]!.alpha).toBe(rules.surface.weather.cloudToolAlpha);
  });

  it('con radiación, los cráteres brillan; sin ella, no', () => {
    const glow = (fallout: boolean) => {
      const p = new RecordingPainter();
      paintSurfaceOverlay(p, draw(scene('metals', { fallout }), { clock: 1 }));
      return p.rects.filter((r) => r.color === LIFE_LOOK.craterGlow);
    };
    expect(glow(true).length).toBeGreaterThan(0);
    expect(glow(false)).toEqual([]);
    const r = glow(true)[0]!;
    expect(r.x).toBe(25 * CELL + CELL / 4);
    expect(r.y).toBe(5 * CELL + CELL / 4);
  });
});
