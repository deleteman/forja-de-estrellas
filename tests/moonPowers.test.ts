// Poderes sobre lunas (fase 10, anexo 1 § 2): Empujar una luna fuera de su planeta la vuelve
// planeta del sistema (o errante), lanzarla contra su planeta es un choque medio sin luna nueva y
// una luna helada que llega a la zona templada se deshiela en un mundo oceánico en 200 M años.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { COMPOSITION_LENGTH } from '../src/rules/groups';
import { MOONS, thawChillK, thawYears } from '../src/rules/moons';
import { planetTemp } from '../src/rules/planets';
import { push } from '../src/input/powers/push';
import type { PowerEnv } from '../src/input/powers/types';
import { moonDrop } from '../src/render/moonView';
import { historyText } from '../src/render/ui/planetHistory';
import { journalText } from '../src/journal/text';
import { hazardNotes } from '../src/render/ui/hazardText';
import type { Body } from '../src/sim/bodies';
import { advanceImpacts } from '../src/sim/impacts';
import { crashMoon, freeMoon, thawLeftYears, updateThaws } from '../src/sim/moonPowers';
import { moonBody, moonsOf, updateMoons } from '../src/sim/moons';
import {
  findPlanet,
  formPlanets,
  planetFacts,
  planetName,
  reclassify,
  type Planet,
} from '../src/sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../src/sim/world';

function sun(world: World): Body {
  const composition = new Array<number>(COMPOSITION_LENGTH).fill(0);
  composition[0] = 70;
  composition[3] = 2;
  composition[4] = 2;
  return addStar(world, { mass: 1, x: 40, y: 30, composition }, rules);
}

/** Un planeta de clase `cls` a `distance` UA de un Sol con una luna de agua `water`. */
function system(
  cls: 'rocky' | 'giant',
  distance: number,
  water: number,
): { world: World; star: Body; host: Planet; moon: Planet } {
  const world = createWorld(rules, 5);
  const star = sun(world);
  const host = formPlanets(world, rules, star, 1)[0]!;
  world.moons = [];
  host.cls = cls;
  host.distance = distance;
  reclassify(world, rules, host, star);
  const moon = moonBody(
    host,
    {
      orbit: 6,
      angle: 0,
      tide: 'none',
      ocean: false,
      mass: 0.01,
      bars: { iron: 0.2, rock: 1 - water - 0.3, water, gases: 0.05, carbon: 0.05 },
    },
    world.nextMoonId++,
    world.year,
  );
  world.moons.push(moon);
  updateMoons(world, rules);
  drainEvents(world);
  return { world, star, host, moon };
}

const icy = () => system('giant', 6, 0.5);

describe('reglas puras', () => {
  it('el deshielo tarda powers.thawMy M años y deja la luna justo por debajo de la nieve', () => {
    expect(MOONS.powers.thawMy).toBe(200);
    expect(thawYears()).toBe(200e6);
    expect(250 - thawChillK(250, rules.planets.snowK)).toBeLessThanOrEqual(rules.planets.snowK);
    expect(thawChillK(150, rules.planets.snowK)).toBe(0);
  });

  it('soltar una luna: sobre su planeta choca, entre sus lunas se queda, fuera cambia de órbita', () => {
    const f = { cx: 100, cy: 100, rMin: 10, rMax: 90, scale: 1 };
    const planet = { x: 150, y: 100, r: 6 };
    expect(moonDrop(152, 101, planet, 20, f, rules)).toEqual({ kind: 'planet' });
    expect(moonDrop(165, 100, planet, 20, f, rules)).toEqual({ kind: 'stay' });
    const out = moonDrop(125, 100, planet, 20, f, rules);
    expect(out.kind).toBe('orbit');
    const far = moonDrop(100 + 90 + 40, 100, planet, 20, f, rules);
    expect(far).toEqual({ kind: 'orbit', distanceAU: Infinity });
  });
});

describe('Empujar una luna fuera de su planeta', () => {
  it('pasa a planeta del sistema con su id, su nombre y una entrada en la historia', () => {
    const { world, host, moon } = icy();
    expect(moon.type).toBe('icy_moon');
    const name = planetName(moon);
    expect(freeMoon(world, rules, moon, 30)).toBe('moved');
    expect(world.moons).not.toContain(moon);
    expect(world.planets).toContain(moon);
    expect(moon.moon).toBeUndefined();
    expect(moon.hostPlanetId).toBeUndefined();
    expect(findPlanet(world, moon.id)).toBe(moon);
    expect(planetName(moon)).toBe(name);
    expect(moon.distance).toBe(30);
    expect(moon.type).toBe('snowball');
    expect(moon.thaw).toBeUndefined();
    expect(moonsOf(world, host.id)).toHaveLength(0);
    const freed = moon.history.find((h) => h.kind === 'freed')!;
    expect(historyText(freed)).toContain(planetName(host));
    const ev = drainEvents(world).find((e) => e.type === 'moon_freed')!;
    expect(ev).toMatchObject({ id: moon.id, planetId: host.id, moonType: 'icy_moon', thaw: false });
  });

  it('fuera del sistema sale como planeta errante', () => {
    const { world, moon } = icy();
    expect(freeMoon(world, rules, moon, Infinity)).toBe('ejected');
    expect(world.planets).not.toContain(moon);
    expect(world.rogues.some((r) => r.planet.id === moon.id)).toBe(true);
  });

  it('una luna rocosa a la zona templada no se deshiela: ya es lo que toca', () => {
    const { world, moon } = system('rocky', 1.4, 0.05);
    freeMoon(world, rules, moon, 1);
    expect(moon.thaw).toBeUndefined();
  });

  it('Empujar dice lo que pasó al soltarla', () => {
    const { world, moon } = icy();
    const said: string[] = [];
    const env = { world, rules, notify: (t: string) => said.push(t) } as unknown as PowerEnv;
    push.dropMoon!(env, moon, { kind: 'orbit', distanceAU: 1 });
    expect(said[0]).toContain(`${MOONS.powers.thawMy} M años`);
  });
});

describe('Deshielo lunar', () => {
  it('una luna helada en la zona templada sigue helada 200 M años y luego es oceánica', () => {
    const { world, star, host, moon } = icy();
    const start = world.year;
    expect(freeMoon(world, rules, moon, 1)).toBe('moved');
    expect(moon.thaw?.until).toBe(start + 200e6);
    expect(moon.type).toBe('snowball');
    expect(planetTemp(planetFacts(moon, star, rules), rules)).toBeLessThanOrEqual(
      rules.planets.snowK,
    );
    const freed = drainEvents(world).find((e) => e.type === 'moon_freed')!;
    expect(freed.thaw).toBe(true);
    expect(journalText(freed, rules, world)).toBe(
      `${planetName(moon)} deja de girar alrededor de ${planetName(host)} y va hacia el calor, donde se deshelará`,
    );
    // La ficha dice cuánto falta.
    world.year = start + 50e6;
    expect(thawLeftYears(world, moon)).toBe(150e6);
    expect(hazardNotes(world, rules, moon)).toContain('Deshielo: oceánico en 150 M años');
    updateThaws(world, rules);
    reclassify(world, rules, moon, star);
    expect(moon.type).toBe('snowball');
    world.year = start + 200e6;
    updateThaws(world, rules);
    expect(moon.thaw).toBeUndefined();
    expect(moon.type).toBe('ocean');
    const later = drainEvents(world);
    const types = later.map((e) => e.type);
    expect(types).toContain('moon_thawed');
    const thawed = later.find((e) => e.type === 'moon_thawed')!;
    expect(journalText(thawed, rules, world)).toBe(
      `${planetName(moon)} se deshiela: ahora es oceánico`,
    );
    expect(types).toContain('planet_type_changed');
    expect(moon.history.some((h) => h.kind === 'thawed')).toBe(true);
  });

  it('si choca con otro planeta al soltarla, no queda deshielo pendiente', () => {
    const { world, host, moon } = icy();
    expect(freeMoon(world, rules, moon, host.distance)).toBe('impact');
    expect(moon.thaw).toBeUndefined();
  });
});

describe('Lanzar una luna contra su planeta', () => {
  it('es un choque medio sin luna nueva: el planeta gana su masa, queda fundido y con el cráter', () => {
    const { world, host, moon } = system('rocky', 1, 0.05);
    host.bars = { iron: 0.3, rock: 0.6, water: 0.05, gases: 0.03, carbon: 0.02 };
    const mass = host.mass!;
    expect(crashMoon(world, moon)).toBe('crash');
    expect(crashMoon(world, moon)).toBe('busy');
    // Hasta que llega, la luna sigue ahí (se dibuja en su viaje).
    advanceImpacts(world, rules, rules.planets.impacts.travelSeconds * 0.5);
    expect(world.moons).toContain(moon);
    advanceImpacts(world, rules, rules.planets.impacts.travelSeconds);
    expect(world.moons).not.toContain(moon);
    expect(moonsOf(world, host.id)).toHaveLength(0);
    expect(host.mass).toBeCloseTo(mass + 0.01);
    expect(host.moltenSince).toBe(world.year);
    const events = drainEvents(world);
    const impact = events.find((e) => e.type === 'planet_impact')!;
    expect(impact).toMatchObject({ outcome: 'moon_crash', level: 'medium', molten: true });
    expect(events.some((e) => e.type === 'moon_formed')).toBe(false);
    const crater0 = events.find((e) => e.type === 'moon_crater')!;
    expect(journalText(crater0, rules, world)).toMatch(
      new RegExp(
        `^Una luna cae sobre ${planetName(host)} y (deja un cráter|acaba con su vida compleja)$`,
      ),
    );
    const crater = host.history.find((h) => h.kind === 'meteor')!;
    expect(historyText(crater)).toContain('su luna');
    const hit = host.history.find((h) => h.kind === 'impact')!;
    expect(historyText(hit)).toBe('su luna cae sobre él');
  });

  it('contra un gigante no lo funde', () => {
    const { world, host, moon } = icy();
    crashMoon(world, moon);
    advanceImpacts(world, rules, rules.planets.impacts.travelSeconds * 1.1);
    expect(world.moons).not.toContain(moon);
    expect(host.moltenSince).toBeNull();
  });
});
