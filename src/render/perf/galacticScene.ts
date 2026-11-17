// Escena de prueba de una civilización galáctica (?bench=galactic): para probar el freno, la
// secesión, las guerras y el rendimiento sin jugar horas desde cero. Mapa de 512 × 512 con unas
// doscientas estrellas parecidas al Sol en el centro, cada una con planetas; una galáctica en el centro que ya
// domina GALACTIC_SYSTEMS sistemas; rivales interestelares en las esquinas y algo de vida propia.
// Se arma con las funciones de la simulación (addStar, formPlanets, createCiv, colonize). Como
// las demás escenas ?bench, el juego ni lee ni guarda la partida mientras se usa.
import type { Rules } from '../../rules/config';
import { COMPOSITION_LENGTH } from '../../rules/groups';
import { ELEMENTS } from '../../rules/elements';
import { stageIndex } from '../../rules/life';
import { habitableZone } from '../../rules/planets';
import type { Body } from '../../sim/bodies';
import { createCiv, type Civ } from '../../sim/civ';
import { colonize } from '../../sim/expansion';
import { startLife } from '../../sim/lifeState';
import { formPlanets, reclassify, type Planet } from '../../sim/planets';
import { addStar, createWorld, drainEvents, type World } from '../../sim/state';

export const GALACTIC_SEED = 20261117;
/**
 * Separación de la rejilla en la que se reparten las estrellas (celdas): más que el alcance de la
 * gravedad (physics.gravityRange + gravityFade, por la masa), para que no se junten y se fundan.
 */
export const GALACTIC_SPACING = 16;
/** Cuánto se mueve cada estrella de su punto de la rejilla (fracción de la separación). */
export const GALACTIC_JITTER = 0.25;
/** Lado de la zona con estrellas, en el centro del mapa de 512 × 512 (celdas). */
export const GALACTIC_AREA = 240;
/** Sistemas que ya tiene la galáctica (por encima de `secession.minSystems`). */
export const GALACTIC_SYSTEMS = 40;
/** Rivales interestelares y sistemas de cada uno. */
export const RIVALS = 3;
export const RIVAL_SYSTEMS = 6;
/** Años que lleva el universo (para que haya historia y las estrellas sean adultas). */
export const GALACTIC_YEARS = 4e9;

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Gas con metal y elementos para que los planetas tengan de todo. */
function metalRich(): number[] {
  const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
  c[0] = 50;
  c[1] = 15;
  c[2] = 6;
  c[3] = 2;
  c[4] = 2;
  return c;
}

/** Hace del primer planeta del sistema un rocoso templado con agua (donde vivir). */
function makeTemperate(world: World, rules: Rules, star: Body, p: Planet): void {
  p.cls = 'rocky';
  const [inner, outer] = habitableZone(p.baseLuminosity, rules);
  p.distance = (inner + outer) / 2;
  p.bars = { iron: 0.2, rock: 0.4, water: 0.3, gases: 0.05, carbon: 0.05 };
  reclassify(world, rules, p, star);
}

/** Todos los elementos en el planeta y descubiertos: que nada frene a la civilización. */
function giveElements(world: World, p: Planet): void {
  for (const el of ELEMENTS) {
    if (!p.elements.includes(el.z)) p.elements.push(el.z);
    world.discovered[el.z] ??= { year: world.year, factory: 'bigbang', names: [] };
  }
}

/** Funda una civilización en la etapa `stage` en el planeta templado de `star`. */
function found(world: World, rules: Rules, star: Body, stage: number): Civ | null {
  const p = world.planets.find((q) => q.hostId === star.id);
  if (!p) return null;
  giveElements(world, p);
  startLife(world, p, star);
  p.life!.stage = stageIndex(rules.life.civFrom, rules) - 1;
  const civ = createCiv(world, rules, p, star);
  if (!civ) return null;
  civ.stage = stage;
  p.life!.stage = stage;
  return civ;
}

/** Los `n` sistemas libres más cercanos a `from`, colonizados por `civ`. */
function spread(world: World, civ: Civ, from: Body, stars: Body[], n: number): void {
  const free = stars
    .filter((s) => s !== from && !world.civs.some((c) => c.systems.includes(s.id)))
    .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  for (const s of free.slice(0, n)) {
    const p = world.planets.find((q) => q.hostId === s.id && !q.life);
    if (p) colonize(world, civ, p, s, 'system');
  }
}

export function buildGalacticWorld(rules: Rules, seed = GALACTIC_SEED): World {
  const world = createWorld(rules, seed, { cols: 512, rows: 512 });
  world.year = GALACTIC_YEARS;
  const rnd = rng(seed);
  const { cols, rows } = world.gas;
  const stars: Body[] = [];
  const g = GALACTIC_SPACING;
  const x0 = (cols - GALACTIC_AREA) / 2;
  const y0 = (rows - GALACTIC_AREA) / 2;
  for (let y = y0 + g / 2; y < y0 + GALACTIC_AREA; y += g) {
    for (let x = x0 + g / 2; x < x0 + GALACTIC_AREA; x += g) {
      // Un hueco de vez en cuando y cada estrella movida un poco, para que no parezca una rejilla.
      if (rnd() < 0.12) continue;
      const star = addStar(
        world,
        {
          mass: 0.8 + rnd() * 0.5,
          x: x + (rnd() - 0.5) * g * GALACTIC_JITTER,
          y: y + (rnd() - 0.5) * g * GALACTIC_JITTER,
          composition: metalRich(),
        },
        rules,
      );
      const planets = formPlanets(world, rules, star, 2 + Math.floor(rnd() * 3));
      if (planets[0]) makeTemperate(world, rules, star, planets[0]);
      stars.push(star);
    }
  }
  const dist = (s: Body, x: number, y: number) => Math.hypot(s.x - x, s.y - y);
  const nearest = (x: number, y: number) =>
    [...stars].sort((a, b) => dist(a, x, y) - dist(b, x, y))[0]!;

  // La galáctica, en el centro, con sus sistemas alrededor.
  const capital = nearest(cols / 2, rows / 2);
  const empire = found(world, rules, capital, stageIndex('galactic', rules));
  if (empire) spread(world, empire, capital, stars, GALACTIC_SYSTEMS - 1);

  // Rivales interestelares en las esquinas, que pueden llegar a galácticas.
  const corners: Array<[number, number]> = [
    [x0, y0],
    [x0 + GALACTIC_AREA, y0],
    [x0, y0 + GALACTIC_AREA],
    [x0 + GALACTIC_AREA, y0 + GALACTIC_AREA],
  ];
  for (const [x, y] of corners.slice(0, RIVALS)) {
    const home = nearest(x, y);
    const rival = found(world, rules, home, stageIndex('interstellar', rules));
    if (rival) spread(world, rival, home, stars, RIVAL_SYSTEMS - 1);
  }

  // Vida propia (microbios) en algunos de los sistemas libres.
  for (const s of stars) {
    if (world.civs.some((c) => c.systems.includes(s.id)) || rnd() > 0.15) continue;
    const p = world.planets.find((q) => q.hostId === s.id);
    if (!p || p.life) continue;
    startLife(world, p, s);
  }
  // Lo de armar la escena no va al diario ni da avisos.
  drainEvents(world);
  world.journal.length = 0;
  return world;
}

/** La estrella natal de la galáctica (donde se centra la cámara al abrir la escena). */
export function galacticCapital(world: World): Body | undefined {
  const civ = world.civs[0];
  const home = civ && world.planets.find((p) => p.id === civ.homeId);
  return home ? world.bodies.find((b) => b.id === home.hostId) : undefined;
}
