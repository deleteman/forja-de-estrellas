// Cambiar las leyes del universo en caliente (sección 9 del GDD). Las reglas puras ya leen
// `rules.laws`; aquí se apunta el cambio en el mundo y se pone al día lo que depende de él.
import type { Rules } from '../rules/config';
import { ELEMENTS } from '../rules/elements';
import { clampLaw, initialSources, type SliderLaw, type SwitchLaw } from '../rules/laws';
import { isLiving } from './bodies';
import { retype } from './star';
import { emit, type World } from './state';

/** Leyes que cambian el tipo de las estrellas que ya brillan. */
const RETYPE_LAWS: readonly string[] = ['gravity', 'fusion'];
/** Fases que se reclasifican al cambiar esas leyes (una gigante roja sigue su camino). */
const RETYPE_PHASES: readonly string[] = ['main_sequence', 'brown_dwarf'];

/**
 * Mueve un deslizador. `rules.laws` tiene que ser el mismo objeto que `world.laws` (en el juego
 * lo es: sus reglas salen de withLaws), así el cambio llega a toda la simulación.
 * Devuelve el valor que quedó (ajustado a su rango y paso), o null si no cambió nada.
 */
export function setSliderLaw(
  world: World,
  rules: Rules,
  id: SliderLaw,
  value: number,
): number | null {
  const next = clampLaw(id, value, rules);
  const before = world.laws[id];
  if (next === before) return null;
  world.laws[id] = next;
  world.lawSince[id] = world.year;
  emit(world, { type: 'law_changed', law: id, value: next, from: before });
  afterLawChange(world, rules, id);
  return next;
}

/** Enciende o apaga un interruptor. Devuelve su nuevo valor. */
export function toggleSwitchLaw(world: World, id: SwitchLaw): boolean {
  const next = !world.laws[id];
  world.laws[id] = next;
  if (id === 'chaos') world.chaosYears = 0;
  world.lawSince[id] = world.year;
  emit(world, { type: 'law_changed', law: id, value: next, from: !next });
  return next;
}

function afterLawChange(world: World, rules: Rules, id: string): void {
  if (RETYPE_LAWS.includes(id)) {
    for (const b of world.bodies) {
      if (isLiving(b) && RETYPE_PHASES.includes(b.phase)) retype(b, rules);
    }
  }
  if (id === 'initialMetallicity') discoverInitialElements(world, rules);
}

/**
 * Con metalicidad inicial, el gas de partida ya trae elementos: los de cada origen a partir de su
 * umbral (`gas.neighborhoodSources`) se dan por existentes, como el hidrógeno («estaba desde el
 * principio»). Se llama al crear la partida y al subir la ley; bajarla no los borra.
 */
export function discoverInitialElements(world: World, rules: Rules): number[] {
  const sources = initialSources(rules);
  const fresh: number[] = [];
  for (const el of ELEMENTS) {
    if (!sources.includes(el.source) || world.discovered[el.z]) continue;
    world.discovered[el.z] = { year: world.year, factory: 'bigbang', names: [] };
    emit(world, {
      type: 'element_discovered',
      z: el.z,
      symbol: el.symbol,
      name: el.name,
      factory: 'bigbang',
      names: [],
    });
    fresh.push(el.z);
  }
  return fresh;
}
