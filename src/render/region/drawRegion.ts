// La vista de región (el mapa), capa por capa, dibujada con un Painter: la misma función para el
// Canvas 2D y para Pixi. El orden es el de siempre: fondo, gas, velo geopolítico, grilla, civilizaciones, estrellas,
// sistemas múltiples, planetas, errantes, efímeros y efectos.
import type { Rules } from '../../rules/config';
import type { Body } from '../../sim/bodies';
import type { World } from '../../sim/world';
import type { Background } from '../background';
import type { Camera } from '../camera';
import { drawCivs } from '../civLayer';
import type { Effects } from '../fx/Effects';
import type { GeoOverlay } from '../geoLayer';
import type { GridOverlay } from '../gridLayer';
import type { Painter } from '../painter';
import { drawEphemerals, drawRegionPlanets, drawRogues } from '../planetLayer';
import { drawStars } from '../starLayer';
import { drawSystems } from '../systemLayer';

/** Lo que tiene estado propio en la región y vive en el juego (lo comparten los dos renders). */
export interface RegionLayers {
  background: Background;
  grid: GridOverlay;
  effects: Effects;
  /** Vista geopolítica (render/geoLayer.ts). */
  geo?: GeoOverlay;
}

export interface RegionDraw {
  world: World;
  rules: Rules;
  camera: Camera;
  /** Segundos de reloj real. */
  clock: number;
  /** Reloj de las órbitas (se para en pausa). */
  orbitClock: number;
  /** La estrella elegida: la grilla solo enseña sus rangos. */
  selected?: Body;
  layers: RegionLayers;
}

export function drawRegion(p: Painter, f: RegionDraw): void {
  const { world, rules, camera, clock, layers } = f;
  layers.background.draw(p, camera, clock);
  p.gas(world.gas, camera);
  layers.geo?.draw(p, camera, world, rules, clock, layers.grid.open && layers.grid.geoOn);
  layers.grid.draw(p, camera, world, rules, f.selected);
  drawCivs(p, camera, world, rules, clock);
  // La estrella que sale de un choque la dibuja su efecto mientras dura (fx/starMerge.ts).
  const hidden = layers.effects.hidden;
  const bodies = hidden.size ? world.bodies.filter((b) => !hidden.has(b.id)) : world.bodies;
  drawStars(p, camera, bodies, rules, clock);
  drawSystems(p, camera, world, rules, clock);
  drawRegionPlanets(p, camera, world, rules, f.orbitClock);
  drawRogues(p, camera, world, rules);
  drawEphemerals(p, camera, world, rules, clock);
  layers.effects.draw(p, camera);
}
