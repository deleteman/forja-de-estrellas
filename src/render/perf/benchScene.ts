// Escena de referencia para comparar los dos renders con lo mismo en pantalla (?bench=region):
// con semilla fija, gas por todo el mapa con metalicidad que cambia de un lado a otro, unas cien
// estrellas de todas las masas y fases, y una pareja ligada. No sustituye a la partida guardada:
// el juego no guarda mientras se usa.
import type { Rules } from '../../rules/config';
import { COMPOSITION_LENGTH } from '../../rules/groups';
import type { Phase } from '../../sim/bodies';
import { addComposition } from '../../sim/gas';
import { bindStars } from '../../sim/multiples';
import { addStar, createWorld, type World } from '../../sim/world';

export const BENCH_SEED = 20261106;
export const BENCH_STARS = 100;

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
      addComposition(world.gas, y * cols + x, comp);
    }
  }
  const phases: Phase[] = [];
  for (const [phase, n] of PHASE_MIX) for (let i = 0; i < n; i++) phases.push(phase);
  for (let i = 0; i < BENCH_STARS; i++) {
    // Masas de 0,08 a 40 soles, repartidas en escala logarítmica.
    const mass = 0.08 * Math.pow(500, rnd());
    addStar(
      world,
      {
        mass,
        x: 2 + rnd() * (cols - 4),
        y: 2 + rnd() * (rows - 4),
        phase: phases[i] ?? 'main_sequence',
        composition: new Array<number>(COMPOSITION_LENGTH).fill(0),
      },
      rules,
    );
  }
  // Una pareja ligada en el centro, para ver la línea y la órbita del sistema.
  const a = addStar(world, { mass: 1.2, x: cols / 2, y: rows / 2 }, rules);
  const b = addStar(world, { mass: 0.8, x: cols / 2 + 1.5, y: rows / 2 }, rules);
  bindStars(world, rules, a, b);
  return world;
}

/** La escena pedida en la dirección (?bench=region), o null. */
export function benchFromUrl(search: string): 'region' | null {
  return new URLSearchParams(search).get('bench') === 'region' ? 'region' : null;
}
