// Tabla evento → efecto del mapa. Añadir un efecto es un módulo nuevo y una línea en EFFECTS.
import { flare } from './flare';
import { galactic } from './galactic';
import { gammaBurst } from './gammaBurst';
import { gravitationalWave } from './gravitationalWave';
import { hawking } from './hawking';
import { kilonova } from './kilonova';
import { nebula } from './nebula';
import { nova } from './nova';
import { planetImpact } from './planetImpact';
import { protoDisk } from './protoDisk';
import { runaway } from './runaway';
import { secession } from './secession';
import { starBorn } from './starBorn';
import { starErased } from './starErased';
import { starMerge } from './starMerge';
import { supernova } from './supernova';
import { systemBond } from './systemBond';
import { tidalDisruption } from './tidalDisruption';
import type { EffectModule } from './types';

export const EFFECTS: readonly EffectModule[] = [
  supernova,
  kilonova,
  nebula,
  gravitationalWave,
  flare,
  tidalDisruption,
  protoDisk,
  starErased,
  hawking,
  planetImpact,
  gammaBurst,
  starBorn,
  nova,
  systemBond,
  runaway,
  galactic,
  secession,
  starMerge,
];

/** Efecto de cada tipo de evento. Un evento con dos efectos es un error al cargar. */
export function effectTable(modules: readonly EffectModule[]): ReadonlyMap<string, EffectModule> {
  const table = new Map<string, EffectModule>();
  for (const m of modules) {
    for (const ev of m.events) {
      if (table.has(ev)) throw new Error(`El evento «${ev}» tiene dos efectos`);
      table.set(ev, m);
    }
  }
  return table;
}

export const EFFECT_TABLE = effectTable(EFFECTS);
