// Nubes que se mueven y estaciones (opcional de la fase 5, rules/weather.ts): solo se ve. Las
// nubes cubren más cuanta más agua tiene el planeta y avanzan con el tiempo real; en invierno los
// casquetes de nieve y el mar helado crecen, en un hemisferio y luego en el otro.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { SURFACE } from '../src/rules/surface';
import {
  cloudCover,
  cloudMask,
  cloudMaskFine,
  cloudOffset,
  iceNow,
  seasonShiftK,
  seasonalIce,
} from '../src/rules/weather';
import { sceneOf } from '../src/render/surfaceScene';
import { cloudImage, drawClouds, drawSeasons } from '../src/render/surfaceWeather';
import { CanvasPainter } from '../src/render/canvas/CanvasPainter';
import { RecordingPainter } from './helpers/recordingPainter';
import { formPlanets } from '../src/sim/planets';
import { planetSurface } from '../src/sim/surface';
import { addStar, createWorld } from '../src/sim/world';

const s = rules.surface;
const w = s.weather;

/** Un planeta fresco (con casquetes y una línea de nieve que se mueve con las estaciones). */
function coldPlanet(distance = 1.25) {
  const world = createWorld(rules, 9);
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  const star = addStar(world, { mass: 1, x: 40, y: 30, composition: c }, rules);
  const p = formPlanets(world, rules, star, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'ocean';
  p.distance = distance;
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  return { world, star, p };
}

describe('nubes', () => {
  it('más agua, más nubes, hasta cloudMaxCover', () => {
    expect(cloudCover(0, s)).toBe(0);
    expect(cloudCover(0.1, s)).toBeCloseTo(0.1 * w.cloudPerWater);
    expect(cloudCover(0.9, s)).toBe(w.cloudMaxCover);
  });

  it('cubren la fracción pedida, siempre igual para el mismo planeta y distinta en otro', () => {
    const mask = cloudMask(3, 7, s, 0.3);
    const share = mask.filter((v) => v > 0).length / mask.length;
    expect(share).toBeGreaterThan(0.28);
    expect(share).toBeLessThan(0.32);
    expect(cloudMask(3, 7, s, 0.3)).toEqual(mask);
    expect(cloudMask(3, 8, s, 0.3)).not.toEqual(mask);
    expect(cloudMask(3, 7, s, 0).every((v) => v === 0)).toBe(true);
  });

  it('coreShare de las nubes es núcleo espeso (2) y el resto, borde fino (1)', () => {
    const mask = cloudMask(3, 7, s, 0.3);
    const clouds = mask.filter((v) => v > 0).length;
    const core = mask.filter((v) => v === 2).length / clouds;
    expect(core).toBeGreaterThan(w.cloudShape.coreShare - 0.03);
    expect(core).toBeLessThan(w.cloudShape.coreShare + 0.03);
  });

  /** Fracción de vecinas (este u oeste / norte o sur) con el mismo valor en la máscara. */
  function sameAs(mask: Uint8Array, di: number, dj: number): number {
    let same = 0;
    let total = 0;
    for (let j = 0; j + dj < s.rows; j++) {
      for (let i = 0; i < s.cols; i++) {
        const a = mask[j * s.cols + i]! > 0;
        const b = mask[(j + dj) * s.cols + ((i + di) % s.cols)]! > 0;
        if (a || b) {
          total++;
          if (a === b) same++;
        }
      }
    }
    return same / total;
  }

  it('no se parecen a los continentes: salen estiradas de este a oeste', () => {
    for (const planet of [1, 2, 3, 4]) {
      const mask = cloudMask(5, planet, s, 0.35);
      // A 4 casillas de distancia, hacia el este siguen siendo nube más a menudo que hacia el sur.
      expect(sameAs(mask, 4, 0)).toBeGreaterThan(sameAs(mask, 0, 4));
    }
  });

  it('hay más nubes en el ecuador y a 60° que a 30° (franjas por latitud)', () => {
    const rowShare = (lat: number) => {
      let clouds = 0;
      let total = 0;
      for (let planet = 1; planet <= 12; planet++) {
        const mask = cloudMask(9, planet, s, 0.35);
        const j = Math.round(((1 - lat) / 2) * s.rows);
        for (let i = 0; i < s.cols; i++) if (mask[j * s.cols + i]! > 0) clouds++;
        total += s.cols;
      }
      return clouds / total;
    };
    expect(rowShare(0)).toBeGreaterThan(rowShare(1 / 3));
    expect(rowShare(2 / 3)).toBeGreaterThan(rowShare(1 / 3));
  });

  it('avanzan con el tiempo; en Node (sin lienzo) no se dibujan', () => {
    expect(cloudOffset(10, s)).toBeCloseTo(10 * w.cloudSpeed);
    const frame = { x: 0, y: 0, cw: 2, ch: 2, scroll: 0, width: 384 };
    const canvas = new CanvasPainter({} as CanvasRenderingContext2D);
    expect(drawClouds(canvas, frame, 1, 1, 0.3, 0, rules)).toBe(false);
  });

  it('con un render que sabe, se copian a lo ancho con la transparencia de la regla', () => {
    const frame = { x: 0, y: 0, cw: 2, ch: 2, scroll: 0, width: 384 };
    const p = new RecordingPainter();
    expect(drawClouds(p, frame, 1, 1, 0.3, 0, rules)).toBe(true);
    // El mapa mide 192 × 2 = 384: con el desplazamiento caen dos copias.
    expect(p.masks.length).toBeGreaterThanOrEqual(1);
    expect(p.masks.every((m) => m.w === s.cols * 2 && m.alpha === w.cloudAlpha)).toBe(true);
    const image = cloudImage(1, 1, 0.3, rules);
    expect(image.alpha.length).toBe(s.cols * s.rows);
    expect(new Set(image.alpha)).toEqual(new Set([0, 128, 255]));
    // Con un pincel en la mano, tenues.
    const tool = new RecordingPainter();
    drawClouds(tool, frame, 1, 1, 0.3, 0, rules, true);
    expect(tool.masks[0]!.alpha).toBe(w.cloudToolAlpha);
  });
});

describe('nubes de cerca', () => {
  const s = rules.surface;
  const fine = s.weather.cloudFine;
  const sub = fine.sub;

  it('a un texel por casilla son las mismas que cloudMask', () => {
    expect(cloudMaskFine(5, 3, s, 0.3, 1)).toEqual(cloudMask(5, 3, s, 0.3));
  });

  it('a sub texeles por casilla cubren lo mismo (±3 %) y con los mismos tonos', () => {
    const coarse = cloudMask(5, 3, s, 0.3);
    const m = cloudMaskFine(5, 3, s, 0.3, sub);
    expect(m.length).toBe(s.cols * sub * s.rows * sub);
    const share = (a: Uint8Array, v: number) => a.filter((x) => x >= v).length / a.length;
    expect(Math.abs(share(m, 1) - share(coarse, 1))).toBeLessThan(0.03);
    expect(Math.abs(share(m, 2) - share(coarse, 2))).toBeLessThan(0.03);
    expect(new Set(m)).toEqual(new Set([0, 1, 2]));
  });

  it('el borde es redondeado: no hay escalones de casilla entera ni texeles sueltos', () => {
    const m = cloudMaskFine(5, 3, s, 0.3, sub);
    const W = s.cols * sub;
    const H = s.rows * sub;
    // Los cambios de tono no caen solo en las líneas entre casillas (eso sería el dibujo cuadrado).
    let onGrid = 0;
    let changes = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 1; x < W; x++) {
        if (m[y * W + x] === m[y * W + x - 1]) continue;
        changes++;
        if (x % sub === 0) onGrid++;
      }
    }
    expect(onGrid / changes).toBeLessThan(0.4);
    // Sin texeles sueltos: todo texel de nube tiene al menos un vecino de lado igual.
    let lone = 0;
    let on = 0;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 0; x < W; x++) {
        const v = m[y * W + x]!;
        if (!v) continue;
        on++;
        const l = m[y * W + ((x + W - 1) % W)];
        const r = m[y * W + ((x + 1) % W)];
        if (l !== v && r !== v && m[(y - 1) * W + x] !== v && m[(y + 1) * W + x] !== v) lone++;
      }
    }
    expect(lone / on).toBeLessThan(0.002);
  });

  it('dan la vuelta: la última columna empalma con la primera', () => {
    const m = cloudMaskFine(5, 3, s, 0.3, sub);
    const W = s.cols * sub;
    let same = 0;
    for (let y = 0; y < s.rows * sub; y++) if (m[y * W] === m[y * W + W - 1]) same++;
    expect(same / (s.rows * sub)).toBeGreaterThan(0.9);
  });

  it('desde fromCell se dibuja la imagen fina, por debajo la de siempre', () => {
    const near = new RecordingPainter();
    drawClouds(near, { x: 0, y: 0, cw: fine.fromCell, ch: fine.fromCell, scroll: 0, width: 384 }, 1, 1, 0.3, 0, rules);
    expect(near.masks[0]!.image.w).toBe(s.cols * sub);
    const far = new RecordingPainter();
    const c = fine.fromCell - 1;
    drawClouds(far, { x: 0, y: 0, cw: c, ch: c, scroll: 0, width: 384 }, 1, 1, 0.3, 0, rules);
    expect(far.masks[0]!.image.w).toBe(s.cols);
  });
});

describe('estaciones', () => {
  it('cuando en el norte es invierno, en el sur es verano', () => {
    const quarter = w.seasonSeconds / 4;
    expect(seasonShiftK(quarter, true, s)).toBeCloseTo(-w.seasonK);
    expect(seasonShiftK(quarter, false, s)).toBeCloseTo(w.seasonK);
    expect(seasonShiftK(3 * quarter, true, s)).toBeCloseTo(w.seasonK);
    expect(seasonShiftK(0, true, s)).toBeCloseTo(0);
  });

  it('en invierno crece el casquete de su hemisferio, y medio año después el del otro', () => {
    const { world, star, p } = coldPlanet();
    const map = planetSurface(world, rules, p, star);
    const list = seasonalIce(map, s);
    expect(list.length).toBeGreaterThan(20);
    for (const t of list) {
      expect(t.needK).toBeGreaterThanOrEqual(0);
      expect(t.needK).toBeLessThan(w.seasonK);
    }
    const quarter = w.seasonSeconds / 4;
    const northWinter = iceNow(list, quarter, s);
    const southWinter = iceNow(list, 3 * quarter, s);
    expect(northWinter.length).toBeGreaterThan(0);
    expect(northWinter.every((t) => t.north)).toBe(true);
    expect(southWinter.length).toBeGreaterThan(0);
    expect(southWinter.every((t) => !t.north)).toBe(true);
    // En el equinoccio no hay hielo de más.
    expect(iceNow(list, 0, s)).toEqual([]);
  });

  it('el hielo de más se dibuja con el color de la nieve o del mar helado', () => {
    const { world, p } = coldPlanet();
    const scene = sceneOf(world, rules, p)!;
    const fills: string[] = [];
    const ctx = {
      fillStyle: '',
      fillRect(this: { fillStyle: string }) {
        fills.push(String(this.fillStyle));
      },
    } as unknown as CanvasRenderingContext2D;
    const frame = { x: 0, y: 0, cw: 2, ch: 2, scroll: 0, width: s.cols * 2 };
    const drawn = drawSeasons(ctx, scene, frame, w.seasonSeconds / 4, rules);
    expect(drawn).toBeGreaterThan(0);
    const colors = new Set(
      SURFACE.biomes.filter((b) => b.id === 'snow' || b.id === 'sea_ice').map((b) => b.color),
    );
    expect(fills.length).toBeGreaterThan(0);
    expect(fills.every((c) => colors.has(c))).toBe(true);
  });

  it('un mundo de lava no tiene estaciones de hielo', () => {
    const { world, star, p } = coldPlanet(0.2);
    p.type = 'lava';
    expect(seasonalIce(planetSurface(world, rules, p, star), s)).toEqual([]);
  });
});
