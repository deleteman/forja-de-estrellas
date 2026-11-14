// Sembrar elemento: el carbono y el hierro llevan su marca (planetas de carbono y de hierro) y la
// nube recuerda el elemento concreto (sim/seeds.ts): pasa a la estrella que nace de ella, la
// alimenta o lo traga, a sus planetas seguro, y al gas que suelta al morir.
import { describe, expect, it } from 'vitest';
import { AchievementTracker } from '../src/achievements/tracker';
import { seededText } from '../src/render/ui/hud';
import { rules } from '../src/rules/config';
import { CARBON, IRON } from '../src/rules/groups';
import { barsFromComposition } from '../src/rules/planets';
import { deserialize, serialize } from '../src/save/serialize';
import { accrete } from '../src/sim/accretion';
import { seedElement } from '../src/sim/godPowers';
import { applyResolution } from '../src/sim/interactions';
import { formPlanets } from '../src/sim/planets';
import { createProtostar, feedStar, gatherGas, releaseProtostar } from '../src/sim/protostar';
import { mergeSeeds, seedsIn } from '../src/sim/seeds';
import { addGasAt, cellKey, forEachInCircle, groupAt, takeFraction } from '../src/sim/gas';
import { explodeIa } from '../src/sim/star';
import { addStar, createWorld, type World } from '../src/sim/world';

const C = 6;
const O = 8;
const P = 15;
const FE = 26;

function world(...zs: number[]): World {
  const w = createWorld(rules, 3);
  for (const z of zs) w.discovered[z] = { year: 0, factory: 'test', names: [] };
  return w;
}

const cell = (_w: World, x: number, y: number) => cellKey(x, y);

describe('marcas de carbono y hierro', () => {
  it('sembrar carbono marca el carbono; hierro, el hierro; oxígeno, ninguna', () => {
    const w = world(C, O, FE);
    seedElement(w, rules, C, 20.5, 20.5, 1, 1);
    seedElement(w, rules, FE, 40.5, 20.5, 1, 1);
    seedElement(w, rules, O, 60.5, 20.5, 1, 1);
    expect(groupAt(w.gas, CARBON, cell(w, 20, 20))).toBeGreaterThan(0);
    expect(groupAt(w.gas, IRON, cell(w, 40, 20))).toBeGreaterThan(0);
    expect(groupAt(w.gas, CARBON, cell(w, 60, 20))).toBe(0);
    expect(groupAt(w.gas, IRON, cell(w, 60, 20))).toBe(0);
  });

  it('una estrella de gas sembrado de carbono da planetas con carbono, no agua', () => {
    const w = world(C);
    for (let i = 0; i < 20; i++) seedElement(w, rules, C, 30.5, 30.5, 2, 1);
    const proto = createProtostar(30.5, 30.5);
    gatherGas(w, rules, proto, 30.5, 30.5, 1);
    const bars = barsFromComposition(proto.composition, 'rocky', rules);
    expect(bars.carbon).toBeGreaterThan(0);
    expect(bars.water).toBeCloseTo(0, 6);
  });
});

describe('la nube recuerda lo sembrado', () => {
  it('las casillas sembradas lo apuntan, y lo olvidan al quedarse sin gas', () => {
    const w = world(P);
    seedElement(w, rules, P, 30.5, 30.5, 2, 1);
    expect(seedsIn(w, 30.5, 30.5, 1)).toEqual([P]);
    expect(seedsIn(w, 60.5, 30.5, 2)).toEqual([]);
    const i = cell(w, 30, 30);
    takeFraction(w.gas, i, 1);
    seedsIn(w, 30.5, 30.5, 0.5);
    expect(w.seeds[i]).toBeUndefined();
    expect(mergeSeeds([8, 1], [1, 15])).toEqual([1, 8, 15]);
    expect(seededText([15, 26])).toBe('P, Fe');
  });

  it('la estrella que nace de ese gas lo lleva y sus planetas lo tienen seguro', () => {
    const w = world(P, O);
    // Gas con oxígeno (para que haya planetas) y una pizca de fósforo: tan poco que su grupo
    // no llegaría a los planetas sin la memoria de la nube.
    const mix = [0.7, 0.25, 0, 0.05, 0, 0, 0, 0];
    forEachInCircle(w.gas, 30.5, 30.5, 2, (i) => addGasAt(w.gas, i, 3, mix));
    seedElement(w, rules, P, 30.5, 30.5, 1, 0.00001);
    const proto = createProtostar(30.5, 30.5);
    gatherGas(w, rules, proto, 30.5, 30.5, 1);
    expect(proto.seeded).toEqual([P]);
    const star = releaseProtostar(w, rules, proto)!;
    expect(star.seeded).toEqual([P]);
    const planets = formPlanets(w, rules, star, 4);
    expect(planets.length).toBeGreaterThan(0);
    for (const p of planets) expect(p.elements).toContain(P);
    // Sin lo sembrado, no lo tendrían.
    star.seeded = undefined;
    for (const p of formPlanets(w, rules, star, 4)) expect(p.elements).not.toContain(P);
  });

  it('una estrella existente lo recoge con Comprimir y al tragarlo', () => {
    const w = world(P, FE);
    const a = addStar(w, { mass: 1, x: 30.5, y: 30.5 }, rules);
    seedElement(w, rules, P, 30.5, 30.5, 2, 1);
    feedStar(w, rules, a, 30.5, 30.5, 0.5);
    expect(a.seeded).toEqual([P]);
    const b = addStar(w, { mass: 1, x: 60.5, y: 30.5 }, rules);
    seedElement(w, rules, FE, 60.5, 30.5, 1, 1);
    expect(accrete(w, rules, b)).toBeGreaterThan(0);
    expect(b.seeded).toEqual([FE]);
  });

  it('al morir lo devuelve a la nube; al chocar, pasa a lo que queda', () => {
    const w = world(P);
    const wd = addStar(w, { mass: 1, x: 40.5, y: 30.5, phase: 'white_dwarf' }, rules);
    wd.seeded = [P];
    explodeIa(w, rules, wd, 'test');
    expect(seedsIn(w, 40.5, 30.5, 6)).toEqual([P]);
    const a = addStar(w, { mass: 1, x: 10.5, y: 10.5 }, rules);
    const b = addStar(w, { mass: 1, x: 10.5, y: 10.5 }, rules);
    a.seeded = [P];
    const survivor = { ...b, id: 99 };
    applyResolution(w, rules, a, b, {
      survivors: [survivor],
      events: [],
      ejecta: [],
      combo: 'test',
    } as never);
    expect(survivor.seeded).toEqual([P]);
  });

  it('se guarda con la partida', () => {
    const w = world(P);
    seedElement(w, rules, P, 30.5, 30.5, 1, 1);
    const tracker = new AchievementTracker([], { count: () => 0, state: () => 0 }).toState();
    const loaded = deserialize(serialize(w, tracker, 0), rules)!;
    expect(seedsIn(loaded.world, 30.5, 30.5, 1)).toEqual([P]);
  });
});
