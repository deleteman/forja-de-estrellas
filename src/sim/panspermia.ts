// Panspermia (extra de la fase 4): la vida viaja de un planeta a otro. De forma natural, un planeta
// con vida puede sembrar al planeta habitable más cercano; y un cometa lanzado a un planeta de un
// sistema donde ya hay vida puede llevar microbios. En los dos casos, `life_started` con origen
// `panspermia` y `fromId`. Hipótesis real: rocas de Marte han llegado a la Tierra.
import type { Rules } from '../rules/config';
import { lifeConditions } from '../rules/life';
import type { Body } from './bodies';
import type { SimEvent } from './events';
import { lifeFacts, startLife } from './lifeState';
import { inFallout, type Planet } from './planets';
import { nextRandom } from './rng';
import { findBody, type World } from './state';

/** ¿Podrían vivir microbios aquí? (todo menos el tiempo de estabilidad). */
export function couldHostLife(world: World, rules: Rules, p: Planet, host: Body): boolean {
  if (p.life || inFallout(world, p)) return false;
  const c = lifeConditions(lifeFacts(world, rules, p, host), rules);
  return c.habitable && c.water && c.chnops && c.quietStar;
}

/**
 * Cada comprobación: cada planeta con vida puede sembrar el planeta habitable más cercano a
 * panspermia.reachCells o menos (de su sistema, a distancia 0, o de otro). Solo se tiran los
 * dados si hay a quién sembrar.
 */
export function spreadLife(world: World, rules: Rules, years: number): void {
  const pan = rules.life.panspermia;
  const chance = Math.min(1, pan.chancePerMy * (years / 1e6));
  if (chance <= 0 || rules.laws.lifeEase <= 0) return;
  const sources = world.planets.filter((p) => p.life);
  if (sources.length === 0) return;
  // Los que podrían recibir vida, mirados una vez por comprobación y en el orden de world.planets
  // (el mismo desempate de antes). Sembrar uno solo cambia su `life`, que se vuelve a mirar abajo.
  const hosts: Array<{ p: Planet; host: Body }> = [];
  for (const p of world.planets) {
    const host = findBody(world, p.hostId);
    if (host && couldHostLife(world, rules, p, host)) hosts.push({ p, host });
  }
  if (hosts.length === 0) return;
  for (const from of sources) {
    const origin = findBody(world, from.hostId);
    if (!origin) continue;
    let best: { p: Planet; host: Body; d: number } | null = null;
    for (const { p, host } of hosts) {
      if (p === from || p.life) continue;
      const d = Math.hypot(host.x - origin.x, host.y - origin.y);
      if (d > pan.reachCells || (best && d >= best.d)) continue;
      best = { p, host, d };
    }
    if (best && nextRandom(world.rng) < chance) {
      startLife(world, best.p, best.host, 'panspermia', from.id);
    }
  }
}

/** Reacción a un `comet_hit`: el cometa puede traer microbios de un planeta vivo del sistema. */
export function cometCarries(world: World, rules: Rules, e: SimEvent): void {
  const to = world.planets.find((p) => p.id === e.id);
  const host = to ? findBody(world, to.hostId) : undefined;
  if (!to || !host || !couldHostLife(world, rules, to, host)) return;
  const from = world.planets.find((p) => p.hostId === to.hostId && p !== to && p.life);
  if (!from) return;
  if (nextRandom(world.rng) < rules.life.panspermia.cometChance) {
    startLife(world, to, host, 'panspermia', from.id);
  }
}
