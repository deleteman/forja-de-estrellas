// Influencia del dios sobre una obra de terraformación en curso (fase 10, anexo 1 § 4): cada poder
// adelanta exactamente su paso, Maldecir cancela y Al agujero, Empujar fuera o un choque acaban con
// la obra y con la colonia.
import { describe, expect, it } from 'vitest';
import { powerById } from '../src/input/powers/registry';
import type { PowerEnv } from '../src/input/powers/types';
import { rules } from '../src/rules/config';
import { hasAir } from '../src/rules/moonGlow';
import { heatStepsFor, missingChnops, TERRAFORM, waterLevels } from '../src/rules/terraform';
import { journalText } from '../src/journal/text';
import { historyText } from '../src/render/ui/planetHistory';
import { terraformNotice } from '../src/render/ui/terraformText';
import { advanceBolides } from '../src/sim/bolides';
import { advanceImpacts } from '../src/sim/impacts';
import { movePlanet, planetClimate, type Planet } from '../src/sim/planets';
import { projectOn, startProject, updateTerraform } from '../src/sim/terraform';
import type { SimEvent } from '../src/sim/events';
import { drainEvents, type World } from '../src/sim/world';
import { MY, spaceWorld, sun } from './helpers/terraformWorld';

function env(world: World, notes: string[] = []): PowerEnv {
  return {
    world,
    rules,
    notify: (t: string) => notes.push(t),
    seedZ: () => 15,
    openElementPicker: () => {},
    confirm: () => true,
    hasReward: () => true,
  } as unknown as PowerEnv;
}

function tap(world: World, power: string, p: Planet, notes: string[] = []): string[] {
  powerById(power)!.tapPlanet!(env(world, notes), p);
  return notes;
}

/** Una obra recién empezada sobre la bola de nieve (le faltan los cuatro pasos). */
function project() {
  const s = spaceWorld();
  const t = startProject(s.world, rules, s.civ, { planet: s.ice, host: s.star });
  drainEvents(s.world);
  return { ...s, t };
}

function helped(events: SimEvent[]): SimEvent[] {
  return events.filter((e) => e.type === 'terraform_helped');
}

/** Deja hechos los pasos de antes de `step` sobre la bola de nieve. */
function readyFor(world: World, ice: Planet, star: ReturnType<typeof sun>, step: 'air' | 'soil') {
  ice.heat += heatStepsFor(planetClimate(ice, star, rules).tempK, rules);
  ice.bars = { ...ice.bars, water: 0.3, rock: 0.4 };
  if (step === 'soil') ice.bars.gases = 0.3;
  updateTerraform(world, rules, 0);
  drainEvents(world);
}

describe('ayudas del dios', () => {
  it('Bendecir deja en la mitad lo que le quedaba al paso, una vez por paso', () => {
    const { world, home, t } = project();
    world.year += 30 * MY;
    updateTerraform(world, rules, 30 * MY);
    const unit = t.unitYears;
    const before = { years: t.years, unitYears: t.unitYears };
    tap(world, 'bless', home);
    expect(t.unitYears).toBe(before.unitYears * TERRAFORM.god.blessShare);
    expect(t.years).toBe(before.years * TERRAFORM.god.blessShare);
    // Lo que queda de la unidad en curso, también a la mitad.
    expect(t.unitYears - t.years).toBe((unit - before.years) * TERRAFORM.god.blessShare);
    const events = drainEvents(world);
    expect(helped(events)).toHaveLength(1);
    expect(helped(events)[0]).toMatchObject({ power: 'bless', effect: 'halved', step: 'temperature' });
    // La segunda vez en el mismo paso no hace nada más.
    tap(world, 'bless', home);
    expect(t.unitYears).toBe(before.unitYears * TERRAFORM.god.blessShare);
    expect(helped(drainEvents(world))).toHaveLength(0);
  });

  it('Maldecir cancela la obra y lo hecho se queda', () => {
    const { world, ice, home, civ } = project();
    world.year += 50 * MY;
    updateTerraform(world, rules, 50 * MY);
    const heat = ice.heat;
    const notes = tap(world, 'curse', home);
    expect(projectOn(world, ice.id)).toBeUndefined();
    expect(ice.heat).toBe(heat);
    expect(ice.life?.civId).toBe(civ.id);
    const failed = drainEvents(world).find((e) => e.type === 'terraform_failed')!;
    expect(failed.cause).toBe('curse');
    expect(terraformNotice(failed)).toContain('el dios la ha maldecido');
    expect(notes).toEqual([]);
  });

  it('Calentar en la dirección buena hace el paso de la temperatura de golpe', () => {
    const { world, star, ice, t } = project();
    const steps = heatStepsFor(planetClimate(ice, star, rules).tempK, rules);
    expect(steps).toBeGreaterThan(1);
    tap(world, 'heat', ice);
    expect(ice.heat).toBe(steps);
    expect(heatStepsFor(planetClimate(ice, star, rules).tempK, rules)).toBe(0);
    expect(t.step).toBe('water');
    const events = drainEvents(world);
    expect(helped(events)[0]).toMatchObject({ effect: 'temperature' });
    expect(events.find((e) => e.type === 'terraform_step')).toMatchObject({ step: 'temperature' });
  });

  it('Enfriar un mundo helado no es ayuda: baja un escalón como siempre', () => {
    const { world, ice, t } = project();
    tap(world, 'cool', ice);
    expect(ice.heat).toBe(-1);
    expect(t.step).toBe('temperature');
    expect(helped(drainEvents(world))).toHaveLength(0);
  });

  it('Cometa adelanta el agua exactamente un nivel al chocar', () => {
    const { world, ice } = project();
    const levels = waterLevels(ice.bars.water, rules);
    ice.bars.water = 0.01;
    const before = waterLevels(ice.bars.water, rules);
    expect(before).toBeGreaterThanOrEqual(levels);
    tap(world, 'comet', ice);
    expect(helped(drainEvents(world))).toHaveLength(0);
    const B = rules.planets.bolides;
    advanceBolides(world, rules, B.travelSeconds + 0.01);
    expect(waterLevels(ice.bars.water, rules)).toBe(before - 1);
    const events = drainEvents(world);
    expect(helped(events)[0]).toMatchObject({ power: 'comet', effect: 'water' });
    // Primero llega el cometa y luego se cuenta.
    const order = events.map((e) => e.type);
    expect(order.indexOf('comet_hit')).toBeLessThan(order.indexOf('terraform_helped'));
  });

  it('Asteroide con el CHNOPS que falta completa esa parte del suelo; con otro, no cuenta', () => {
    const { world, ice } = project();
    expect(missingChnops(ice.elements, rules)).toEqual([15]);
    const B = rules.planets.bolides;
    tap(world, 'asteroid', ice);
    advanceBolides(world, rules, B.travelSeconds + 0.01);
    expect(missingChnops(ice.elements, rules)).toEqual([]);
    expect(helped(drainEvents(world))[0]).toMatchObject({ effect: 'element' });
    tap(world, 'asteroid', ice);
    advanceBolides(world, rules, B.travelSeconds + B.aftermathSeconds + 0.02);
    expect(helped(drainEvents(world))).toHaveLength(0);
  });

  it('Sembrar vida hace el aire si ya hay agua y temperatura', () => {
    const { world, star, ice, t } = project();
    readyFor(world, ice, star, 'air');
    expect(t.step).toBe('air');
    const notes = tap(world, 'seed_life', ice);
    expect(hasAir(ice.bars.gases)).toBe(true);
    expect(t.step).toBe('soil');
    expect(notes).toEqual([]);
    expect(helped(drainEvents(world))[0]).toMatchObject({ effect: 'air' });
  });

  it('Sembrar vida antes del agua no adelanta la obra', () => {
    const { world, ice, t } = project();
    const notes = tap(world, 'seed_life', ice);
    expect(t.step).toBe('temperature');
    expect(notes).toEqual(['Ya tiene vida']);
    expect(helped(drainEvents(world))).toHaveLength(0);
  });

  it('cada ayuda queda en la historia y en el diario en palabras', () => {
    const { world, star, ice, home } = project();
    tap(world, 'bless', home);
    tap(world, 'heat', ice);
    readyFor(world, ice, star, 'air');
    tap(world, 'seed_life', ice);
    const lines = ice.history.filter((h) => h.from === 'helped').map(historyText);
    expect(lines.some((l) => l.includes('el paso en curso irá el doble de rápido'))).toBe(true);
    expect(lines.some((l) => l.includes('la temperatura ya está'))).toBe(true);
    expect(lines.some((l) => l.includes('le dan aire de golpe'))).toBe(true);
    for (const effect of ['halved', 'temperature', 'water', 'element', 'air']) {
      const text = journalText(
        {
          type: 'terraform_helped',
          year: 0,
          civ: 'Ur',
          planet: 'Marte',
          star: 'Sol',
          effect,
        },
        rules,
        world,
      );
      expect(text).not.toMatch(/[{}?]/);
      expect(text).not.toBe('El dios ayuda a Ur a terraformar Marte');
    }
  });
});

describe('finales del dios', () => {
  it('Al agujero acaba con la obra', () => {
    const { world, ice } = project();
    const hole = sun(world, 60, 60);
    hole.phase = 'black_hole';
    tap(world, 'swallow', ice);
    updateTerraform(world, rules, 1 * MY);
    expect(projectOn(world, ice.id)).toBeUndefined();
    const failed = drainEvents(world).find((e) => e.type === 'terraform_failed')!;
    expect(failed.cause).toBe('swallowed');
    expect(journalText(failed, rules, world)).toContain('cae a un agujero negro');
  });

  it('Empujar fuera del sistema acaba con la obra', () => {
    const { world, ice } = project();
    expect(movePlanet(world, rules, ice, rules.planets.ejectAU * 10)).toBe('ejected');
    updateTerraform(world, rules, 1 * MY);
    expect(projectOn(world, ice.id)).toBeUndefined();
    const failed = drainEvents(world).find((e) => e.type === 'terraform_failed')!;
    expect(failed.cause).toBe('pushed');
    expect(journalText(failed, rules, world)).toContain('sale despedido');
  });

  it('un choque acaba con la obra y con la colonia', () => {
    const { world, ice, home, civ } = project();
    // Lanzado contra el planeta natal: vaya como vaya el choque, la colonia del mundo se pierde.
    expect(movePlanet(world, rules, ice, home.distance)).toBe('impact');
    const r = rules.planets.impacts;
    advanceImpacts(world, rules, r.travelSeconds + 0.01);
    updateTerraform(world, rules, 1 * MY);
    expect(projectOn(world, ice.id)).toBeUndefined();
    const failed = drainEvents(world).find((e) => e.type === 'terraform_failed')!;
    expect(failed.cause).toBe('impact');
    expect(journalText(failed, rules, world)).toContain('Un choque arrasa');
    const left = world.planets.find((p) => p.id === ice.id);
    expect(left?.life?.civId === civ.id).toBe(false);
  });

  it('empujar a otra órbita del mismo sistema no la acaba', () => {
    const { world, ice } = project();
    expect(movePlanet(world, rules, ice, 2.5)).toBe('moved');
    updateTerraform(world, rules, 1 * MY);
    expect(projectOn(world, ice.id)).toBeDefined();
  });
});
