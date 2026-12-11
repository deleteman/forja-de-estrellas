// Terraformación por las civilizaciones (fase 10, anexo 1 § 4): candidato por pasos que faltan,
// los cuatro pasos con sus tiempos y lo que mueven de verdad, pausa, cancelación, supernova, fin con
// cambio de tipo y bandera, conflicto entre vecinas y guardado.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { stageIndex } from '../src/rules/life';
import { hasAir } from '../src/rules/moonGlow';
import {
  airBars,
  heatStepsFor,
  projectSlots,
  soilUnitMy,
  TERRAFORM,
  terraformPace,
  waterLevels,
  waterUnitMy,
} from '../src/rules/terraform';
import { journalText } from '../src/journal/text';
import { hazardNotes } from '../src/render/ui/hazardText';
import { historyText } from '../src/render/ui/planetHistory';
import { terraformNotice } from '../src/render/ui/terraformText';
import { deserialize, serialize } from '../src/save/serialize';
import { displayName, type Body } from '../src/sim/bodies';
import { createCiv, type Civ } from '../src/sim/civ';
import { colonize } from '../src/sim/expansion';
import { startLife } from '../src/sim/life';
import { moonBody } from '../src/sim/moons';
import { formPlanets, planetClimate, type Planet } from '../src/sim/planets';
import {
  pickCandidate,
  projectOn,
  startProject,
  terraformProgress,
  updateTerraform,
} from '../src/sim/terraform';
import type { SimEvent } from '../src/sim/events';
import { addStar, createWorld, drainEvents, emit, type World } from '../src/sim/world';

const ALL = [1, 6, 7, 8, 13, 14, 15, 16, 22, 26, 29, 47, 50, 57, 78, 79, 92];
const MY = 1e6;

function sun(world: World, x: number, y: number): Body {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 70;
  return addStar(world, { mass: 1, x, y, composition: c }, rules);
}

function planet(
  world: World,
  star: Body,
  type: string,
  au: number,
  cls: 'rocky' | 'giant' = 'rocky',
) {
  const p = formPlanets(world, rules, star, 1)[0]!;
  // Sin las lunas que nacen con él: cada prueba pone las suyas.
  world.moons = world.moons.filter((m) => m.hostPlanetId !== p.id);
  p.cls = cls;
  p.type = type;
  p.distance = au;
  p.heat = 0;
  p.bars = { iron: 0.2, rock: 0.5, water: 0.12, gases: 0.16, carbon: 0.02 };
  p.elements = [...ALL];
  return p;
}

/** Bola de nieve seca, sin aire y sin fósforo: le faltan los cuatro pasos. */
function frozen(p: Planet): Planet {
  p.type = 'snowball';
  p.bars = { iron: 0.3, rock: 0.7, water: 0, gases: 0, carbon: 0 };
  p.elements = ALL.filter((z) => z !== 15);
  return p;
}

/** Una Espacial con su planeta natal, una colonia y una bola de nieve en su sistema. */
function spaceWorld(personality = 'peaceful') {
  const world = createWorld(rules, 5);
  for (const z of ALL) world.discovered[z] = { year: 0, factory: 'test', names: [] };
  const star = sun(world, 20, 20);
  const home = planet(world, star, 'ocean', 1);
  const colony = planet(world, star, 'rocky', 1.2);
  const ice = frozen(planet(world, star, 'snowball', 3));
  world.planets = [home, colony, ice];
  world.moons = [];
  startLife(world, home, star);
  const civ = createCiv(world, rules, home, star, undefined, { personality })!;
  civ.stage = stageIndex('space', rules);
  civ.stageYears = 100 * MY;
  home.life!.stage = civ.stage;
  colony.elements = [...ALL];
  colonize(world, civ, colony, star, 'planet');
  drainEvents(world);
  return { world, star, home, colony, ice, civ };
}

/** Avanza la obra de `p.id` a saltos de 10 M años hasta acabar; devuelve los años que tardó. */
function runToEnd(world: World, p: Planet, limitMy = 2000): number {
  const start = world.year;
  for (let i = 0; i < limitMy / 10 && projectOn(world, p.id); i++) {
    world.year += 10 * MY;
    updateTerraform(world, rules, 10 * MY);
  }
  return world.year - start;
}

describe('reglas puras', () => {
  it('escalones hasta la zona templada', () => {
    expect(heatStepsFor(250, rules)).toBe(0);
    expect(heatStepsFor(160, rules)).toBe(Math.ceil((278 / Math.sqrt(1.4) - 160) / 40));
    expect(heatStepsFor(330, rules)).toBeLessThan(0);
  });

  it('agua, aire y elementos', () => {
    expect(waterLevels(0, rules)).toBe(1);
    expect(waterLevels(rules.life.minWater, rules)).toBe(0);
    const bars = airBars({ iron: 0.3, rock: 0.7, water: 0, gases: 0, carbon: 0 });
    expect(hasAir(bars.gases)).toBe(true);
    expect(bars.iron + bars.rock + bars.water + bars.gases + bars.carbon).toBeCloseTo(1);
    expect(soilUnitMy(2)).toBe(TERRAFORM.steps.soil.stepMy / 2);
  });

  it('cada luna helada colonizada acorta el agua un 25 %, con suelo', () => {
    expect(waterUnitMy(0)).toBe(50);
    expect(waterUnitMy(1)).toBe(37.5);
    expect(waterUnitMy(10)).toBe(50 * TERRAFORM.steps.water.minShare);
  });

  it('proyectos a la vez: uno de Espacial, uno por cada tres sistemas de Interestelar', () => {
    expect(projectSlots(stageIndex('atom', rules), 9, rules)).toBe(0);
    expect(projectSlots(stageIndex('space', rules), 9, rules)).toBe(1);
    expect(projectSlots(stageIndex('interstellar', rules), 7, rules)).toBe(2);
    expect(projectSlots(stageIndex('interstellar', rules), 1, rules)).toBe(1);
  });

  it('la científica va un 25 % más rápido', () => {
    expect(terraformPace('scientific')).toBe(0.75);
    expect(terraformPace('peaceful')).toBe(1);
  });
});

describe('candidato', () => {
  it('elige el de menos pasos que faltan', () => {
    const { world, star, ice, civ } = spaceWorld();
    // Templado y con aire, pero seco: solo le falta el agua.
    const dry = planet(world, star, 'rocky', 1.1);
    dry.bars = { iron: 0.2, rock: 0.6, water: 0, gases: 0.2, carbon: 0 };
    world.planets.push(dry);
    expect(planetClimate(dry, star, rules).temperate).toBe(true);
    expect(pickCandidate(world, rules, civ).pick?.planet.id).toBe(dry.id);
    world.planets = world.planets.filter((p) => p !== dry);
    expect(pickCandidate(world, rules, civ).pick?.planet.id).toBe(ice.id);
  });

  it('nunca un gigante, lava por encima de 800 K, vida compleja propia ni un mundo de hierro', () => {
    const { world, star, ice, civ } = spaceWorld();
    world.planets = world.planets.filter((p) => p !== ice);
    const giant = planet(world, star, 'gas_giant', 5, 'giant');
    const lava = planet(world, star, 'lava', 0.05);
    lava.bars.water = 0;
    const iron = frozen(planet(world, star, 'iron', 3.5));
    iron.bars = { iron: 0.9, rock: 0.1, water: 0, gases: 0, carbon: 0 };
    const wild = frozen(planet(world, star, 'snowball', 4));
    wild.life = {
      stage: stageIndex('complex', rules),
      stageYears: 0,
      origin: 'natural',
      civId: null,
      since: 0,
    };
    world.planets.push(giant, lava, iron, wild);
    expect(planetClimate(lava, star, rules).tempK).toBeGreaterThan(TERRAFORM.maxK);
    expect(pickCandidate(world, rules, civ).pick).toBeNull();
    // Con solo microbios sí vale (y los conserva).
    wild.life.stage = 0;
    expect(pickCandidate(world, rules, civ).pick?.planet.id).toBe(wild.id);
  });

  // Con marea alta, al calentarse sería volcánica (Ío) y no habitable: se usa una de marea media.
  it('una luna con océano bajo el hielo de un gigante sí vale', () => {
    const { world, star, ice, civ } = spaceWorld();
    world.planets = world.planets.filter((p) => p !== ice);
    const giant = planet(world, star, 'gas_giant', 5, 'giant');
    world.planets.push(giant);
    const m = moonBody(
      giant,
      {
        orbit: 4,
        angle: 0,
        tide: 'medium',
        ocean: true,
        mass: 0.01,
        bars: { iron: 0.1, rock: 0.3, water: 0.6, gases: 0, carbon: 0 },
      },
      world.nextMoonId++,
      world.year,
      false,
    );
    m.type = 'under_ice_ocean';
    m.moon!.giant = true;
    m.elements = [...ALL];
    world.moons.push(m);
    expect(pickCandidate(world, rules, civ).pick?.planet.id).toBe(m.id);
  });
});

describe('la obra', () => {
  it('empieza sola a los startAfterMy de Espacial y con una colonia', () => {
    const { world, ice, civ } = spaceWorld();
    civ.stageYears = 10 * MY;
    updateTerraform(world, rules, 1 * MY);
    expect(projectOn(world, ice.id)).toBeUndefined();
    civ.stageYears = TERRAFORM.startAfterMy * MY;
    updateTerraform(world, rules, 1 * MY);
    const t = projectOn(world, ice.id)!;
    expect(t.plan).toEqual(['temperature', 'water', 'air', 'soil']);
    // Le pone una colonia en cúpulas.
    expect(ice.life?.civId).toBe(civ.id);
    expect(drainEvents(world).some((e) => e.type === 'terraform_started')).toBe(true);
  });

  it('la científica empieza antes', () => {
    const { world, ice, civ } = spaceWorld('scientific');
    civ.stageYears = TERRAFORM.startAfterMy * MY * 0.5;
    updateTerraform(world, rules, 1 * MY);
    expect(projectOn(world, ice.id)).toBeDefined();
  });

  it('un proyecto completo tarda lo previsto y deja un tipo habitable con su bandera', () => {
    const { world, star, ice, civ } = spaceWorld();
    const heat = heatStepsFor(planetClimate(ice, star, rules).tempK, rules);
    startProject(world, rules, civ, { planet: ice, host: star });
    const years = runToEnd(world, ice);
    const t = TERRAFORM.steps;
    const expected =
      heat * t.temperature.unitMy +
      waterLevels(0, rules) * t.water.unitMy +
      t.air.unitMy +
      t.soil.stepMy;
    expect(years).toBe(expected * MY);
    expect(rules.life.types).toContain(ice.type);
    expect(ice.elements).toContain(15);
    expect(hasAir(ice.bars.gases)).toBe(true);
    expect(ice.terraformedBy).toBe(civ.id);
    expect(ice.life?.origin).toBe('terraformed');
    const events = drainEvents(world);
    expect(events.filter((e) => e.type === 'terraform_step')).toHaveLength(4);
    expect(events.some((e) => e.type === 'terraform_done')).toBe(true);
    expect(hazardNotes(world, rules, ice)).toContain(`Terraformado por ${civ.name}`);
  });

  it('la ficha dice el paso y el avance', () => {
    const { world, star, ice, civ } = spaceWorld();
    const t = startProject(world, rules, civ, { planet: ice, host: star });
    world.year += 25 * MY;
    updateTerraform(world, rules, 25 * MY);
    expect(terraformProgress(world, rules, t)).toMatchObject({
      index: 1,
      of: 4,
      label: 'Temperatura',
    });
    const line = hazardNotes(world, rules, ice).find((l) => l.startsWith('Terraformando'));
    expect(line).toMatch(/^Terraformando: paso 1 de 4 \(Temperatura\), \d+ %$/);
  });

  it('las lunas heladas colonizadas acortan el agua', () => {
    const { world, star, ice, civ } = spaceWorld();
    const giant = planet(world, star, 'gas_giant', 5, 'giant');
    world.planets.push(giant);
    const icy = moonBody(
      giant,
      {
        orbit: 6,
        angle: 0,
        tide: 'none',
        ocean: false,
        mass: 0.01,
        bars: { iron: 0.1, rock: 0.3, water: 0.6, gases: 0, carbon: 0 },
      },
      world.nextMoonId++,
      world.year,
      false,
    );
    icy.type = 'icy_moon';
    world.moons.push(icy);
    colonize(world, civ, icy, star, 'planet');
    ice.heat = heatStepsFor(planetClimate(ice, star, rules).tempK, rules);
    const t = startProject(world, rules, civ, { planet: ice, host: star });
    expect(t.step).toBe('water');
    expect(t.unitYears).toBe(waterUnitMy(1) * MY);
  });

  it('se pausa si baja de Espacial y sigue al volver', () => {
    const { world, star, ice, civ } = spaceWorld();
    const t = startProject(world, rules, civ, { planet: ice, host: star });
    civ.stage = stageIndex('atom', rules);
    updateTerraform(world, rules, 40 * MY);
    expect(t.paused).toBe(true);
    expect(t.years).toBe(0);
    expect(drainEvents(world).some((e) => e.type === 'terraform_paused')).toBe(true);
    civ.stage = stageIndex('space', rules);
    updateTerraform(world, rules, 10 * MY);
    expect(t.paused).toBe(false);
    expect(t.years).toBe(10 * MY);
  });

  it('se cancela si la estrella cambia de fase y lo hecho se queda', () => {
    const { world, star, ice, civ } = spaceWorld();
    startProject(world, rules, civ, { planet: ice, host: star });
    updateTerraform(world, rules, 50 * MY);
    const heat = ice.heat;
    expect(heat).toBe(1);
    star.phase = 'red_giant';
    updateTerraform(world, rules, 1 * MY);
    // Si vuelve a empezar, es otra obra con la fase nueva.
    expect(projectOn(world, ice.id)?.hostPhase ?? 'red_giant').toBe('red_giant');
    expect(ice.heat).toBe(heat);
    const failed = drainEvents(world).find((e) => e.type === 'terraform_failed')!;
    expect(failed.cause).toBe('star_phase');
    expect(terraformNotice(failed)).toContain('Se abandona la terraformación');
  });

  it('se cancela si el clima se dispara', () => {
    const { world, star, ice, civ } = spaceWorld();
    startProject(world, rules, civ, { planet: ice, host: star });
    ice.greenhouse = { start: 0, until: 1e9, fromC: 3 };
    updateTerraform(world, rules, 1 * MY);
    expect(projectOn(world, ice.id)).toBeUndefined();
  });

  it('una supernova cercana hace perder lo avanzado del paso', () => {
    const { world, star, ice, civ } = spaceWorld();
    const t = startProject(world, rules, civ, { planet: ice, host: star });
    updateTerraform(world, rules, 30 * MY);
    expect(t.years).toBe(30 * MY);
    emit(world, { type: 'supernova', x: star.x + 1, y: star.y });
    updateTerraform(world, rules, 1 * MY);
    expect(t.years).toBe(1 * MY);
    expect(drainEvents(world).some((e) => e.type === 'terraform_setback')).toBe(true);
    expect(ice.history.some((h) => h.kind === 'terraform' && h.from === 'setback')).toBe(true);
  });

  it('cada paso queda en la historia en palabras', () => {
    const { world, star, ice, civ } = spaceWorld();
    startProject(world, rules, civ, { planet: ice, host: star });
    runToEnd(world, ice);
    const lines = ice.history.filter((h) => h.kind === 'terraform').map(historyText);
    expect(lines[0]).toContain('empieza a terraformarlo (4 pasos)');
    expect(lines.some((l) => l.includes('termina la obra: temperatura'))).toBe(true);
    expect(lines[lines.length - 1]).toContain('acaba de terraformarlo');
  });
});

describe('entre civilizaciones', () => {
  function rivals(): { world: World; ice: Planet; a: Civ; b: Civ } {
    const { world, star, ice, civ } = spaceWorld();
    const otherHome = planet(world, star, 'ocean', 0.95);
    world.planets.push(otherHome);
    startLife(world, otherHome, star);
    const b = createCiv(world, rules, otherHome, star, undefined, { personality: 'peaceful' })!;
    b.stage = stageIndex('space', rules);
    b.stageYears = 100 * MY;
    otherHome.life!.stage = b.stage;
    const extra = planet(world, star, 'rocky', 1.25);
    world.planets.push(extra);
    colonize(world, b, extra, star, 'planet');
    drainEvents(world);
    return { world, ice, a: civ, b };
  }

  it('la que empieza primero lo reclama; si no hay otro, es motivo de guerra', () => {
    const { world, ice, a, b } = rivals();
    startProject(world, rules, a, { planet: ice, host: world.bodies[0]! });
    expect(pickCandidate(world, rules, b).pick).toBeNull();
    updateTerraform(world, rules, 1 * MY);
    const wars = drainEvents(world).filter((e) => e.type === 'war');
    expect(wars).toHaveLength(1);
    expect(wars[0]!.reason).toBe('terraform');
    expect(journalText(wars[0]!, rules, world)).toMatch(/^Guerra por un mundo que terraformar en /);
  });

  it('las aliadas no pelean por él', () => {
    const { world, ice, a, b } = rivals();
    a.allies.push(b.id);
    b.allies.push(a.id);
    startProject(world, rules, a, { planet: ice, host: world.bodies[0]! });
    updateTerraform(world, rules, 1 * MY);
    expect(drainEvents(world).some((e) => e.type === 'war')).toBe(false);
  });
});

describe('diario', () => {
  /** Texto del diario de un evento: sin huecos sin rellenar. */
  function text(world: World, e: SimEvent): string {
    const t = journalText(e, rules, world);
    expect(t).not.toMatch(/[{}?]/);
    return t;
  }

  it('cada evento de la obra tiene su texto', () => {
    const { world, star, ice, civ } = spaceWorld();
    startProject(world, rules, civ, { planet: ice, host: star });
    updateTerraform(world, rules, 30 * MY);
    emit(world, { type: 'supernova', x: star.x + 1, y: star.y });
    civ.stage = stageIndex('atom', rules);
    updateTerraform(world, rules, 1 * MY);
    civ.stage = stageIndex('space', rules);
    runToEnd(world, ice);
    const events = drainEvents(world).filter((e) => e.type.startsWith('terraform_'));
    const byType = new Map(events.map((e) => [e.type, text(world, e)]));
    expect(byType.get('terraform_started')).toBe(
      `${civ.name} empieza a terraformar ${ice.name || 'Planeta ' + ice.id} (${displayName(star)})`,
    );
    expect(events.filter((e) => e.type === 'terraform_step').map((e) => text(world, e))).toContain(
      `Terraformación de ${ice.name || 'Planeta ' + ice.id}: ${civ.name} termina el paso 2 de 4 (Agua)`,
    );
    expect(byType.get('terraform_done')).toMatch(/termina de terraformar .*: ahora es /);
    expect(byType.get('terraform_paused')).toContain('baja de etapa');
    expect(byType.get('terraform_setback')).toContain('Una supernova deshace');
  });

  it('cada motivo de abandono tiene su texto', () => {
    const { world, star, ice, civ } = spaceWorld();
    const t = startProject(world, rules, civ, { planet: ice, host: star });
    drainEvents(world);
    const failed = (cause: string) =>
      text(world, {
        type: 'terraform_failed',
        year: 0,
        civId: civ.id,
        civ: civ.name,
        planetId: ice.id,
        starId: t.hostId,
        cause,
      });
    expect(failed('star_phase')).toContain('Su estrella cambia');
    expect(failed('climate')).toContain('se dispara');
    expect(failed('lost')).toContain('se queda a medias');
    expect(failed('abandoned')).toMatch(/^Desaparece /);
    expect(failed('otra')).toMatch(/^Se abandona la terraformación de /);
  });
});

describe('guardado', () => {
  it('la obra en curso se guarda y se carga', () => {
    const { world, star, ice, civ } = spaceWorld();
    startProject(world, rules, civ, { planet: ice, host: star });
    updateTerraform(world, rules, 20 * MY);
    const loaded = deserialize(serialize(world, { unlocked: [], seen: [], years: {} }, 0), rules)!;
    expect(loaded.world.terraforms).toEqual(world.terraforms);
    expect(loaded.world.terraformSeq).toBe(world.terraformSeq);
  });
});
