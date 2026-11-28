// Choque de estrellas visible (fase 9, pedido del diseñador del 28 nov): cada tipo de `merge` tiene
// su efecto, el efecto termina en su tiempo (segundos reales) y el radio final es el de la estrella
// nueva. Y el aviso cuando cambia el destino, y la onda de Pixi.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { Effects } from '../src/render/fx/Effects';
import {
  MERGE_KINDS,
  mergeFrame,
  mergePop,
  mergeSeconds,
  mergeSpecOf,
  type MergeSpec,
} from '../src/render/fx/starMerge';
import type { EffectHost } from '../src/render/fx/types';
import { shaderFxOf } from '../src/render/pixi/region/shaderFx';
import { mergeNotice } from '../src/render/ui/mergeText';
import { createStar, currentRadius, type Body, type StarSpec } from '../src/sim/bodies';
import { resolveCollision } from '../src/sim/collisions';
import type { SimEvent } from '../src/sim/events';

const FX = rules.collisions.mergeFx;
let nextId = 1;
const make = (spec: StarSpec): Body => createStar(nextId++, spec, rules);

/** El evento `merge` y el superviviente de un choque, con año como los del diario. */
function collide(a: Body, b: Body): { e: SimEvent; survivor: Body } {
  const r = resolveCollision(a, b, rules);
  return { e: { year: 0, ...r.events[0]! } as SimEvent, survivor: r.survivors[0]! };
}

const stars = () => collide(make({ mass: 5, x: 10, y: 10 }), make({ mass: 4, x: 10.6, y: 10.2 }));

/** Lo que pide un efecto, apuntado (sin dibujar nada). */
function recorder(): EffectHost & { calls: string[] } {
  const calls: string[] = [];
  const note = (name: string) => () => void calls.push(name);
  return {
    calls,
    ring: note('ring'),
    burst: note('burst'),
    explosion: note('explosion'),
    flash: note('flash'),
    shake: note('shake'),
    disk: note('disk'),
    beam: note('beam'),
    stream: note('stream'),
    merge: note('merge'),
  };
}

function specOf(e: SimEvent): MergeSpec {
  return mergeSpecOf({ x: Number(e.x), y: Number(e.y), mass: Number(e.mass) }, e, rules);
}

describe('el evento lleva lo que hace falta para verlo', () => {
  it('dos estrellas: dónde estaban las dos y cómo acabará la nueva', () => {
    const { e } = stars();
    expect(e).toMatchObject({ kind: 'stars', fateChanged: true, remnant: 'neutron_star' });
    expect(e.parts).toEqual([
      expect.objectContaining({ x: 10, y: 10, mass: 5 }),
      expect.objectContaining({ x: 10.6, y: 10.2, mass: 4 }),
    ]);
  });

  it('acreción y tragarse: de dónde sale lo que se come', () => {
    const acc = collide(
      make({ mass: 1, x: 5, y: 5, phase: 'white_dwarf' }),
      make({ mass: 0.5, x: 6, y: 5 }),
    );
    expect(acc.e).toMatchObject({ kind: 'accretion', fromX: 6, fromY: 5, eatenMass: 0.5 });
    const sw = collide(
      make({ mass: 1.4, x: 5, y: 5, phase: 'neutron_star' }),
      make({ mass: 0.8, x: 5, y: 6, phase: 'white_dwarf' }),
    );
    expect(sw.e).toMatchObject({ kind: 'swallow', fromX: 5, fromY: 6, eatenPhase: 'white_dwarf' });
  });
});

describe('cada tipo de choque tiene su efecto', () => {
  it('los tres tipos de `merge` de collisions.ts están en MERGE_KINDS, y nada más', () => {
    const kinds = [
      stars().e,
      collide(make({ mass: 1, x: 5, y: 5, phase: 'white_dwarf' }), make({ mass: 0.5, x: 6, y: 5 }))
        .e,
      collide(
        make({ mass: 1.4, x: 5, y: 5, phase: 'neutron_star' }),
        make({ mass: 0.8, x: 5, y: 6, phase: 'white_dwarf' }),
      ).e,
    ].map((e) => String(e.kind));
    expect(kinds.sort()).toEqual(Object.keys(MERGE_KINDS).sort());
  });

  it('dos estrellas: el choque entero; acreción y tragarse: un chorro', () => {
    for (const [kind, want] of [
      ['stars', 'merge'],
      ['accretion', 'stream'],
      ['swallow', 'stream'],
    ] as const) {
      const fx = recorder();
      const e = { type: 'merge', kind, year: 0, id: 1, mass: 2, x: 0, y: 0, fromX: 3, fromY: 0 };
      MERGE_KINDS[kind]!(fx, { x: 0, y: 0, mass: 2 }, e, rules);
      expect(fx.calls, kind).toEqual([want]);
    }
  });

  it('en el mapa: la estrella nueva se oculta mientras su efecto la dibuja', () => {
    const fx = new Effects(rules);
    const { e, survivor } = stars();
    fx.onEvent(e);
    expect(fx.hidden.has(survivor.id)).toBe(true);
    expect(fx.active).toBeGreaterThan(0);
  });
});

describe('el choque de dos estrellas', () => {
  it('las dos empiezan separadas y se juntan en espiral en spiralSeconds', () => {
    const m = specOf(stars().e);
    const at = (t: number) => mergeFrame(m, t).stars.map((s) => Math.hypot(s.x - m.x, s.y - m.y));
    const start = at(0);
    expect(start).toHaveLength(2);
    expect(Math.min(...start)).toBeGreaterThanOrEqual(FX.startCells / 2 - 1e-9);
    const late = at(FX.spiralSeconds * 0.9);
    expect(Math.max(...late)).toBeLessThan(Math.min(...start) * 0.2);
    expect(mergeFrame(m, FX.spiralSeconds).stars).toEqual([]);
  });

  it('la nueva sale hinchada y más brillante y se encoge hasta su radio de verdad', () => {
    const { e, survivor } = stars();
    const m = specOf(e);
    const first = mergeFrame(m, FX.spiralSeconds).merged!;
    expect(first.radius).toBeCloseTo(m.radius * FX.swell, 9);
    expect(first.light).toBeCloseTo(FX.brightness, 9);
    const mid = mergeFrame(m, FX.spiralSeconds + FX.swellSeconds / 2).merged!;
    expect(mid.radius).toBeLessThan(first.radius);
    expect(mid.radius).toBeGreaterThan(m.radius);
    const end = mergeFrame(m, mergeSeconds(m)).merged!;
    expect(end.radius).toBeCloseTo(currentRadius(survivor, rules), 9);
    expect(end.light).toBeCloseTo(1, 9);
  });

  it('el fogonazo: cáscara en anillo; si cambia el destino, un destello aparte', () => {
    const changed = recorder();
    mergePop(changed, specOf(stars().e));
    expect(changed.calls.filter((c) => c === 'ring')).toHaveLength(2);
    expect(changed.calls).toContain('flash');
    const same = recorder();
    const { e } = collide(make({ mass: 1, x: 0, y: 0 }), make({ mass: 0.5, x: 1, y: 0 }));
    expect(e.fateChanged).toBe(false);
    mergePop(same, specOf(e));
    expect(same.calls.filter((c) => c === 'ring')).toHaveLength(1);
  });

  it('termina en su tiempo, en segundos reales: el fogonazo una vez y la estrella vuelve al mapa', () => {
    const fx = new Effects(rules);
    const { e, survivor } = stars();
    fx.onEvent(e);
    const total = mergeSeconds({ fx: FX });
    const dt = 1 / 60;
    let t = 0;
    for (; t + dt < total - 1e-6; t += dt) fx.update(dt);
    expect(fx.hidden.has(survivor.id)).toBe(true);
    fx.update(dt * 2);
    expect(fx.hidden.size).toBe(0);
  });
});

describe('aviso y onda', () => {
  it('aviso solo si cambia el destino: «Ahora acabará como …»', () => {
    expect(mergeNotice(stars().e)).toBe(
      '¡Choque de estrellas! Ahora acabará como estrella de neutrones',
    );
    const big = collide(make({ mass: 15, x: 0, y: 0 }), make({ mass: 12, x: 1, y: 0 })).e;
    expect(mergeNotice(big)).toBe('¡Choque de estrellas! Ahora acabará como agujero negro');
    const small = collide(make({ mass: 1, x: 0, y: 0 }), make({ mass: 0.5, x: 1, y: 0 })).e;
    expect(mergeNotice(small)).toBeNull();
    expect(mergeNotice({ type: 'merge', kind: 'swallow', year: 0, fateChanged: true })).toBeNull();
  });

  it('en Pixi, una onda al juntarse las dos; acreción y tragarse sin onda', () => {
    const fx = shaderFxOf(stars().e)!;
    expect(fx.waves).toHaveLength(1);
    expect(fx.waves[0]!.delay).toBe(FX.spiralSeconds);
    expect(shaderFxOf({ type: 'merge', kind: 'accretion', year: 0 })).toBeUndefined();
    expect(shaderFxOf({ type: 'supernova', year: 0 })).toBeDefined();
  });
});
