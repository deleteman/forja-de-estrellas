// Terraformación por las civilizaciones (anexo 1 § 4). Una civilización Espacial con alguna colonia
// elige, `startAfterMy` M años después de llegar a la etapa, el mundo de sus sistemas al que menos
// pasos le faltan para ser habitable y lo arregla paso a paso (terraformSteps/: temperatura, agua,
// aire, suelo), cada uno con las mismas funciones que los poderes del dios. Se pausa si baja de
// etapa, se cancela si la estrella cambia de fase o el clima se dispara, pierde lo avanzado del paso
// si le alcanza una supernova y, al acabar, el mundo es suyo de pleno derecho (cúpulas → ciudades)
// y lleva su bandera. Números en data/terraform.json; reglas puras en rules/terraform.ts.
// Nada aquí dibuja: publica `terraform_*` y apunta la historia del planeta.
import type { Rules } from '../rules/config';
import { stageIndex } from '../rules/life';
import { moonTakesBase } from '../rules/moons';
import { hashSeed, seededRandom } from '../rules/names';
import {
  endsHabitable,
  onlyWhenFull,
  projectSlots,
  startAfterYears,
  TERRAFORM,
  terraformPace,
  tooHotToTerraform,
} from '../rules/terraform';
import { catastropheFor } from './catastrophes';
import { displayName, isAliveStar, type Body } from './bodies';
import { civPlanets, findCiv, planetCivIds, type Civ } from './civ';
import type { SimEvent } from './events';
import { colonizable, colonize, war } from './expansion';
import { colonizableMoon, placeBase } from './moonColonies';
import {
  findPlanet,
  inFallout,
  planetClimate,
  planetFacts,
  planetName,
  rememberPlanet,
  type Planet,
} from './planets';
import { emit, findBody, type World } from './state';
import { endingFor, loseColony } from './terraformGod/endings';
import { missingSteps, stepById, TERRAFORM_STEPS } from './terraformSteps/registry';
import type { StepContext, StepId } from './terraformSteps/types';

/** Una obra en curso. El avance se deriva del planeta; aquí solo lo que no se puede recalcular. */
export interface TerraformProject {
  civId: number;
  planetId: number;
  /** Estrella y fase al empezar: si cambia de fase, se cancela. */
  hostId: number;
  hostPhase: string;
  /** Pasos que hacían falta al empezar, en orden (para «paso 2 de 4»). */
  plan: StepId[];
  /** Paso en curso, unidades que tenía al empezarlo, años que dura cada una y años de la actual. */
  step: StepId;
  stepUnits: number;
  unitYears: number;
  years: number;
  startYear: number;
  /** Su civilización bajó de etapa: no avanza hasta que vuelva. */
  paused?: boolean;
  /** Paso que el dios ya bendijo (una vez por paso; se olvida al empezar otro). */
  blessed?: StepId;
}

const WAR_SALT = 0x7e44a;

// ——— Consultas (también para la ficha) ———

export function projectOn(world: World, planetId: number): TerraformProject | undefined {
  return world.terraforms.find((t) => t.planetId === planetId);
}

export function projectContext(
  world: World,
  rules: Rules,
  t: TerraformProject,
): StepContext | null {
  const planet = findPlanet(world, t.planetId);
  const host = findBody(world, t.hostId);
  const civ = findCiv(world, t.civId);
  if (!planet || !host || !civ) return null;
  return { world, rules, planet, host, civ };
}

export interface TerraformProgress {
  /** Paso en curso, del 1 al total. */
  index: number;
  of: number;
  label: string;
  /** Parte hecha del paso en curso (0..1). */
  share: number;
  paused: boolean;
  /** Elemento que falta en el sistema para seguir (paso del suelo), o null. */
  stuck: number | null;
}

/** «Terraformando: paso 2 de 4, 40 %» sale de aquí. */
export function terraformProgress(
  world: World,
  rules: Rules,
  t: TerraformProject,
): TerraformProgress | null {
  const c = projectContext(world, rules, t);
  const step = stepById(t.step);
  if (!c || !step) return null;
  const left = step.units(c);
  const done = Math.max(0, t.stepUnits - left) + (t.unitYears > 0 ? t.years / t.unitYears : 0);
  return {
    index: Math.max(0, t.plan.indexOf(t.step)) + 1,
    of: t.plan.length,
    label: step.label,
    share: t.stepUnits > 0 ? Math.min(1, done / t.stepUnits) : 1,
    paused: t.paused === true,
    stuck: step.stuck?.(c) ?? null,
  };
}

// ——— Elegir candidato ———

/** ¿Puede esta civilización tocar la vida que hay en él? */
function lifeAllows(p: Planet, civ: Civ, rules: Rules): boolean {
  const life = p.life;
  if (!life) return true;
  if (p.moon?.base && p.moon.base.civId !== civ.id) return false;
  // Su propia colonia, y nadie más en el planeta.
  if (life.civId !== null) {
    return (
      life.civId === civ.id &&
      life.origin === 'colony' &&
      planetCivIds(p).every((id) => id === civ.id)
    );
  }
  // Vida propia: microbios sí (los conserva); más allá, solo bajo el hielo (sale a la superficie).
  if (moonTakesBase(p.type)) return true;
  return life.stage < stageIndex(TERRAFORM.nativeLimit, rules);
}

/** ¿Vale como candidato para `civ` (sin mirar si otra ya lo terraforma)? */
export function canTerraform(world: World, rules: Rules, civ: Civ, p: Planet, host: Body): boolean {
  if (p.cls === 'giant' || !isAliveStar(host) || !civ.systems.includes(host.id)) return false;
  if (p.moon?.base && p.moon.base.civId !== civ.id) return false;
  if (!lifeAllows(p, civ, rules) || inFallout(world, p)) return false;
  if (tooHotToTerraform(planetClimate(p, host, rules).tempK)) return false;
  if (p.greenhouse || p.frozenSince !== undefined) return false;
  const c: StepContext = { world, rules, planet: p, host, civ };
  if (missingSteps(c).length === 0) return false;
  // El suelo tiene que poder acabarse con lo que hay en el sistema.
  if (TERRAFORM_STEPS.some((s) => s.stuck?.(c) != null)) return false;
  return endsHabitable(planetFacts(p, host, rules), rules);
}

export interface Pick {
  planet: Planet;
  host: Body;
}

/**
 * El mundo de sus sistemas al que menos pasos le faltan (empate: el más cercano a su estrella, luego
 * el id). `taken`: los que otra civilización ya terraforma (y quién).
 */
export function pickCandidate(
  world: World,
  rules: Rules,
  civ: Civ,
): { pick: Pick | null; blockedBy: Array<{ civId: number; hostId: number }> } {
  const taken = new Map(world.terraforms.map((t) => [t.planetId, t.civId]));
  let best: Pick | null = null;
  let bestSteps = Infinity;
  const blockedBy: Array<{ civId: number; hostId: number }> = [];
  for (const starId of civ.systems) {
    const host = findBody(world, starId);
    if (!host) continue;
    for (const list of [world.planets, world.moons]) {
      for (const p of list) {
        if (p.hostId !== starId) continue;
        // Ya lo terraforma otra (ella ya comprobó que vale): se lo ha quitado.
        const owner = taken.get(p.id);
        if (owner !== undefined) {
          if (owner !== civ.id) blockedBy.push({ civId: owner, hostId: starId });
          continue;
        }
        if (!canTerraform(world, rules, civ, p, host)) continue;
        const n = missingSteps({ world, rules, planet: p, host, civ }).length;
        const better =
          n < bestSteps ||
          (n === bestSteps &&
            best !== null &&
            (p.distance < best.planet.distance ||
              (p.distance === best.planet.distance && p.id < best.planet.id)));
        if (better) {
          best = { planet: p, host };
          bestSteps = n;
        }
      }
    }
  }
  return { pick: best, blockedBy };
}

// ——— Empezar ———

export function terraformEventBase(
  world: World,
  t: TerraformProject,
  civ: Civ | undefined,
  p: Planet | undefined,
) {
  const host = findBody(world, t.hostId);
  return {
    civId: t.civId,
    civ: civ?.name,
    planetId: t.planetId,
    planet: p ? planetName(p) : undefined,
    moon: p?.moon !== undefined,
    starId: t.hostId,
    star: host ? displayName(host) : undefined,
    x: host?.x,
    y: host?.y,
  };
}

/** ¿Le queda dónde poner una colonia normal en sus sistemas? */
function hasRoom(world: World, rules: Rules, civ: Civ): boolean {
  const mine = new Set(civ.systems);
  return (
    world.planets.some((p) => mine.has(p.hostId) && colonizable(world, p, rules)) ||
    world.moons.some((m) => mine.has(m.hostId) && colonizableMoon(world, m, rules))
  );
}

function wantsProject(world: World, rules: Rules, civ: Civ): boolean {
  const slots = projectSlots(civ.stage, civ.systems.length, rules);
  if (slots === 0) return false;
  if (world.terraforms.filter((t) => t.civId === civ.id).length >= slots) return false;
  // Desde la etapa de entrada, espera; las de después ya esperaron.
  if (
    civ.stage === stageIndex(TERRAFORM.from, rules) &&
    civ.stageYears < startAfterYears(civ.personality)
  ) {
    return false;
  }
  // Con alguna colonia (o base).
  const colonies =
    civPlanets(world, civ).length > 1 || world.moons.some((m) => m.moon?.base?.civId === civ.id);
  if (!colonies) return false;
  return !(onlyWhenFull(civ.personality) && hasRoom(world, rules, civ));
}

/** Empieza una obra: pone la colonia (o la base) si no había y lo apunta. */
export function startProject(world: World, rules: Rules, civ: Civ, pick: Pick): TerraformProject {
  const { planet: p, host } = pick;
  if (!p.life && moonTakesBase(p.type)) {
    if (!p.moon?.base) placeBase(world, civ, p);
  } else if (!p.life) {
    colonize(world, civ, p, host, 'planet');
  }
  const c: StepContext = { world, rules, planet: p, host, civ };
  const plan = missingSteps(c);
  const t: TerraformProject = {
    civId: civ.id,
    planetId: p.id,
    hostId: host.id,
    hostPhase: host.phase,
    plan,
    step: plan[0]!,
    stepUnits: 0,
    unitYears: 0,
    years: 0,
    startYear: world.year,
  };
  beginStep(t, c);
  world.terraforms.push(t);
  rememberPlanet(p, {
    year: world.year,
    kind: 'terraform',
    from: 'started',
    who: civ.name,
    value: plan.length,
  });
  emit(world, { type: 'terraform_started', ...terraformEventBase(world, t, civ, p), steps: plan });
  return t;
}

function beginStep(t: TerraformProject, c: StepContext): void {
  const step = stepById(t.step)!;
  t.stepUnits = step.units(c);
  t.unitYears = step.unitMy(c) * 1e6 * terraformPace(c.civ.personality);
  t.years = 0;
  delete t.blessed;
}

function tryStart(world: World, rules: Rules, civ: Civ): void {
  if (!wantsProject(world, rules, civ)) return;
  const { pick, blockedBy } = pickCandidate(world, rules, civ);
  if (pick) {
    startProject(world, rules, civ, pick);
    return;
  }
  // Sin otro candidato, el que le quitó una vecina es motivo de guerra (si no son aliadas).
  const rival = blockedBy.find((b) => !civ.allies.includes(b.civId));
  const other = rival ? findCiv(world, rival.civId) : undefined;
  if (!rival || !other) return;
  const roll = seededRandom(
    hashSeed(world.mapSeed, civ.id, other.id, Math.floor(world.year / 1e6), WAR_SALT),
  )();
  war(world, rules, civ, other, rival.hostId, 'neighbors', undefined, {
    roll,
    reason: 'terraform',
  });
}

// ——— Avanzar, pausar, cancelar, acabar ———

export function failProject(world: World, t: TerraformProject, cause: string): void {
  world.terraforms = world.terraforms.filter((x) => x !== t);
  const p = findPlanet(world, t.planetId);
  const civ = findCiv(world, t.civId);
  const stepsDone = Math.max(0, t.plan.indexOf(t.step));
  if (p)
    rememberPlanet(p, {
      year: world.year,
      kind: 'terraform',
      from: 'failed',
      cause,
      who: civ?.name,
    });
  emit(world, {
    type: 'terraform_failed',
    ...terraformEventBase(world, t, civ, p),
    cause,
    stepsDone,
    abandoned: stepsDone > 0,
  });
}

function finishProject(world: World, t: TerraformProject, c: StepContext): void {
  world.terraforms = world.terraforms.filter((x) => x !== t);
  const { planet: p, civ } = c;
  p.terraformedBy = civ.id;
  // Las cúpulas pasan a ciudades: el planeta ya es suyo de pleno derecho (y su vida queda si se va).
  if (p.life && p.life.civId === civ.id && p.life.origin === 'colony')
    p.life.origin = 'terraformed';
  rememberPlanet(p, {
    year: world.year,
    kind: 'terraform',
    from: 'done',
    who: civ.name,
    value: p.type,
  });
  emit(world, {
    type: 'terraform_done',
    ...terraformEventBase(world, t, civ, p),
    planetType: p.type,
    years: world.year - t.startYear,
    // Mundos que le quedan terraformados por ella, este incluido (Jardineros).
    byCiv: [...world.planets, ...world.moons].filter((q) => q.terraformedBy === civ.id).length,
  });
}

/** La obra sigue con quien manda ahora en el planeta, si puede; si no, se abandona. */
function checkOwner(world: World, rules: Rules, t: TerraformProject): boolean {
  const civ = findCiv(world, t.civId);
  if (civ && civ.systems.includes(t.hostId)) return true;
  const p = findPlanet(world, t.planetId);
  const heir = findCiv(world, p?.life?.civId ?? p?.moon?.base?.civId);
  if (p && heir && heir !== civ && projectSlots(heir.stage, heir.systems.length, rules) > 0) {
    t.civId = heir.id;
    rememberPlanet(p, { year: world.year, kind: 'terraform', from: 'taken', who: heir.name });
    return true;
  }
  failProject(world, t, civ ? 'lost' : 'abandoned');
  return false;
}

function advance(world: World, rules: Rules, t: TerraformProject, years: number): void {
  if (!checkOwner(world, rules, t)) return;
  const planet = findPlanet(world, t.planetId);
  const host = findBody(world, t.hostId);
  if (!planet || planet.hostId !== t.hostId) return failProject(world, t, 'lost');
  if (!host || !isAliveStar(host) || host.phase !== t.hostPhase)
    return failProject(world, t, 'star_phase');
  if (planet.greenhouse || planet.frozenSince !== undefined)
    return failProject(world, t, 'climate');
  const civ = findCiv(world, t.civId)!;
  const enough = civ.stage >= stageIndex(TERRAFORM.from, rules);
  if (!enough) {
    if (!t.paused) {
      t.paused = true;
      rememberPlanet(planet, {
        year: world.year,
        kind: 'terraform',
        from: 'paused',
        who: civ.name,
      });
      emit(world, { type: 'terraform_paused', ...terraformEventBase(world, t, civ, planet) });
    }
    return;
  }
  if (t.paused) {
    t.paused = false;
    rememberPlanet(planet, { year: world.year, kind: 'terraform', from: 'resumed', who: civ.name });
  }
  const c: StepContext = { world, rules, planet, host, civ };
  if (missingSteps(c).length === 0) return finishProject(world, t, c);
  // El paso en curso lo acabó otro (el dios, un cometa...): cuenta como hecho.
  if (stepById(t.step)!.units(c) === 0) stepDone(world, t, c);
  else moveOn(t, c);
  const step = stepById(t.step)!;
  if (step.stuck?.(c) != null) return;
  t.years += years;
  while (t.unitYears > 0 && t.years >= t.unitYears) {
    t.years -= t.unitYears;
    step.apply(c);
    if (step.units(c) === 0) {
      stepDone(world, t, c);
      break;
    }
    if (step.stuck?.(c) != null) break;
  }
  if (missingSteps(c).length === 0) finishProject(world, t, c);
}

/** El paso en curso pasa a ser el primero que falta (uno nuevo o uno de antes que se deshizo). */
function moveOn(t: TerraformProject, c: StepContext): void {
  const next = missingSteps(c)[0];
  if (next === undefined || next === t.step) return;
  t.step = next;
  if (!t.plan.includes(t.step)) {
    t.plan = TERRAFORM_STEPS.map((s) => s.id).filter((id) => t.plan.includes(id) || id === t.step);
  }
  beginStep(t, c);
}

/** El paso en curso está hecho: se apunta y la obra pasa al siguiente. */
function stepDone(world: World, t: TerraformProject, c: StepContext): void {
  const step = stepById(t.step)!;
  t.years = 0;
  rememberPlanet(c.planet, {
    year: world.year,
    kind: 'terraform',
    from: 'step',
    value: step.label,
    who: c.civ.name,
  });
  emit(world, {
    type: 'terraform_step',
    ...terraformEventBase(world, t, c.civ, c.planet),
    step: t.step,
    label: step.label,
    index: t.plan.indexOf(t.step) + 1,
    of: t.plan.length,
  });
  moveOn(t, c);
}

/**
 * Tras una ayuda del dios (terraformGod/): si el paso en curso ya está hecho, cuenta como hecho
 * (historia y `terraform_step`) y la obra sigue con el siguiente; si no falta nada, se acaba.
 */
export function syncProject(world: World, rules: Rules, t: TerraformProject): void {
  if (!world.terraforms.includes(t)) return;
  const c = projectContext(world, rules, t);
  if (!c) return;
  if (stepById(t.step)!.units(c) === 0) stepDone(world, t, c);
  if (missingSteps(c).length === 0) finishProject(world, t, c);
}

/**
 * Lo que llega por el diario: supernovas (y lo de `loseStepOn`), que hacen perder lo avanzado del
 * paso, y los finales del dios (terraformGod/endings.ts), que acaban con la obra y la colonia.
 */
function readJournal(world: World, rules: Rules): void {
  const fresh: SimEvent[] = [];
  for (let i = world.journal.length - 1; i >= 0; i--) {
    const e = world.journal[i]!;
    if (typeof e.seq !== 'number' || e.seq <= world.terraformSeq) break;
    fresh.push(e);
  }
  if (fresh.length === 0) return;
  world.terraformSeq = fresh[0]!.seq as number;
  if (world.terraforms.length === 0) return;
  for (const e of fresh.reverse()) {
    for (const t of [...world.terraforms]) {
      const end = endingFor(e, t.planetId);
      if (!end) continue;
      const p = findPlanet(world, t.planetId);
      if (p) loseColony(world, rules, p, t.civId, end.cause);
      failProject(world, t, end.cause);
    }
    setback(world, rules, e);
  }
}

function setback(world: World, rules: Rules, e: SimEvent): void {
  const cat = catastropheFor(e, rules);
  if (!cat || !TERRAFORM.loseStepOn.includes(cat.id)) return;
  for (const t of world.terraforms) {
    const p = findPlanet(world, t.planetId);
    const host = findBody(world, t.hostId);
    if (!p || !host || !cat.reaches(e, p, host, rules)) continue;
    t.years = 0;
    const civ = findCiv(world, t.civId);
    rememberPlanet(p, {
      year: world.year,
      kind: 'terraform',
      from: 'setback',
      cause: cat.id,
      who: civ?.name,
    });
    emit(world, {
      type: 'terraform_setback',
      ...terraformEventBase(world, t, civ, p),
      cause: cat.id,
      step: t.step,
    });
  }
}

/** Cada comprobación de la vida (tras la expansión). */
export function updateTerraform(world: World, rules: Rules, years: number): void {
  readJournal(world, rules);
  for (const t of [...world.terraforms]) {
    if (world.terraforms.includes(t)) advance(world, rules, t, years);
  }
  for (const civ of [...world.civs]) {
    if (world.civs.includes(civ)) tryStart(world, rules, civ);
  }
}
