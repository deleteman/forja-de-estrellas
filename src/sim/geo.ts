// Puente de la vista geopolítica (rules/geo.ts): las fuentes de influencia salen del estado (los
// sistemas de cada civilización, sus planetas y su población). No se guarda nada.
import type { Rules } from '../rules/config';
import { influenceRadius, systemStrength, type GeoSource } from '../rules/geo';
import { civPlanets } from './civ';
import { populationOf } from './population';
import { findBody, type World } from './state';

/** Una fuente con la estrella de la que sale (para seguirla si se mueve). */
export interface GeoSystem extends GeoSource {
  starId: number;
}

/** Cada sistema de cada civilización, con su fuerza y su radio. */
export function geoSources(world: World, rules: Rules): GeoSystem[] {
  const out: GeoSystem[] = [];
  for (const civ of world.civs) {
    const planets = civPlanets(world, civ);
    for (const starId of civ.systems) {
      const star = findBody(world, starId);
      if (!star) continue;
      const here = planets.filter((p) => p.hostId === starId);
      let people = 0;
      for (const p of here) people += populationOf(world, rules, p).byCiv[civ.id] ?? 0;
      const strength = systemStrength(people, here.length, rules);
      out.push({
        civId: civ.id,
        starId,
        x: star.x,
        y: star.y,
        strength,
        radius: influenceRadius(strength, civ.stage, rules),
      });
    }
  }
  return out;
}
