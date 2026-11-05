// Lo que pasa entre las dos estrellas de la pareja central de un sistema (sección de estrellas
// múltiples del GDD), como tabla de reglas: gana la primera que encaja con la pareja. Una regla
// nueva es una entrada más en PAIR_RULES. Además, la supernova de una estrella del sistema puede
// lanzar a su compañera como estrella fugitiva (se entera leyendo el diario, como la vida).
import type { Rules } from '../rules/config';
import { inspiralSeparation, inspiralYearsLeft, transferAmount } from '../rules/multiples';
import { feedWhiteDwarf } from './accretion';
import { displayName, isLiving, isRemnant, type Body } from './bodies';
import { resolveCollision } from './collisions';
import type { SimEvent } from './events';
import { applyResolution } from './interactions';
import { captureStars, cleanSystems, leaveSystem } from './multiples';
import { nextRandom } from './rng';
import { retype } from './star';
import { emit, findBody, type World } from './state';
import { coreOf, partnerOf, systemOf, type StarSystem } from './starSystems';

interface PairContext {
  world: World;
  rules: Rules;
  sys: StarSystem;
  years: number;
}

interface PairRule {
  id: string;
  /** La pareja en el orden que espera `update`, o null si la regla no aplica. */
  match(a: Body, b: Body, ctx: PairContext): [Body, Body] | null;
  update(a: Body, b: Body, ctx: PairContext): void;
}

const isWD = (b: Body) => b.phase === 'white_dwarf';
const isCompact = (b: Body) => isRemnant(b);

/** ¿Pasa gas de `donor` a `receiver`? Una gigante roja suelta sus capas; una enana blanca
 * se lo roba a cualquier estrella viva cercana. */
export function feeds(donor: Body, receiver: Body): boolean {
  if (!isLiving(donor)) return false;
  return donor.phase === 'red_giant' || isWD(receiver);
}

/**
 * Si la pareja central (a `sepAU`) se está pasando gas ahora: [donante, receptora]. null si no
 * (lejos, o ninguna es gigante roja ni enana blanca).
 */
export function gasFlow(a: Body, b: Body, sepAU: number, rules: Rules): [Body, Body] | null {
  if (sepAU > rules.multiples.transferAU) return null;
  if (feeds(a, b)) return [a, b];
  if (feeds(b, a)) return [b, a];
  return null;
}

const PAIR_RULES: PairRule[] = [
  {
    id: 'mass_transfer',
    match: (a, b, { sys, rules }) => gasFlow(a, b, coreOf(sys)[0]!.sepAU, rules),
    update(donor, receiver, { world, rules, sys, years }) {
      const amount = transferAmount(years, donor.mass, rules);
      if (amount <= 0) return;
      sys.donorId = donor.id;
      donor.mass -= amount;
      receiver.mass += amount;
      // Lo robado calienta a la enana blanca (sus novas las lleva la pareja, más abajo).
      feedWhiteDwarf(receiver, amount, rules, false);
      retype(donor, rules);
      retype(receiver, rules);
      if (!sys.transferring) {
        sys.transferring = true;
        emit(world, {
          type: 'mass_transfer',
          id: receiver.id,
          donor: donor.id,
          receiverPhase: receiver.phase,
          names: [displayName(donor), displayName(receiver)],
          x: receiver.x,
          y: receiver.y,
        });
      }
      if (!isWD(receiver)) return;
      // La enana blanca acumula hidrógeno y de vez en cuando lo quema de golpe: una nova.
      sys.novaYears += years;
      if (sys.novaYears < rules.multiples.novaEveryMy * 1e6) return;
      sys.novaYears = 0;
      sys.novas++;
      emit(world, {
        type: 'nova',
        id: receiver.id,
        count: sys.novas,
        alone: false,
        radiusAU: rules.remnants.nova.radiusAU,
        name: displayName(receiver),
        x: receiver.x,
        y: receiver.y,
      });
    },
  },
  {
    id: 'inspiral',
    match: (a, b) => (isCompact(a) && isCompact(b) ? [a, b] : null),
    update(a, b, { world, rules, sys, years }) {
      const core = coreOf(sys);
      const sep = inspiralSeparation(core[0]!.sepAU, years, rules);
      for (const m of core) m.sepAU = sep;
      if (!sys.inspiral) {
        sys.inspiral = true;
        emit(world, {
          type: 'inspiral',
          id: sys.id,
          yearsLeft: inspiralYearsLeft(sep, rules),
          phases: [a.phase, b.phase],
          names: [displayName(a), displayName(b)],
          x: sys.x,
          y: sys.y,
        });
      }
      if (sep > rules.multiples.mergeAU) return;
      // Llegan a tocarse: el choque de siempre (kilonova, supernova Ia, agujeros que se funden).
      const r = resolveCollision(a, b, rules);
      emit(world, {
        type: 'binary_merged',
        id: sys.id,
        combo: r.combo,
        names: [displayName(a), displayName(b)],
        x: sys.x,
        y: sys.y,
      });
      applyResolution(world, rules, a, b, r);
    },
  },
];

/** Aplica la primera regla que encaja con la pareja central de cada sistema. */
function updatePairs(world: World, rules: Rules, years: number): void {
  for (const sys of [...world.systems]) {
    const core = coreOf(sys);
    if (core.length !== 2) continue;
    const a = findBody(world, core[0]!.id);
    const b = findBody(world, core[1]!.id);
    if (!a || !b) continue;
    const ctx: PairContext = { world, rules, sys, years };
    const rule = PAIR_RULES.map((r) => ({ r, pair: r.match(a, b, ctx) })).find((x) => x.pair);
    if (!rule || rule.r.id !== 'mass_transfer') {
      sys.transferring = false;
      sys.donorId = undefined;
    }
    if (!rule) continue;
    rule.r.update(rule.pair![0], rule.pair![1], ctx);
  }
}

/**
 * Supernova de una estrella del sistema: pierde de golpe casi toda su masa y, con unbindChance,
 * suelta a su compañera, que sale disparada (`runaway_star`). Si la que explota está por fuera,
 * es ella la que se va.
 */
function supernovaInSystem(world: World, rules: Rules, e: SimEvent): void {
  const star = findBody(world, Number(e.id));
  const sys = star ? systemOf(world, star) : undefined;
  if (!star || !sys) return;
  if (nextRandom(world.rng) >= rules.multiples.unbindChance) return;
  const me = sys.members.find((m) => m.id === star.id);
  const runaway = me?.level === 0 ? (partnerOf(world, sys, star.id) ?? star) : star;
  const dx = runaway.x - star.x || nextRandom(world.rng) - 0.5;
  const dy = runaway.y - star.y || nextRandom(world.rng) - 0.5;
  const len = Math.hypot(dx, dy) || 1;
  leaveSystem(world, rules, runaway);
  const speed = rules.multiples.runawaySpeed;
  runaway.vx = (dx / len) * speed;
  runaway.vy = (dy / len) * speed;
  emit(world, {
    type: 'runaway_star',
    id: runaway.id,
    from: star.id,
    name: displayName(runaway),
    x: runaway.x,
    y: runaway.y,
  });
}

/** Lee los eventos nuevos del diario que importan a los sistemas. */
function readJournal(world: World, rules: Rules): void {
  const fresh: SimEvent[] = [];
  for (let i = world.journal.length - 1; i >= 0; i--) {
    const e = world.journal[i]!;
    if (typeof e.seq !== 'number' || e.seq <= world.systemSeq) break;
    fresh.push(e);
  }
  if (fresh.length === 0) return;
  world.systemSeq = fresh[0]!.seq as number;
  for (const e of fresh.reverse()) {
    if (e.type === 'supernova') supernovaInSystem(world, rules, e);
  }
}

/** Cada paso: limpia, atiende las supernovas, aplica las reglas de pareja y busca capturas. */
export function updateMultiples(world: World, rules: Rules, years: number): void {
  cleanSystems(world, rules);
  readJournal(world, rules);
  updatePairs(world, rules, years);
  cleanSystems(world, rules);
  captureStars(world, rules);
}
