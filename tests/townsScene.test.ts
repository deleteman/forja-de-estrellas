// ?bench=towns (render/perf/townsScene.ts): un planeta con civilización por etapa, con la raza
// pedida o por turnos, ciudades que se ven y un plano con edificios en cada uno.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { stageIndex } from '../src/rules/life';
import { buildingsFor } from '../src/rules/settlementLayout';
import { benchFromUrl } from '../src/render/perf/benchScene';
import {
  RACE_IDS,
  buildTownsWorld,
  civStages,
  townsCapital,
  townsStart,
} from '../src/render/perf/townsScene';
import { planOf, type TownsEnv } from '../src/render/surface/buildings';
import { sceneOf } from '../src/render/surfaceScene';
import { findCiv } from '../src/sim/civ';
import { findPlanet } from '../src/sim/planets';

const stages = civStages(rules);

describe('escena de los pueblos (?bench=towns)', () => {
  it('se pide con ?bench=towns', () => {
    expect(benchFromUrl('?bench=towns&race=human')).toBe('towns');
  });

  it('un planeta con civilización por etapa, de Tribus a la última', () => {
    const { world, planets } = buildTownsWorld(rules);
    expect(planets.map((p) => p.stage)).toEqual(stages);
    for (const t of planets) {
      const p = findPlanet(world, t.planetId)!;
      const civ = findCiv(world, p.life!.civId!)!;
      expect(civ.stage, t.stage).toBe(stageIndex(t.stage, rules));
      expect(civ.race).toBe(t.race);
    }
  });

  it('las razas van por turnos; con &race= todas son esa', () => {
    const mixed = buildTownsWorld(rules).planets.map((p) => p.race);
    expect(new Set(mixed).size).toBe(Math.min(RACE_IDS.length, stages.length));
    const reptiles = buildTownsWorld(rules, 'reptilian').planets;
    expect(reptiles.every((p) => p.race === 'reptilian')).toBe(true);
    // Una raza que no existe no rompe nada: vuelven los turnos.
    expect(buildTownsWorld(rules, 'nadie').planets[0]!.race).toBe(RACE_IDS[0]);
  });

  it('se abre el planeta de &stage= (Metales si no se dice)', () => {
    const { planets } = buildTownsWorld(rules);
    expect(townsStart(planets, 'atom')!.stage).toBe('atom');
    expect(townsStart(planets, null)!.stage).toBe('metals');
  });

  it('cada planeta tiene capital y su plano tiene edificios de su raza y etapa', () => {
    const { world, planets } = buildTownsWorld(rules, 'human');
    const ids = rules.life.stages.map((s) => s.id);
    for (const t of planets) {
      const p = findPlanet(world, t.planetId)!;
      expect(townsCapital(world, rules, t.planetId), t.stage).not.toBeNull();
      const scene = sceneOf(world, rules, p)!;
      const env: TownsEnv = {
        alpha: 1,
        rules: rules.surface.settlement,
        stageIds: ids,
        civStageIds: stages,
        seed: world.mapSeed,
        planetId: p.id,
        reach: Math.max(...rules.surface.life.cityRadius) + 1,
        baked: 0,
      };
      const plan = planOf(scene, 0, env)!;
      expect(plan.buildings.length, t.stage).toBeGreaterThan(0);
      const allowed = buildingsFor('human', t.stage, ids);
      expect(
        plan.buildings.every((b) => allowed.includes(b.def)),
        t.stage,
      ).toBe(true);
    }
  });
});
