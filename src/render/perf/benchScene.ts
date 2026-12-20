// Escena de referencia para comparar los dos renders con lo mismo en pantalla (?bench=region o
// ?bench=system): con semilla fija, gas por todo el mapa con metalicidad que cambia de un lado a
// otro, unas cien estrellas de todas las masas y fases, una docena con planetas y una pareja ligada
// con los suyos (la que abre ?bench=system). No sustituye a la partida guardada: el juego no guarda
// mientras se usa.
import type { Rules } from '../../rules/config';
import { COMPOSITION_LENGTH } from '../../rules/groups';
import type { Phase } from '../../sim/bodies';
import { addComposition, cellKey } from '../../sim/gas';
import { formPlanets, planetsOf } from '../../sim/planets';
import { stageIndex } from '../../rules/life';
import { habitableZone } from '../../rules/planets';
import { createCiv } from '../../sim/civ';
import { startLife } from '../../sim/lifeState';
import { withWater } from '../../sim/surfaceEdit';
import { bindStars } from '../../sim/multiples';
import { addStar, createWorld, type World } from '../../sim/world';

export const BENCH_SEED = 20261106;
export const BENCH_STARS = 100;
/** Estrellas de la escena (además de la pareja) que reciben planetas. */
export const BENCH_WITH_PLANETS = 12;
/** Radio sin estrellas sueltas alrededor de la pareja central (celdas). */
export const BENCH_CLEAR_CELLS = 14;
/** Años que lleva la vida en el planeta de la escena (para que haya ciudades y campos). */
export const BENCH_LIFE_YEARS = 300e6;

/** Fases repartidas entre las estrellas de la escena (el resto, secuencia principal). */
const PHASE_MIX: ReadonlyArray<[Phase, number]> = [
  ['red_giant', 10],
  ['white_dwarf', 6],
  ['neutron_star', 4],
  ['black_hole', 2],
  ['iron_flash', 2],
  ['brown_dwarf', 6],
];

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Un punto al azar del mapa, lejos de la pareja central. */
function awayFromCenter(rnd: () => number, cols: number, rows: number): [number, number] {
  for (;;) {
    const x = 2 + rnd() * (cols - 4);
    const y = 2 + rnd() * (rows - 4);
    if (Math.hypot(x - cols / 2, y - rows / 2) >= BENCH_CLEAR_CELLS) return [x, y];
  }
}

export function buildBenchWorld(rules: Rules, seed = BENCH_SEED): World {
  const world = createWorld(rules, seed);
  const rnd = rng(seed);
  const { cols, rows } = world.gas;
  // Gas: nubes suaves; metal de 0 % a la izquierda a 6 % a la derecha.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const wave = Math.sin(x * 0.21) * Math.cos(y * 0.17) + Math.sin((x + y) * 0.09);
      const density = Math.max(0, 0.6 + 0.5 * wave) * (0.6 + 0.4 * rnd());
      if (density <= 0.01) continue;
      const metal = 0.06 * (x / cols);
      const comp = new Array<number>(COMPOSITION_LENGTH).fill(0);
      comp[0] = density * (1 - metal) * 0.75;
      comp[1] = density * (1 - metal) * 0.25;
      comp[2] = density * metal;
      addComposition(world.gas, cellKey(x, y), comp);
    }
  }
  const phases: Phase[] = [];
  for (const [phase, n] of PHASE_MIX) for (let i = 0; i < n; i++) phases.push(phase);
  for (let i = 0; i < BENCH_STARS; i++) {
    // Masas de 0,08 a 40 soles, repartidas en escala logarítmica.
    const mass = 0.08 * Math.pow(500, rnd());
    // Lejos de la pareja del centro, para que nada se la trague mientras se compara.
    const [x, y] = awayFromCenter(rnd, cols, rows);
    addStar(
      world,
      {
        mass,
        x,
        y,
        phase: phases[i] ?? 'main_sequence',
        composition: new Array<number>(COMPOSITION_LENGTH).fill(0),
      },
      rules,
    );
  }
  // Planetas en algunas estrellas vivas de masa parecida al Sol (gas con metal para formarlos).
  const metalRich = (): number[] => {
    const c = new Array<number>(COMPOSITION_LENGTH).fill(0);
    c[0] = 50;
    c[1] = 15;
    c[2] = 6;
    return c;
  };
  const suns = world.bodies.filter(
    (s) => s.phase === 'main_sequence' && s.mass > 0.5 && s.mass < 3,
  );
  for (const star of suns.slice(0, BENCH_WITH_PLANETS)) {
    star.composition = metalRich();
    formPlanets(world, rules, star, 3 + (star.id % 4));
  }
  // Una pareja ligada en el centro, para ver la línea y la órbita del sistema, con planetas que
  // giran alrededor de las dos.
  const a = addStar(
    world,
    { mass: 1.2, x: cols / 2, y: rows / 2, composition: metalRich() },
    rules,
  );
  const b = addStar(world, { mass: 0.8, x: cols / 2 + 1.5, y: rows / 2 }, rules);
  bindStars(world, rules, a, b);
  formPlanets(world, rules, a, 6);
  // Un planeta oceánico con una civilización industrial (el de ?bench=surface): costas, bosques,
  // ciudades con humo, puertos y barcos.
  const ocean = planetsOf(world, a.id)[0];
  if (ocean) {
    ocean.cls = 'rocky';
    ocean.type = 'ocean';
    ocean.heat = 0;
    // En medio de la zona templada de la pareja, con mares y continentes.
    const [inner, outer] = habitableZone(ocean.baseLuminosity, rules);
    ocean.distance = (inner + outer) / 2;
    ocean.bars = withWater({ iron: 0.1, rock: 0.4, water: 0, gases: 0.2, carbon: 0.18 }, 0.14);
    startLife(world, ocean, a);
    ocean.life!.stage = stageIndex('complex', rules);
    const civ = createCiv(world, rules, ocean, a);
    if (civ) civ.stage = stageIndex('industrial', rules);
    world.year += BENCH_LIFE_YEARS;
  }
  return world;
}

/** El planeta que abre ?bench=surface (el oceánico con civilización). */
export function benchSurfacePlanet(world: World, banded = false): number | null {
  const id = benchSystemStar(world);
  if (id === null) return null;
  // Con `banded`, el primer gigante de la escena (para ver sus bandas).
  if (banded) return world.planets.find((p) => p.cls === 'giant')?.id ?? null;
  return planetsOf(world, id)[0]?.id ?? null;
}

/** La estrella cuyo sistema abre ?bench=system: la mayor de la pareja central. */
export function benchSystemStar(world: World): number | null {
  const sys = world.systems[0];
  if (!sys) return null;
  const members = sys.members
    .map((m) => world.bodies.find((b) => b.id === m.id))
    .filter((b) => b !== undefined);
  members.sort((x, y) => y.mass - x.mass);
  return members[0]?.id ?? null;
}

export type BenchView = 'region' | 'system' | 'surface' | 'galactic' | 'towns' | 'lineage';

const BENCH_VIEWS: readonly BenchView[] = [
  'region',
  'system',
  'surface',
  'galactic',
  'towns',
  'lineage',
];

/** La escena pedida en la dirección (?bench=region, system, surface, galactic, towns o lineage), o null. */
export function benchFromUrl(search: string): BenchView | null {
  const v = new URLSearchParams(search).get('bench');
  return BENCH_VIEWS.find((b) => b === v) ?? null;
}
