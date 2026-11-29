// Planetas de cerca en la vista de sistema (render/planetGlobe.ts y los anillos en bandas de
// impactLayer.ts): desde GLOBE_FROM_R se ve su superficie de verdad como globo que gira, en
// pocos rectángulos, sin salirse del disco, y los anillos son bandas con la mitad de atrás tapada.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { CARBON, COMPOSITION_LENGTH, IRON } from '../src/rules/groups';
import { RING_BANDS, drawRings } from '../src/render/impactLayer';
import {
  GLOBE_FROM_R,
  discHalfWidth,
  drawGlobeDisc,
  globeCenter,
  globeTable,
} from '../src/render/planetGlobe';
import { drawPlanet, planetLook } from '../src/render/planetLook';
import { SystemView } from '../src/render/screens/systemView';
import { planetPosition, planetPx } from '../src/render/systemGeometry';
import { SYSTEM_MAX_ZOOM } from '../src/render/systemZoom';
import { sceneOf } from '../src/render/surfaceScene';
import type { PixelCtx } from '../src/render/painter';
import { formPlanets, reclassify, type Planet } from '../src/sim/planets';
import { addStar, createWorld } from '../src/sim/world';
import { RecordingPainter } from './helpers/recordingPainter';

function recorder(): {
  ctx: PixelCtx;
  rects: Array<{ x: number; y: number; w: number; h: number; color: string }>;
} {
  const rects: Array<{ x: number; y: number; w: number; h: number; color: string }> = [];
  const ctx: PixelCtx = {
    fillStyle: '',
    globalAlpha: 1,
    fillRect(x, y, w, h) {
      rects.push({ x, y, w, h, color: String(this.fillStyle) });
    },
  };
  return { ctx, rects };
}

function enriched(): number[] {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70.5;
  c[1] = 23.5;
  c[3] = 1.5;
  c[CARBON] = 0.3;
  c[4] = 4.2;
  c[IRON] = 1.2;
  c[5] = 0.3;
  return c;
}

/** Un mapa de prueba: mitad izquierda roja, mitad derecha azul, fila de arriba blanca. */
const STRIPES = (() => {
  const cols = 8;
  const rows = 4;
  const colors: string[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++)
      colors.push(j === 0 ? '#ffffff' : i < cols / 2 ? '#ff0000' : '#0000ff');
  }
  return { colors, cols, rows };
})();

describe('globe', () => {
  it('nada se sale del disco (el mismo que sombrea shadePlanet)', () => {
    for (const r of [GLOBE_FROM_R, 20, 37, 50]) {
      const { ctx, rects } = recorder();
      drawGlobeDisc(ctx, STRIPES, 0, 0, r, 0);
      for (const q of rects) {
        for (let y = q.y; y < q.y + q.h; y++) {
          const w = discHalfWidth(r, y);
          expect(q.x).toBeGreaterThanOrEqual(-w);
          expect(q.x + q.w - 1).toBeLessThanOrEqual(w);
        }
      }
    }
  });

  it('tapa el disco entero, sin huecos', () => {
    const r = 20;
    const { ctx, rects } = recorder();
    drawGlobeDisc(ctx, STRIPES, 0, 0, r, 0);
    const covered = new Set<string>();
    for (const q of rects)
      for (let y = q.y; y < q.y + q.h; y++)
        for (let x = q.x; x < q.x + q.w; x++) covered.add(`${x},${y}`);
    for (let y = -r; y <= r; y++) {
      const w = discHalfWidth(r, y);
      for (let x = -w; x <= w; x++) expect(covered.has(`${x},${y}`), `${x},${y}`).toBe(true);
    }
  });

  it('enseña la superficie: el norte arriba y lo que mira de frente en el centro', () => {
    const r = 20;
    const { ctx, rects } = recorder();
    // La columna 2 (roja) de frente: el centro es rojo y lo de arriba, blanco.
    drawGlobeDisc(ctx, STRIPES, 0, 0, r, 2.5);
    const at = (x: number, y: number) =>
      rects.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h)?.color;
    expect(at(0, 5)).toBe('#ff0000');
    expect(at(0, -r)).toBe('#ffffff');
    // Al girar media vuelta, de frente queda la mitad azul.
    const other = recorder();
    drawGlobeDisc(other.ctx, STRIPES, 0, 0, r, 6.5);
    expect(
      other.rects.find((q) => 0 >= q.x && 0 < q.x + q.w && 5 >= q.y && 5 < q.y + q.h)?.color,
    ).toBe('#0000ff');
  });

  it('gira con el reloj', () => {
    expect(globeCenter(0, 10, 192)).toBeGreaterThan(globeCenter(0, 0, 192));
  });

  it('pocos rectángulos aun en un gigante enorme (×10)', () => {
    const { ctx, rects } = recorder();
    drawGlobeDisc(ctx, STRIPES, 0, 0, 50, 0);
    expect(rects.length).toBeLessThan(600);
    expect(globeTable(50).length).toBeLessThan(60);
  });
});

describe('de cerca, cada tipo enseña su superficie', () => {
  it('rocosos, océanos, lava, hielo, hierro, carbono y los dos gigantes: más de dos colores', () => {
    const world = createWorld(rules, 3);
    const star = addStar(world, { mass: 1, x: 40, y: 30, composition: enriched() }, rules);
    const base = formPlanets(world, rules, star, 1)[0]!;
    const cases: Array<[string, 'rocky' | 'giant']> = [
      ['rocky', 'rocky'],
      ['ocean', 'rocky'],
      ['lava', 'rocky'],
      ['snowball', 'rocky'],
      ['iron', 'rocky'],
      ['carbon', 'rocky'],
      ['gas_giant', 'giant'],
      ['ice_giant', 'giant'],
    ];
    for (const [type, cls] of cases) {
      const p: Planet = { ...base, id: 900 + cases.findIndex((c) => c[0] === type), type, cls };
      const scene = sceneOf(world, rules, p)!;
      const { ctx, rects } = recorder();
      drawPlanet(ctx, p, 50, 50, 30, 0, undefined, {
        colors: scene.colors,
        cols: scene.map.cols,
        rows: scene.map.rows,
      });
      const colors = new Set(rects.map((q) => q.color));
      expect(colors.size, type).toBeGreaterThan(2);
      // Ya no es el disco liso de su color.
      expect([...colors]).not.toEqual([planetLook(type).color]);
    }
  });

  it('en la vista de sistema a ×10, el gigante se pinta con los colores de su superficie', () => {
    let found = false;
    for (let seed = 1; seed < 60 && !found; seed++) {
      const world = createWorld(rules, seed);
      const star = addStar(world, { mass: 1, x: 40, y: 30, composition: enriched() }, rules);
      const giant = formPlanets(world, rules, star, 8).find((p) => p.cls === 'giant');
      if (!giant) continue;
      reclassify(world, rules, giant, star);
      found = true;
      const view = new SystemView();
      view.enter(star);
      view.prepare(world, rules, false, 0, 0);
      view.zoom.focus(giant.id, SYSTEM_MAX_ZOOM);
      const scene = view.prepare(world, rules, false, 0, 0)!;
      const p = new RecordingPainter();
      view.paint(p, scene, world, rules, 0, 0);
      const [sx, sy] = planetPosition(giant, 0, scene.f, rules);
      const r = planetPx(giant, scene.f);
      expect(r).toBeGreaterThanOrEqual(GLOBE_FROM_R);
      const surface = new Set(sceneOf(world, rules, giant)!.colors);
      const inside = p.rects.filter(
        (q) => Math.abs(q.x - sx) <= r && Math.abs(q.y - sy) <= r && surface.has(q.color),
      );
      expect(new Set(inside.map((q) => q.color)).size).toBeGreaterThan(2);
    }
    expect(found).toBe(true);
  });
});

describe('anillos de cerca', () => {
  it('bandas continuas con su hueco y la mitad de atrás tapada por el planeta', () => {
    const r = 30;
    const { ctx, rects } = recorder();
    drawRings(ctx, 0, 0, r);
    const colors = new Set(rects.map((q) => q.color));
    for (const band of RING_BANDS) expect(colors).toContain(band.color);
    // Detrás (arriba), nada pasa por encima del disco del planeta.
    for (const q of rects) {
      if (q.y >= 0) continue;
      const w = Math.floor(Math.sqrt(r * r - q.y * q.y + r * 0.5));
      expect(q.x + q.w - 1 < -w || q.x > w).toBe(true);
    }
    // Delante (abajo), sí cruzan el planeta.
    expect(rects.some((q) => q.y > 0 && q.x < 0 && q.x + q.w > 0)).toBe(true);
    // El hueco entre la segunda y la tercera banda queda vacío en la fila del centro.
    const gapX = Math.round(((RING_BANDS[1]!.to + RING_BANDS[2]!.from) / 2) * r);
    expect(rects.some((q) => q.y === 0 && gapX >= q.x && gapX < q.x + q.w)).toBe(false);
  });
});
