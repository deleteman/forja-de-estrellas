// Logros de la fase 10 (anexo 1 § 7): lunas y terraformación. Las condiciones son declarativas
// (data/achievements.json); aquí se comprueba que los eventos que publica la simulación las cumplen
// y que los casos de al lado no.
import { describe, expect, it } from 'vitest';
import achievementsJson from '../data/achievements.json';
import { eventLeaves, matchesEvent, type Condition } from '../src/achievements/conditions';
import { powerById } from '../src/input/powers/registry';
import type { PowerEnv } from '../src/input/powers/types';
import { rules } from '../src/rules/config';
import { createCiv } from '../src/sim/civ';
import type { SimEvent } from '../src/sim/events';
import { colonize } from '../src/sim/expansion';
import { startLife } from '../src/sim/lifeState';
import { moonBody } from '../src/sim/moons';
import type { Planet } from '../src/sim/planets';
import { startProject, updateTerraform } from '../src/sim/terraform';
import { drainEvents, type World } from '../src/sim/world';
import { MY, planet, runToEnd, spaceWorld } from './helpers/terraformWorld';

const defs = achievementsJson as Array<{
  id: string;
  category: string;
  points: number;
  hidden: boolean;
  when: Condition;
}>;
const def = (id: string) => defs.find((d) => d.id === id)!;
/** ¿Algún evento de la lista cumple alguna hoja de la condición del logro? */
const earns = (id: string, events: Array<Partial<SimEvent> & { type: string }>) =>
  eventLeaves(def(id).when).some((leaf) =>
    events.some((e) => matchesEvent(leaf, { year: 0, ...e } as SimEvent)),
  );

function moonOf(world: World, host: Planet, type: string, big = false): Planet {
  const m = moonBody(
    host,
    {
      orbit: 5,
      angle: 0,
      tide: 'none',
      ocean: false,
      mass: 0.01,
      bars: { iron: 0.2, rock: 0.5, water: 0.15, gases: 0.15, carbon: 0 },
    },
    world.nextMoonId++,
    world.year,
    big,
  );
  m.type = type;
  m.elements = [...host.elements];
  world.moons.push(m);
  return m;
}

function env(world: World): PowerEnv {
  return { world, rules, notify: () => {} } as unknown as PowerEnv;
}

describe('los trece logros de la fase 10', () => {
  it('están en su categoría con sus puntos, y ocultos Bajo el hielo y Eclipse', () => {
    const want: Record<string, [string, number]> = {
      europa: ['I', 3],
      bajo_el_hielo: ['I', 2],
      pandora: ['I', 3],
      mareas: ['I', 1],
      eclipse: ['I', 1],
      marte_verde: ['I', 3],
      luna_verde: ['I', 2],
      jardineros: ['I', 3],
      obra_abandonada: ['I', 1],
      manos_a_la_obra: ['I', 1],
      io: ['D', 1],
      deshielo_lunar: ['D', 2],
      primer_paso: ['E', 1],
    };
    for (const [id, [category, points]] of Object.entries(want)) {
      expect(def(id)).toMatchObject({ category, points });
    }
    const hidden = Object.keys(want).filter((id) => def(id).hidden);
    expect(hidden).toEqual(['bajo_el_hielo', 'eclipse']);
  });
});

describe('lunas', () => {
  it('Mareas: vida en un planeta con luna grande; sin ella, no', () => {
    const { world, star } = spaceWorld();
    const withMoon = planet(world, star, 'ocean', 0.9);
    const alone = planet(world, star, 'ocean', 1.1);
    moonOf(world, withMoon, 'big_moon', true);
    moonOf(world, alone, 'rocky_moon');
    startLife(world, withMoon, star);
    startLife(world, alone, star);
    const [a, b] = drainEvents(world).filter((e) => e.type === 'life_started');
    expect(earns('mareas', [a!])).toBe(true);
    expect(earns('mareas', [b!])).toBe(false);
  });

  it('Pandora: una civilización nace en la luna templada de un gigante', () => {
    const { world, star } = spaceWorld();
    const giant = planet(world, star, 'gas_giant', 1, 'giant');
    const moon = moonOf(world, giant, 'temperate_moon');
    startLife(world, moon, star);
    createCiv(world, rules, moon, star);
    const born = drainEvents(world).filter((e) => e.type === 'civ_born');
    expect(earns('pandora', born)).toBe(true);
    expect(earns('pandora', [{ type: 'civ_born', planetType: 'ocean' }])).toBe(false);
  });

  it('Primer paso: colonizar la luna de su planeta natal, no la de otro', () => {
    const { world, star, home, civ } = spaceWorld();
    const other = planet(world, star, 'rocky', 2);
    const own = moonOf(world, home, 'big_moon', true);
    const far = moonOf(world, other, 'big_moon', true);
    colonize(world, civ, far, star, 'planet');
    expect(earns('primer_paso', drainEvents(world))).toBe(false);
    colonize(world, civ, own, star, 'planet');
    expect(earns('primer_paso', drainEvents(world))).toBe(true);
  });

  it('Europa, Bajo el hielo, Eclipse, Ío y Deshielo lunar, con los eventos que ya salen', () => {
    expect(earns('europa', [{ type: 'moon_probed', hasLife: true }])).toBe(true);
    expect(earns('europa', [{ type: 'moon_probed', hasLife: false }])).toBe(false);
    expect(earns('bajo_el_hielo', [{ type: 'life_survived', underIce: true }])).toBe(true);
    expect(earns('bajo_el_hielo', [{ type: 'life_survived', cause: 'supernova' }])).toBe(false);
    expect(earns('eclipse', [{ type: 'eclipse_seen' }])).toBe(true);
    expect(earns('io', [{ type: 'moon_born', moonType: 'volcanic_moon' }])).toBe(true);
    expect(earns('io', [{ type: 'planet_type_changed', planetType: 'volcanic_moon' }])).toBe(
      true,
    );
    expect(earns('io', [{ type: 'moon_born', moonType: 'icy_moon' }])).toBe(false);
    expect(earns('deshielo_lunar', [{ type: 'moon_thawed', planetType: 'ocean' }])).toBe(true);
    expect(earns('deshielo_lunar', [{ type: 'moon_thawed', planetType: 'snowball' }])).toBe(false);
  });
});

describe('terraformación', () => {
  it('Marte verde al acabar un planeta; Luna verde no', () => {
    const { world, star, ice, civ } = spaceWorld();
    startProject(world, rules, civ, { planet: ice, host: star });
    runToEnd(world, ice);
    const done = drainEvents(world).filter((e) => e.type === 'terraform_done');
    expect(done).toHaveLength(1);
    expect(earns('marte_verde', done)).toBe(true);
    expect(earns('luna_verde', done)).toBe(false);
    expect(earns('jardineros', done)).toBe(false);
    expect(earns('luna_verde', [{ type: 'terraform_done', moon: true }])).toBe(true);
  });

  it('Jardineros: el tercer mundo terraformado por la misma civilización', () => {
    const { world, star, ice, civ, colony } = spaceWorld();
    const before = planet(world, star, 'ocean', 0.8);
    before.terraformedBy = civ.id;
    colony.terraformedBy = civ.id;
    startProject(world, rules, civ, { planet: ice, host: star });
    runToEnd(world, ice);
    const done = drainEvents(world).find((e) => e.type === 'terraform_done')!;
    expect(done.byCiv).toBe(3);
    expect(earns('jardineros', [done])).toBe(true);
  });

  it('Obra abandonada: con algún paso hecho; recién empezada, no', () => {
    const fails = (stepsFirst: boolean) => {
      const { world, star, ice, civ } = spaceWorld();
      const t = startProject(world, rules, civ, { planet: ice, host: star });
      if (stepsFirst) {
        while (t.step === 'temperature') {
          world.year += 50 * MY;
          updateTerraform(world, rules, 50 * MY);
        }
      }
      star.phase = 'red_giant';
      updateTerraform(world, rules, 1 * MY);
      return drainEvents(world).filter((e) => e.type === 'terraform_failed');
    };
    expect(earns('obra_abandonada', fails(true))).toBe(true);
    expect(earns('obra_abandonada', fails(false))).toBe(false);
  });

  it('Manos a la obra: Calentar completa la temperatura; Bendecir solo acorta', () => {
    const { world, star, ice, home, civ } = spaceWorld();
    startProject(world, rules, civ, { planet: ice, host: star });
    drainEvents(world);
    powerById('bless')!.tapPlanet!(env(world), home);
    expect(earns('manos_a_la_obra', drainEvents(world))).toBe(false);
    powerById('heat')!.tapPlanet!(env(world), ice);
    expect(earns('manos_a_la_obra', drainEvents(world))).toBe(true);
  });
});
