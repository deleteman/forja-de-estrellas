// Clima de los planetas en la simulación (fase 9, anexo 1 § 3). Lee el diario por `seq` para los
// sucesos que lo mueven (entrar en Industrial, un volcán, un impacto: `pulses` de climate.json) y,
// cada `evaluateMy` millones de años, deja que la etapa de su civilización lo mueva, quita los
// desvíos que acabaron y apunta cada umbral cruzado en la historia (`climate`) y en el diario
// (`climate_changed`). Reglas puras en rules/climate.ts. Nada aquí dibuja.
import {
  CLIMATE,
  activeOffsets,
  addOffset,
  heldClimateLevel,
  crossedThresholds,
  driftClimate,
  driverFor,
  pushTrend,
  thresholdEffects,
  type ClimateData,
  type ClimatePulseRule,
} from '../rules/climate';
import type { Rules } from '../rules/config';
import { stageAt } from '../rules/life';
import { findCiv } from './civ';
import { isSheltered } from './climateEndings/common';
import { CLIMATE_ENDINGS } from './climateEndings/registry';
import { shiftCoasts } from './climateSea';
import { checkFlashMelt } from './natural/flashMelt';
import { NATURAL_DISASTERS } from './natural/registry';
import type { Body } from './bodies';
import type { SimEvent } from './events';
import {
  findPlanet,
  planetName,
  reclassify,
  rememberPlanet,
  thresholdClimateC,
  type Planet,
} from './planets';
import { emit, findBody, type World } from './state';

function matches(rule: ClimatePulseRule, e: SimEvent): boolean {
  if (e.type !== rule.event) return false;
  return Object.entries(rule.where ?? {}).every(([k, v]) => e[k] === v);
}

/** Un suceso que mueve el clima de su planeta (el `id` del evento). */
export function applyPulse(world: World, p: Planet, rule: ClimatePulseRule): void {
  if (rule.trendC) p.climate = pushTrend(p.climate ?? 0, rule.trendC, rule.cap);
  if (rule.deltaC && rule.durationMy) {
    const until = world.year + rule.durationMy * 1e6;
    p.climateOffsets = addOffset(
      p.climateOffsets ?? [],
      rule.key ?? rule.event,
      rule.deltaC,
      until,
    );
  }
}

/** Los sucesos nuevos del diario que mueven el clima. */
function readPulses(world: World, data: ClimateData): void {
  const fresh: SimEvent[] = [];
  for (let i = world.journal.length - 1; i >= 0; i--) {
    const e = world.journal[i]!;
    if (typeof e.seq !== 'number' || e.seq <= world.climateSeq) break;
    fresh.push(e);
  }
  if (fresh.length === 0) return;
  world.climateSeq = fresh[0]!.seq as number;
  for (const e of fresh.reverse()) {
    for (const rule of data.pulses) {
      if (!matches(rule, e)) continue;
      const p = typeof e.id === 'number' ? findPlanet(world, e.id) : undefined;
      if (p) applyPulse(world, p, rule);
    }
  }
}

/** La etapa de la civilización que manda en el planeta (null: sin civilización). */
function stageOf(world: World, rules: Rules, p: Planet): string | null {
  const civ = p.life?.civId != null ? findCiv(world, p.life.civId) : undefined;
  return civ ? (stageAt(civ.stage, rules)?.id ?? null) : null;
}

/**
 * Quién movió el clima en un cruce de umbral (`cause` de `climate_changed`): `god` si viene de un
 * poder; `civ` si lo lleva la etapa de su civilización (Industrial calienta, Electrónica enfría);
 * si no, `nature` (volcanes, impactos, desvíos que acaban).
 */
export type ClimateCause = 'god' | 'civ' | 'nature';

/**
 * Mueve el clima del planeta `years` años y apunta los umbrales cruzados. Devuelve los umbrales
 * cruzados (también para las pruebas). `cause` = 'god' cuando lo llama un poder.
 */
export function evaluateClimate(
  world: World,
  rules: Rules,
  p: Planet,
  years: number,
  data = CLIMATE,
  cause?: ClimateCause,
): { at: number; up: boolean }[] {
  const stage = stageOf(world, rules, p);
  if (!p.climate && !p.climateOffsets?.length && !p.climateLevel && !p.heat && stage === null) {
    return [];
  }
  const driver = driverFor(stage, rules, data);
  // En el invernadero descontrolado el clima lo lleva su final, no la etapa.
  if (!p.greenhouse) p.climate = driftClimate(p.climate ?? 0, driver, years);
  const offsets = activeOffsets(p.climateOffsets ?? [], world.year);
  p.climateOffsets = offsets.length ? offsets : undefined;
  const now = thresholdClimateC(p);
  const before = p.climateLevel ?? 0;
  p.climateLevel = heldClimateLevel(before, now, data);
  const crossed = crossedThresholds(before, p.climateLevel, data);
  // El umbral más caliente desde que salió de 0 (logro A tiempo: volver a 0 sin pasar de +2).
  const peak = Math.max(p.climatePeak ?? before, p.climateLevel, 0);
  p.climatePeak = p.climateLevel > 0 ? peak : undefined;
  const why: ClimateCause = cause ?? (driver.from !== null ? 'civ' : 'nature');
  if (crossed.length > 0 || p.climateSince === undefined) p.climateSince = world.year;
  const host = findBody(world, p.hostId);
  for (const c of crossed) {
    rememberPlanet(p, {
      year: world.year,
      kind: 'climate',
      value: c.at,
      from: c.up ? 'up' : 'down',
    });
    emit(world, {
      type: 'climate_changed',
      id: p.id,
      hostId: p.hostId,
      at: c.at,
      up: c.up,
      climate: Math.round(now * 10) / 10,
      effects: c.up ? thresholdEffects(c.at, data) : [],
      hasCiv: stage !== null,
      stage,
      cause: why,
      peak,
      planet: planetName(p),
      x: host?.x,
      y: host?.y,
    });
  }
  if (host && crossed.length > 0) checkFlashMelt(world, rules, p, host, before, crossed);
  if (host && crossed.length > 0) shiftCoasts(world, rules, p, host, before, p.climateLevel, data);
  if (host) runEndings(world, rules, p, host, data);
  if (host) reclassify(world, rules, p, host, 'climate');
  return crossed;
}

/** Los finales del clima (sim/climateEndings/): extinción, invernadero y bola de nieve. */
function runEndings(world: World, rules: Rules, p: Planet, host: Body, data: ClimateData): void {
  const sheltered = isSheltered(world, rules, p);
  for (const ending of CLIMATE_ENDINGS) {
    const own = data.endings?.[ending.id];
    if (own) ending.update({ world, rules, p, host, data: own, sheltered });
  }
}

/**
 * En cada comprobación de la vida: los sucesos nuevos y, cada `evaluateMy` millones de años, el
 * clima de cada planeta.
 */
export function updateClimate(world: World, rules: Rules, years: number, data = CLIMATE): void {
  readPulses(world, data);
  world.climateClock += years;
  if (world.climateClock < data.evaluateMy * 1e6) return;
  const dt = world.climateClock;
  world.climateClock = 0;
  for (const p of [...world.planets]) {
    evaluateClimate(world, rules, p, dt, data);
    const host = findBody(world, p.hostId);
    if (!host || !world.planets.includes(p)) continue;
    for (const d of NATURAL_DISASTERS) d.update({ world, rules, p, host, years: dt });
  }
}
