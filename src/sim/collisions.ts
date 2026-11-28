// Choques entre cuerpos (tabla de combos de la sección 3 del GDD). `resolveCollision` es pura:
// recibe dos cuerpos y devuelve qué queda, qué eventos ocurren y qué gas se expulsa.
import type { Rules } from '../rules/config';
import { gravityMass } from '../rules/physics';
import { lifetimeMy, remnantForMass, starTypeFor } from '../rules/stars';
import { displayName, isLiving, type Body } from './bodies';
import type { Ejection } from './ejecta';
import type { SimEvent } from './events';

export type NewEvent = Omit<SimEvent, 'year'>;

export interface Resolution {
  combo: string;
  /** Cuerpos que quedan en lugar de los dos que chocaron (pueden reutilizar sus ids). */
  survivors: Body[];
  events: NewEvent[];
  ejecta: Ejection[];
}

interface Combo {
  id: string;
  /** Devuelve la pareja en el orden que espera `resolve`, o null si no aplica. */
  match(a: Body, b: Body): [Body, Body] | null;
  resolve(a: Body, b: Body, rules: Rules): Resolution;
}

const is = (phase: Body['phase']) => (b: Body) => b.phase === phase;
const isBH = is('black_hole');
const isNS = is('neutron_star');
const isWD = is('white_dwarf');

function pair(a: Body, b: Body, pa: (x: Body) => boolean, pb: (x: Body) => boolean) {
  if (pa(a) && pb(b)) return [a, b] as [Body, Body];
  if (pa(b) && pb(a)) return [b, a] as [Body, Body];
  return null;
}

function sumComposition(a: Body, b: Body): number[] {
  const n = Math.max(a.composition.length, b.composition.length);
  return Array.from({ length: n }, (_, i) => (a.composition[i] ?? 0) + (b.composition[i] ?? 0));
}

/** Un cuerpo nuevo con la masa, el momento y la composición de los dos. */
function combine(keep: Body, other: Body, mass: number): Body {
  const total = keep.mass + other.mass;
  return {
    ...keep,
    mass,
    x: (keep.x * keep.mass + other.x * other.mass) / total,
    y: (keep.y * keep.mass + other.y * other.mass) / total,
    vx: (keep.vx * keep.mass + other.vx * other.mass) / total,
    vy: (keep.vy * keep.mass + other.vy * other.mass) / total,
    composition: sumComposition(keep, other),
    generation: Math.max(keep.generation, other.generation),
    name: keep.name || other.name,
  };
}

/** El cuerpo comido en un choque, para el chorro que cae en el que come. */
const eatenOf = (b: Body) => ({
  fromX: b.x,
  fromY: b.y,
  eatenMass: b.mass,
  eatenType: b.type,
  eatenPhase: b.phase,
});
const heavierFirst = (a: Body, b: Body): [Body, Body] => (a.mass >= b.mass ? [a, b] : [b, a]);

const names = (...bodies: Body[]) => bodies.map(displayName);

const COMBOS: Combo[] = [
  {
    id: 'black_hole_merge',
    match: (a, b) => pair(a, b, isBH, isBH),
    resolve(a, b, rules) {
      const [big, small] = heavierFirst(a, b);
      const mass = (a.mass + b.mass) * (1 - rules.collisions.blackHoleMergeLoss);
      const bh = { ...combine(big, small, mass), phase: 'black_hole' as const };
      return {
        combo: 'black_hole_merge',
        survivors: [bh],
        events: [{ type: 'black_hole_merge', id: bh.id, mass, x: bh.x, y: bh.y }],
        ejecta: [],
      };
    },
  },
  {
    id: 'kilonova',
    match: (a, b) => pair(a, b, isNS, isNS),
    resolve: (a, b, rules) => kilonova(a, b, rules, 'kilonova', 'ns_ns'),
  },
  {
    id: 'kilonova_weak',
    match: (a, b) => pair(a, b, isNS, isBH),
    resolve: (ns, bh, rules) => kilonova(ns, bh, rules, 'kilonova_weak', 'ns_bh'),
  },
  {
    id: 'supernova_ia',
    match: (a, b) => pair(a, b, isWD, isWD),
    resolve(a, b) {
      const mass = a.mass + b.mass;
      const x = (a.x * a.mass + b.x * b.mass) / mass;
      const y = (a.y * a.mass + b.y * b.mass) / mass;
      return {
        combo: 'supernova_ia',
        survivors: [],
        events: [{ type: 'supernova_ia', cause: 'merger', mass, names: names(a, b), x, y }],
        ejecta: [
          {
            factory: 'supernova_ia',
            x,
            y,
            mass,
            composition: sumComposition(a, b),
            generation: Math.max(a.generation, b.generation),
            names: names(a, b),
          },
        ],
      };
    },
  },
  {
    id: 'tidal_disruption',
    match: (a, b) => pair(a, b, isLiving, isBH),
    resolve: (star, bh) => tidalDisruption(star, bh),
  },
  {
    id: 'merge',
    match: (a, b) => pair(a, b, isLiving, isLiving),
    resolve(a, b, rules) {
      const [big, small] = heavierFirst(a, b);
      const mass = a.mass + b.mass;
      const merged = combine(big, small, mass);
      merged.type = starTypeFor(mass, rules);
      merged.phase = merged.type === 'brown_dwarf' ? 'brown_dwarf' : 'main_sequence';
      merged.phaseYears = 0;
      merged.phaseSeconds = 0;
      // Conserva la fracción de vida gastada, ponderada por masa.
      const spent = (s: Body) => Math.min(1, s.age / (lifetimeMy(s.mass, rules) * 1e6));
      const fraction = (spent(a) * a.mass + spent(b) * b.mass) / mass;
      merged.age = fraction * lifetimeMy(mass, rules) * 1e6;
      const fateChanged = remnantForMass(mass, rules) !== remnantForMass(big.mass, rules);
      return {
        combo: 'merge',
        survivors: [merged],
        events: [
          {
            type: 'merge',
            kind: 'stars',
            id: merged.id,
            mass,
            starType: merged.type,
            fromTypes: [a.type, b.type],
            // Dónde estaban las dos, para verlas juntarse (render/fx/starMerge.ts).
            parts: [a, b].map((s) => ({ x: s.x, y: s.y, mass: s.mass, starType: s.type })),
            fateChanged,
            remnant: remnantForMass(mass, rules),
            names: names(a, b),
            x: merged.x,
            y: merged.y,
          },
        ],
        ejecta: [],
      };
    },
  },
  {
    id: 'accretion',
    match: (a, b) => pair(a, b, isWD, isLiving),
    resolve(wd, star) {
      const fed = { ...combine(wd, star, wd.mass + star.mass), phase: 'white_dwarf' as const };
      return {
        combo: 'accretion',
        survivors: [fed],
        events: [
          {
            type: 'merge',
            kind: 'accretion',
            id: wd.id,
            mass: fed.mass,
            x: fed.x,
            y: fed.y,
            ...eatenOf(star),
          },
        ],
        ejecta: [],
      };
    },
  },
  {
    id: 'swallow',
    match: (a, b) => heavierFirst(a, b),
    resolve(big, small) {
      const eaten = combine(big, small, big.mass + small.mass);
      return {
        combo: 'swallow',
        survivors: [eaten],
        events: [
          {
            type: 'merge',
            kind: 'swallow',
            id: big.id,
            mass: eaten.mass,
            x: eaten.x,
            y: eaten.y,
            ...eatenOf(small),
          },
        ],
        ejecta: [],
      };
    },
  },
];

function kilonova(a: Body, b: Body, rules: Rules, factoryId: string, pairKind: string): Resolution {
  const total = a.mass + b.mass;
  const ejected = (pairKind === 'ns_ns' ? total : a.mass) * rules.collisions.kilonovaEjecta;
  const keep = b.phase === 'black_hole' ? b : heavierFirst(a, b)[0];
  const other = keep === a ? b : a;
  const bh = { ...combine(keep, other, total - ejected), phase: 'black_hole' as const };
  bh.phaseYears = 0;
  bh.phaseSeconds = 0;
  const events: NewEvent[] = [
    { type: 'kilonova', pair: pairKind, mass: total, names: names(a, b), x: bh.x, y: bh.y },
  ];
  if (pairKind === 'ns_ns') {
    events.push({
      type: 'star_phase',
      id: bh.id,
      phase: 'black_hole',
      cause: 'kilonova',
      mass: bh.mass,
      x: bh.x,
      y: bh.y,
    });
  }
  return {
    combo: factoryId,
    survivors: [bh],
    events,
    ejecta: [
      {
        factory: factoryId,
        x: bh.x,
        y: bh.y,
        mass: ejected,
        composition: sumComposition(a, b),
        generation: Math.max(a.generation, b.generation),
        names: names(a, b),
      },
    ],
  };
}

/** Una estrella viva pasa demasiado cerca de un agujero negro: se estira y se desgarra. */
export function tidalDisruption(star: Body, bh: Body): Resolution {
  return {
    combo: 'tidal_disruption',
    survivors: [{ ...bh }],
    events: [
      {
        type: 'star_died',
        id: star.id,
        cause: 'tidal_disruption',
        mass: star.mass,
        starType: star.type,
        name: displayName(star),
        x: star.x,
        y: star.y,
      },
      {
        type: 'tidal_disruption',
        id: star.id,
        mass: star.mass,
        name: displayName(star),
        blackHole: bh.id,
        x: bh.x,
        y: bh.y,
        // De dónde viene y qué era: el efecto la dibuja estirándose hacia el agujero.
        fromX: star.x,
        fromY: star.y,
        starType: star.type,
      },
    ],
    ejecta: [
      {
        factory: 'tidal_disruption',
        x: bh.x,
        y: bh.y,
        mass: star.mass,
        composition: star.composition,
        generation: star.generation,
        names: names(star),
      },
    ],
  };
}

/** Resuelve el choque de dos cuerpos con la primera fila de la tabla que encaje. */
export function resolveCollision(a: Body, b: Body, rules: Rules): Resolution {
  for (const combo of COMBOS) {
    const ordered = combo.match(a, b);
    if (ordered) return combo.resolve(ordered[0], ordered[1], rules);
  }
  throw new Error('Ningún combo encaja (no debería pasar: «swallow» encaja siempre)');
}

/** Distancia a la que un agujero negro desgarra una estrella viva (además de los radios). */
export function tidalRange(bh: Body, rules: Rules): number {
  return rules.collisions.tidalCells * Math.cbrt(Math.max(gravityMass(bh, rules), 1) / 10);
}
