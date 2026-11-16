// Guerra nuclear: la autodestrucción de una civilización en la era del Átomo (sección 7 del GDD).
// Sus ciudades se convierten en cráteres (ediciones de la superficie, para siempre), el planeta
// queda radiactivo `life.falloutMy` millones de años y de su vida solo quedan los microbios. Si
// otra civilización vivía en el planeta, sobrevive y queda al mando, pero baja una etapa
// (`nuclear_survived`; historia `nuclear_survivor`).
// Mientras dure la radiación la vida no avanza, no aparece ni se puede sembrar o colonizar
// (life.ts, lifePowers.ts, expansion.ts, panspermia.ts). Nada aquí dibuja.
import type { Rules } from '../rules/config';
import { brushTiles } from '../rules/surface';
import { lifeLayer } from '../rules/surfaceLife';
import { stageAt } from '../rules/life';
import { civPlanets, findCiv, killCiv, planetCivIds, regressCiv, type Civ } from './civ';
import { planetName, rememberPlanet, type Planet } from './planets';
import { emit, findBody, type World } from './state';
import { planetSurface, surfaceLifeInput } from './surface';

/** Código de edición de un cráter (bioma de data/surface.json). */
export const CRATER = 'crater';

/** Las casillas de las ciudades de la civilización en el planeta, tal como se ven ahora. */
export function cityTiles(world: World, rules: Rules, p: Planet, civId: number): number[] {
  const host = findBody(world, p.hostId);
  if (!host || p.cls === 'giant') return [];
  const map = planetSurface(world, rules, p, host);
  const layer = lifeLayer(map, surfaceLifeInput(world, rules, p), rules.surface);
  return layer.cities.filter((c) => c.civId === civId).map((c) => c.tile);
}

/** Cráteres en tierra alrededor de cada ciudad. */
function bomb(world: World, rules: Rules, p: Planet, cities: readonly number[]): void {
  const host = findBody(world, p.hostId);
  if (!host || cities.length === 0) return;
  const map = planetSurface(world, rules, p, host);
  const edits = { ...(p.surface ?? {}) };
  for (const c of cities) {
    for (const k of brushTiles(c, rules.surface.craterRadius, map.cols, map.rows)) {
      if (map.rel[k]! >= 0) edits[k] = CRATER;
    }
  }
  p.surface = edits;
}

/** La civilización se autodestruye en una guerra nuclear. */
export function nuclearWar(world: World, rules: Rules, civ: Civ, cause = 'self_destruct'): void {
  const planets = civPlanets(world, civ);
  const hit = planets.map((p) => ({ p, cities: cityTiles(world, rules, p, civ.id) }));
  for (const { p, cities } of hit) {
    bomb(world, rules, p, cities);
    p.fallout = world.year + rules.life.falloutMy * 1e6;
    p.stableYears = 0;
    rememberPlanet(p, {
      year: world.year,
      kind: 'nuclear',
      value: cities.length,
      cause,
      who: civ.name,
    });
    const host = findBody(world, p.hostId);
    emit(world, {
      type: 'nuclear_war',
      id: p.id,
      hostId: p.hostId,
      planetId: p.id,
      planet: planetName(p),
      civId: civ.id,
      name: civ.name,
      cities: cities.length,
      x: host?.x,
      y: host?.y,
    });
  }
  killCiv(world, rules, civ, cause);
  // De la vida solo quedan los microbios, salvo donde vive otra civilización: esa sobrevive y
  // queda al mando, pero la guerra la hunde una etapa (una vez aunque viva en varios planetas).
  const survivors = new Map<Civ, Planet>();
  for (const { p } of hit) {
    if (!p.life) continue;
    const ids = planetCivIds(p);
    if (ids.length === 0) {
      p.life.stage = 0;
      p.life.stageYears = 0;
      continue;
    }
    const ruler = findCiv(world, ids[0]);
    if (ruler) {
      rememberPlanet(p, {
        year: world.year,
        kind: 'nuclear_survivor',
        value: ruler.name,
        from: civ.name,
      });
    }
    for (const id of ids) {
      const other = findCiv(world, id);
      if (other && !survivors.has(other)) survivors.set(other, p);
    }
  }
  for (const [other, p] of survivors) {
    const regressed = regressCiv(world, rules, other, 'nuclear');
    const host = findBody(world, p.hostId);
    emit(world, {
      type: 'nuclear_survived',
      civId: other.id,
      name: other.name,
      from: civ.name,
      planetId: p.id,
      planet: planetName(p),
      hostId: p.hostId,
      stage: stageAt(other.stage, rules)?.id,
      regressed,
      x: host?.x,
      y: host?.y,
    });
  }
}
