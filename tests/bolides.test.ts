// Cometas y asteroides lanzados a un planeta: viajan unos segundos, su efecto llega al chocar y
// se ven distintos (el cometa con sus colas; el asteroide del color de su elemento).
import { describe, expect, it } from 'vitest';
import familiesJson from '../data/families.json';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { elementByZ } from '../src/rules/elements';
import { POWERS } from '../src/input/powers/registry';
import {
  BOLIDE_LOOKS,
  bolideColor,
  bolidePoint,
  bolideStart,
  drawBolides,
} from '../src/render/bolideLayer';
import { deserialize, serialize } from '../src/save/serialize';
import { advanceBolides, bolideProgress, launchBolide } from '../src/sim/bolides';
import { destroyPlanet, formPlanets, type Planet } from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';
import type { Body } from '../src/sim/bodies';

const B = rules.planets.bolides;
const FORGED = { year: 0, factory: 'supernova', names: [] };
const tracker = { unlocked: [], seen: [], years: {} };

function withPlanet(): { world: World; s: Body; p: Planet } {
  const world = createWorld(rules, 7);
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 10;
  composition[4] = 10;
  const s = addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
  const p = formPlanets(world, rules, s, 1)[0]!;
  p.cls = 'rocky';
  p.type = 'desert';
  p.bars = { iron: 0.2, rock: 0.6, water: 0.0, gases: 0.1, carbon: 0.1 };
  drainEvents(world);
  return { world, s, p };
}

/** Un contexto falso que apunta los colores con que se pinta. */
function fakeCtx(): { ctx: CanvasRenderingContext2D; fills: string[] } {
  const fills: string[] = [];
  const state: Record<string | symbol, unknown> = { fillStyle: '', globalAlpha: 1 };
  const ctx = new Proxy(state, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'fillRect') return () => fills.push(String(t.fillStyle));
      return () => undefined;
    },
    set: (t, k, v) => ((t[k] = v), true),
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, fills };
}

const frame = { cx: 192, cy: 128, rMin: 10, rMax: 100, scale: 1 };

describe('bólidos: simulación', () => {
  it('el cometa viaja y solo al chocar sube el agua', () => {
    const { world, p } = withPlanet();
    const water = p.bars.water;
    expect(launchBolide(world, p, 'comet')).not.toBeNull();
    advanceBolides(world, rules, B.travelSeconds * 0.5);
    expect(p.bars.water).toBe(water);
    expect(drainEvents(world).some((e) => e.type === 'comet_hit')).toBe(false);
    advanceBolides(world, rules, B.travelSeconds * 0.6);
    expect(p.bars.water).toBeGreaterThan(water);
    expect(drainEvents(world).some((e) => e.type === 'comet_hit')).toBe(true);
    expect(p.history.some((h) => h.kind === 'comet')).toBe(true);
    // Se sigue viendo el golpe y luego desaparece, sin volver a hacer efecto.
    expect(world.bolides).toHaveLength(1);
    const after = p.bars.water;
    advanceBolides(world, rules, B.aftermathSeconds);
    expect(world.bolides).toHaveLength(0);
    expect(p.bars.water).toBe(after);
  });

  it('el asteroide trae su elemento al chocar, y solo si ya está forjado', () => {
    const { world, p } = withPlanet();
    delete world.discovered[92];
    expect(launchBolide(world, p, 'asteroid', 92)).toBeNull();
    expect(launchBolide(world, p, 'asteroid', null)).toBeNull();
    world.discovered[92] = FORGED;
    expect(launchBolide(world, p, 'asteroid', 92)).not.toBeNull();
    expect(p.elements).not.toContain(92);
    advanceBolides(world, rules, B.travelSeconds);
    expect(p.elements).toContain(92);
    expect(drainEvents(world).find((e) => e.type === 'asteroid_gift')).toMatchObject({ z: 92 });
  });

  it('varios a la vez llegan cada uno con su efecto', () => {
    const { world, p } = withPlanet();
    launchBolide(world, p, 'comet');
    launchBolide(world, p, 'comet');
    advanceBolides(world, rules, B.travelSeconds);
    expect(drainEvents(world).filter((e) => e.type === 'comet_hit')).toHaveLength(2);
  });

  it('si el planeta desaparece por el camino, el bólido se pierde sin hacer nada', () => {
    const { world, p } = withPlanet();
    launchBolide(world, p, 'comet');
    advanceBolides(world, rules, B.travelSeconds * 0.3);
    destroyPlanet(world, p, 'erased');
    drainEvents(world);
    advanceBolides(world, rules, B.travelSeconds);
    expect(world.bolides).toHaveLength(0);
    expect(drainEvents(world).some((e) => e.type === 'comet_hit')).toBe(false);
  });

  it('el progreso va de 0 a 1 en el viaje y luego en el golpe', () => {
    const { world, p } = withPlanet();
    const b = launchBolide(world, p, 'comet')!;
    expect(bolideProgress(b, rules)).toEqual({ travel: 0, aftermath: null });
    advanceBolides(world, rules, B.travelSeconds + B.aftermathSeconds / 2);
    const { travel, aftermath } = bolideProgress(b, rules);
    expect(travel).toBe(1);
    expect(aftermath).toBeCloseTo(0.5, 5);
  });

  it('los poderes Cometa y Asteroide lanzan un bólido en vez de actuar al instante', () => {
    const { world, p } = withPlanet();
    world.discovered[26] = FORGED;
    const notes: string[] = [];
    const env = {
      world,
      rules,
      notify: (t: string) => notes.push(t),
      seedZ: () => 26,
      openElementPicker: () => {},
    } as never;
    const water = p.bars.water;
    POWERS.find((x) => x.id === 'comet')!.tapPlanet!(env, p);
    POWERS.find((x) => x.id === 'asteroid')!.tapPlanet!(env, p);
    expect(world.bolides.map((b) => b.kind)).toEqual(['comet', 'asteroid']);
    expect(world.bolides[1]!.z).toBe(26);
    expect(p.bars.water).toBe(water);
    expect(notes.join(' ')).toMatch(/camino/);
  });

  it('los que van de camino se guardan; las partidas viejas no tienen ninguno', () => {
    const { world, p } = withPlanet();
    launchBolide(world, p, 'comet');
    advanceBolides(world, rules, 0.3);
    const loaded = deserialize(serialize(world, tracker, 0), rules)!;
    expect(loaded.world.bolides).toHaveLength(1);
    expect(loaded.world.bolides[0]!.seconds).toBeCloseTo(0.3, 5);
    expect(loaded.world.nextBolideId).toBe(world.nextBolideId);

    const raw = JSON.parse(serialize(world, tracker, 0)) as { world: Record<string, unknown> };
    delete raw.world.bolides;
    delete raw.world.nextBolideId;
    const old = deserialize(JSON.stringify({ ...raw, version: 10 }), rules)!;
    expect(old.world.bolides).toEqual([]);
    expect(old.world.nextBolideId).toBe(1);
  });
});

describe('bólidos: cómo se ven', () => {
  it('salen de fuera del sistema y acaban justo en el planeta', () => {
    const start = bolideStart({ id: 3 }, frame);
    expect(Math.hypot(start[0] - frame.cx, start[1] - frame.cy)).toBeGreaterThan(frame.rMax);
    expect(bolidePoint(start, [200, 130], 0)).toEqual(start);
    const end = bolidePoint(start, [200, 130], 1);
    expect(end[0]).toBeCloseTo(200, 6);
    expect(end[1]).toBeCloseTo(130, 6);
    // Cada uno llega desde un lado distinto.
    expect(bolideStart({ id: 4 }, frame)).not.toEqual(start);
  });

  it('el asteroide es del color de la familia de su elemento', () => {
    const families = familiesJson as Record<string, { color: string }>;
    for (const z of [26, 92, 6]) {
      expect(bolideColor({ z })).toBe(families[elementByZ(z)!.family]!.color);
    }
    expect(bolideColor({ z: null })).toMatch(/^#/);
  });

  it('el cometa y el asteroide se dibujan con colores distintos; dos asteroides también', () => {
    const { world, p } = withPlanet();
    world.discovered[26] = FORGED;
    world.discovered[1] = FORGED;
    const paint = (kind: string, z: number | null) => {
      world.bolides = [];
      launchBolide(world, p, kind, z);
      advanceBolides(world, rules, B.travelSeconds * 0.8);
      const { ctx, fills } = fakeCtx();
      drawBolides(ctx, world, p.hostId, 0, 0, frame, rules);
      return new Set(fills);
    };
    const comet = paint('comet', null);
    const iron = paint('asteroid', 26);
    const hydrogen = paint('asteroid', 1);
    expect(comet.has('#7ab8ff')).toBe(true);
    expect(iron.has('#7ab8ff')).toBe(false);
    expect(iron.has(bolideColor({ z: 26 }))).toBe(true);
    expect(hydrogen.has(bolideColor({ z: 1 }))).toBe(true);
    expect(bolideColor({ z: 26 })).not.toBe(bolideColor({ z: 1 }));
  });

  it('el golpe también se dibuja (con el color del elemento en el asteroide)', () => {
    const { world, p } = withPlanet();
    world.discovered[26] = FORGED;
    launchBolide(world, p, 'asteroid', 26);
    advanceBolides(world, rules, B.travelSeconds + B.aftermathSeconds * 0.3);
    const { ctx, fills } = fakeCtx();
    drawBolides(ctx, world, p.hostId, 0, 0, frame, rules);
    expect(fills).toContain(bolideColor({ z: 26 }));
    // Solo se dibujan los de la estrella que se mira.
    const other = fakeCtx();
    drawBolides(other.ctx, world, p.hostId + 999, 0, 0, frame, rules);
    expect(other.fills).toHaveLength(0);
  });

  it('cada tipo de bólido tiene su aspecto', () => {
    expect(Object.keys(BOLIDE_LOOKS).sort()).toEqual(['asteroid', 'comet']);
  });
});
