// Ver si una pareja se pasa gas (pedido del diseñador): los dos alcances de Órbita, el rango del
// modo grilla, la línea de la vista de sistema y la ficha del sistema con la barra hasta la Ia.
// También los textos del diario y los logros de la enana blanca y la huida.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { matchesEvent, type EventCondition } from '../src/achievements/conditions';
import { orbitRanges } from '../src/input/powers/orbit';
import { rules } from '../src/rules/config';
import { RANGES, insideGravity } from '../src/render/ranges';
import { companionView } from '../src/render/screens/systemCompanions';
import { starInfoLines } from '../src/render/screens/systemView';
import {
  chandrasekharShare,
  pairGasText,
  pairShortText,
  pairState,
  systemSheetRows,
  whiteDwarfLines,
} from '../src/render/ui/systemSheet';
import { journalText } from '../src/journal/text';
import { fitCenter, orbitFits } from '../src/rules/multiples';
import { bindStars, outerOrbitFits } from '../src/sim/multiples';
import { systemOf, systemRadiusCells } from '../src/sim/starSystems';
import { addStar, createWorld, drainEvents, step, type World } from '../src/sim/world';
import type { SimEvent } from '../src/sim/events';

function pair(cells: number): {
  world: World;
  a: ReturnType<typeof addStar>;
  b: ReturnType<typeof addStar>;
} {
  const world = createWorld(rules, 2);
  const a = addStar(world, { mass: 1, x: 40, y: 30 }, rules);
  const b = addStar(world, { mass: 0.8, x: 40 + cells, y: 30 }, rules);
  bindStars(world, rules, b, a);
  return { world, a, b };
}

describe('alcances de Órbita', () => {
  it('cerrada hasta tightCells (se pasan gas) y lejana hasta bindCells', () => {
    const [close, far] = orbitRanges(rules);
    expect(close!.cells).toBe(rules.multiples.tightCells);
    expect(close!.label).toContain('gas');
    expect(far!.cells).toBe(rules.multiples.bindCells);
  });

  it('un centro pesado liga desde más lejos: estrellas girando alrededor de un agujero negro', () => {
    expect(orbitRanges(rules, 25)[1]!.cells).toBeCloseTo(rules.multiples.bindCells * 4);
    const world = createWorld(rules, 3);
    const hole = addStar(world, { mass: 25, x: 20, y: 30, phase: 'black_hole' }, rules);
    const sun = addStar(world, { mass: 1, x: 80, y: 30 }, rules);
    const star = addStar(world, { mass: 1, x: 50, y: 30 }, rules);
    // A 30 casillas: un sol no la liga; el agujero negro, sí.
    expect(bindStars(world, rules, star, sun)).toBe('too_far');
    expect(bindStars(world, rules, star, hole)).not.toBe('too_far');
    expect(systemOf(world, star)).toBe(systemOf(world, hole));
  });

  it('el orden no importa: el agujero negro sigue de centro y no suelta a la que ya giraba', () => {
    const world = createWorld(rules, 3);
    const hole = addStar(world, { mass: 20, x: 48, y: 32, phase: 'black_hole' }, rules);
    const s1 = addStar(world, { mass: 1, x: 51, y: 32 }, rules);
    const s2 = addStar(world, { mass: 1, x: 48, y: 40 }, rules);
    expect(bindStars(world, rules, hole, s1)).toBe('formed');
    expect(bindStars(world, rules, hole, s2)).toBe('grew');
    const sys = systemOf(world, hole)!;
    expect(sys.members.map((x) => x.id).sort()).toEqual([hole.id, s1.id, s2.id].sort());
    expect(sys.members.find((x) => x.id === hole.id)!.level).toBe(0);
    expect(sys.members.find((x) => x.id === s2.id)!.level).toBe(1);
    for (let i = 0; i < 300; i++) step(world, rules);
    expect(world.bodies.map((b) => b.id)).toContain(s1.id);
    expect(drainEvents(world).map((e) => e.type)).not.toContain('tidal_disruption');
  });

  it('una órbita que se saldría del mapa no se liga (la estrella no se pierde fuera)', () => {
    // Dos agujeros negros abajo del todo; la gigante, por encima. Su órbita (al menos
    // hierarchyFactor veces la de la pareja) cruzaría el borde de abajo.
    const world = createWorld(rules, 4);
    const h1 = addStar(world, { mass: 20, x: 40, y: 56, phase: 'black_hole' }, rules);
    const h2 = addStar(world, { mass: 12, x: 44, y: 56, phase: 'black_hole' }, rules);
    bindStars(world, rules, h2, h1);
    const giant = addStar(world, { mass: 1.5, x: 40, y: 44, phase: 'red_giant' }, rules);
    expect(outerOrbitFits(world, rules, systemOf(world, h1)!, 12 * rules.map.cellAU)).toBe(false);
    expect(bindStars(world, rules, giant, h1)).toBe('off_map');
    expect(giant.systemId).toBeUndefined();
    expect(orbitRanges(rules).length).toBe(2);
    // Lejos del borde, sí.
    const w2 = createWorld(rules, 4);
    const a = addStar(w2, { mass: 20, x: 40, y: 32, phase: 'black_hole' }, rules);
    const b = addStar(w2, { mass: 12, x: 44, y: 32, phase: 'black_hole' }, rules);
    bindStars(w2, rules, b, a);
    const g = addStar(w2, { mass: 1.5, x: 40, y: 20, phase: 'red_giant' }, rules);
    expect(bindStars(w2, rules, g, a)).toBe('grew');
  });

  it('un sistema que llega al borde rebota: sus estrellas de fuera nunca salen del mapa', () => {
    const world = createWorld(rules, 4);
    const a = addStar(world, { mass: 20, x: 40, y: 32, phase: 'black_hole' }, rules);
    const b = addStar(world, { mass: 12, x: 44, y: 32, phase: 'black_hole' }, rules);
    bindStars(world, rules, b, a);
    const g = addStar(world, { mass: 1.5, x: 40, y: 20, phase: 'red_giant' }, rules);
    bindStars(world, rules, g, a);
    const sys = systemOf(world, a)!;
    const radius = systemRadiusCells(world, rules, sys);
    for (let i = 0; i < 600; i++) {
      for (const body of [a, b, g]) body.vy = 0.3;
      step(world, rules);
      expect(g.y).toBeLessThanOrEqual(world.gas.rows + 1e-9);
      expect(g.y).toBeGreaterThanOrEqual(-1e-9);
    }
    expect(sys.y).toBeCloseTo(world.gas.rows - radius);
    // Un sistema guardado que ya estaba medio fuera vuelve a entrar.
    sys.y = world.gas.rows;
    step(world, rules);
    expect(g.y).toBeLessThanOrEqual(world.gas.rows + 1e-9);
  });

  it('el centro de un sistema se ajusta al mapa (puro)', () => {
    expect(fitCenter(60, 10, 64)).toBe(54);
    expect(fitCenter(3, 10, 64)).toBe(10);
    expect(fitCenter(30, 10, 64)).toBe(30);
    expect(fitCenter(30, 40, 64)).toBe(32);
    expect(orbitFits(40, 56, 20, 96, 64)).toBe(false);
    expect(orbitFits(40, 32, 20, 96, 64)).toBe(true);
  });

  it('el modo grilla tiene el rango de pareja cerrada, sin marca de gravedad', () => {
    const def = RANGES.find((r) => r.id === 'close_pair')!;
    expect(def.cells(rules)).toEqual([0, rules.multiples.tightCells]);
    expect(insideGravity(def, rules)).toBe(false);
  });
});

describe('la pareja y su gas', () => {
  it('cerrada: bastante cerca; si una es gigante roja, se pasan gas', () => {
    const { world, a, b } = pair(1);
    const sys = systemOf(world, a)!;
    expect(pairState(world, rules, sys)!.gas).toBe('close');
    b.phase = 'red_giant';
    const flowing = pairState(world, rules, sys)!;
    expect(flowing).toMatchObject({ gas: 'flowing', donor: b, receiver: a });
    expect(pairGasText(flowing, rules)).toContain('le pasa gas');
    expect(pairShortText(flowing)).toBe('se pasan gas');
  });

  it('lejana: demasiado lejos, y dice cuánto haría falta', () => {
    const { world, a } = pair(5);
    const state = pairState(world, rules, systemOf(world, a)!)!;
    expect(state.gas).toBe('far');
    expect(state.sepAU).toBeGreaterThan(rules.multiples.transferAU);
    expect(pairGasText(state, rules)).toContain('Demasiado lejos');
    expect(pairShortText(state)).toBe('lejos: sin gas');
  });

  it('la vista de sistema lo dice en la columna de datos', () => {
    const { world, a } = pair(5);
    expect(companionView(world, rules, a).lines.some((l) => l.includes('lejos: sin gas'))).toBe(
      true,
    );
  });
});

describe('ficha del sistema y enana blanca', () => {
  it('la barra hasta la Ia es la masa entre el límite', () => {
    const world = createWorld(rules, 1);
    const wd = addStar(world, { mass: 0.7, x: 10, y: 10, phase: 'white_dwarf' }, rules);
    expect(chandrasekharShare(wd, rules)).toBeCloseTo(0.7 / rules.stars.chandrasekhar);
    expect(whiteDwarfLines(wd, rules)).toEqual(['Fría al 0 %', 'Límite Ia: 50 %']);
    expect(starInfoLines(wd, rules)).toContain('Límite Ia: 50 %');
    const sun = addStar(world, { mass: 1, x: 30, y: 10 }, rules);
    expect(whiteDwarfLines(sun, rules)).toEqual([]);
  });

  it('tiene filas para cada estrella y para la pareja', () => {
    const { world, a, b } = pair(1);
    b.phase = 'white_dwarf';
    const rows = systemSheetRows(world, rules, a);
    // Estrellas, dos estrellas, la enana blanca con enfriada y barra, y la pareja.
    expect(rows.length).toBeGreaterThanOrEqual(7);
    expect(rows.every((r) => r.h > 0)).toBe(true);
  });
});

describe('diario y logros', () => {
  const event = (e: Partial<SimEvent>) => ({ year: 0, ...e }) as SimEvent;
  const achievement = (id: string) =>
    (achievementsJson as Array<{ id: string; when: EventCondition }>).find((a) => a.id === id)!;

  it('las novas de una enana sola se apuntan la primera y la décima', () => {
    const nova = (count: number) => event({ type: 'nova', alone: true, count, name: 'Vega' });
    expect(journalText(nova(1), rules)).toContain('Primera nova de Vega');
    expect(journalText(nova(2), rules)).toBe('');
    expect(journalText(nova(10), rules)).toContain('diez novas');
    expect(journalText(event({ type: 'nova', alone: false, name: 'Vega' }), rules)).toBe(
      'Nova de Vega',
    );
  });

  it('la huida se apunta en el diario', () => {
    const out = event({
      type: 'planet_steered',
      outward: true,
      name: 'Los Kra',
      planet: 'Teo',
      star: 'Sol',
    });
    expect(journalText(out, rules)).toBe('Los Kra aleja Teo de Sol, que se hincha y abrasa');
    const flee = event({
      type: 'civ_exodus',
      name: 'Los Kra',
      from: 'Teo',
      planet: 'Mar',
      star: 'Sol',
      loss: 40,
    });
    expect(journalText(flee, rules)).toBe(
      'Los Kra huye de Teo a Mar (Sol): se pierde el 40 % de su gente',
    );
  });

  it('los logros nuevos salen de sus eventos', () => {
    const steeredOut = event({ type: 'planet_steered', outward: true, hostPhase: 'red_giant' });
    const steeredIn = event({ type: 'planet_steered', outward: false, hostPhase: 'white_dwarf' });
    expect(matchesEvent(achievement('exodo').when, steeredOut)).toBe(true);
    expect(matchesEvent(achievement('sol_de_segunda_mano').when, steeredIn)).toBe(true);
    expect(matchesEvent(achievement('sol_de_segunda_mano').when, steeredOut)).toBe(false);
    expect(
      matchesEvent(achievement('mudanza_desesperada').when, event({ type: 'civ_exodus' })),
    ).toBe(true);
    const born = event({ type: 'life_started', hostPhase: 'white_dwarf' });
    expect(matchesEvent(achievement('calor_prestado').when, born)).toBe(true);
  });
});
