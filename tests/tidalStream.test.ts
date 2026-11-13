// Estrella desgarrada por un agujero negro: se estira, cae en espiral y al final no queda nada.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { Effects } from '../src/render/fx/Effects';
import {
  STREAM_SECONDS,
  drawTidalStream,
  starLeft,
  streamPoints,
  type StreamSpec,
} from '../src/render/fx/tidalStream';
import { tidalDisruption } from '../src/sim/collisions';
import { createStar } from '../src/sim/bodies';
import { RecordingPainter } from './helpers/recordingPainter';

const spec: StreamSpec = {
  x: 50,
  y: 40,
  fromX: 54,
  fromY: 40,
  color: '#ff4a32',
  radius: 0.5,
  spin: 1,
  duration: STREAM_SECONDS,
};
const camera = {
  cellPx: 4,
  toScreen: (x: number, y: number) => [x * 4, y * 4] as [number, number],
};

describe('chorro de la estrella desgarrada', () => {
  it('empieza entera, a media animación hay chorro y al final se la ha comido', () => {
    expect(streamPoints(spec, 0)).toHaveLength(0);
    expect(streamPoints(spec, 0.5).length).toBeGreaterThan(10);
    expect(streamPoints(spec, 1)).toHaveLength(0);
  });

  it('el chorro nunca se aleja más que la estrella y lo más caliente es lo más cercano', () => {
    const r0 = Math.hypot(spec.fromX - spec.x, spec.fromY - spec.y);
    const pts = streamPoints(spec, 0.5);
    const dist = (q: { x: number; y: number }) => Math.hypot(q.x - spec.x, q.y - spec.y);
    for (const q of pts) expect(dist(q)).toBeLessThanOrEqual(r0 + 1e-9);
    const sorted = [...pts].sort((a, b) => a.heat - b.heat);
    expect(dist(sorted.at(-1)!)).toBeLessThan(dist(sorted[0]!));
  });

  it('la estrella se encoge hasta desaparecer antes de que acabe', () => {
    expect(starLeft(0)).toBe(1);
    expect(starLeft(0.2)).toBeLessThan(1);
    expect(starLeft(0.2)).toBeGreaterThan(0);
    expect(starLeft(0.5)).toBe(0);
  });

  it('al empezar se ve la estrella estirada hacia el agujero; al final, nada', () => {
    const start = new RecordingPainter();
    drawTidalStream(start, camera, spec, 0.2);
    expect(start.stars.length).toBe(4);
    // Las copias de la lágrima van de la estrella hacia el agujero (a la izquierda).
    const xs = start.stars.map((s) => s.cx);
    expect(xs[3]!).toBeLessThan(xs[0]!);
    expect(start.stars[3]!.spec.radiusPx).toBeLessThan(start.stars[0]!.spec.radiusPx);
    const end = new RecordingPainter();
    drawTidalStream(end, camera, spec, STREAM_SECONDS);
    expect(end.stars).toHaveLength(0);
  });
});

describe('evento y efecto', () => {
  it('el evento dice de dónde venía la estrella y qué era', () => {
    const star = createStar(1, { mass: 0.3, x: 12, y: 7 }, rules);
    const bh = createStar(2, { mass: 10, x: 10, y: 7, phase: 'black_hole' }, rules);
    const e = tidalDisruption(star, bh).events.find((x) => x.type === 'tidal_disruption')!;
    expect(e).toMatchObject({ fromX: 12, fromY: 7, starType: 'red_dwarf', x: 10, y: 7 });
  });

  it('el efecto dura STREAM_SECONDS de verdad y luego se va', () => {
    const fx = new Effects(rules);
    fx.onEvent({ type: 'tidal_disruption', year: 0, x: 10, y: 7, fromX: 12, fromY: 7, mass: 1 });
    const busy = fx.active;
    expect(busy).toBeGreaterThan(0);
    fx.update(STREAM_SECONDS * 0.5);
    const p = new RecordingPainter();
    fx.draw(p, { ...camera, zoom: 1 });
    expect(p.rects.length).toBeGreaterThan(10);
    fx.update(STREAM_SECONDS);
    expect(fx.active).toBe(0);
  });
});
