// Deshielo brusco: al cruzar `flashMelt.at` (+2 °C) hacia arriba con casquetes de más de
// `capsShare` del mapa, el mar no sube poco a poco sino de golpe (`flash_melt`; la marea rápida
// es cosa del render). La subida del mar y las ciudades hundidas son las de siempre
// (climateSea.ts). Se mide con el mapa de antes de cruzar.
import { CLIMATE } from '../../rules/climate';
import type { Rules } from '../../rules/config';
import { DISASTERS, isFlashMelt } from '../../rules/naturalDisasters';
import { SURFACE, biomeIndex, type SurfaceMap } from '../../rules/surface';
import type { Body } from '../bodies';
import { planetName, rememberPlanet, type Planet } from '../planets';
import { emit, type World } from '../state';
import { planetSurface } from '../surface';

/** Parte del mapa cubierta de casquete (hielo en tierra o en el mar). */
export function capsShareOf(map: SurfaceMap): number {
  if (map.banded || map.biome.length === 0) return 0;
  const caps = CLIMATE.surface.caps;
  const land = biomeIndex(caps.land, SURFACE.biomes);
  const sea = biomeIndex(caps.sea, SURFACE.biomes);
  let n = 0;
  for (const b of map.biome) if (b === land || b === sea) n++;
  return n / map.biome.length;
}

/** Tras cruzar umbrales: ¿fue un deshielo brusco? Lo apunta y lo publica. */
export function checkFlashMelt(
  world: World,
  rules: Rules,
  p: Planet,
  host: Body,
  before: number,
  crossed: readonly { at: number; up: boolean }[],
): boolean {
  if (p.cls === 'giant') return false;
  if (!crossed.some((c) => c.up && c.at === DISASTERS.flashMelt.at)) return false;
  const share = capsShareOf(planetSurface(world, rules, p, host, before));
  if (!isFlashMelt(DISASTERS.flashMelt.at, share)) return false;
  rememberPlanet(p, { year: world.year, kind: 'flash_melt', value: Math.round(share * 100) });
  emit(world, {
    type: 'flash_melt',
    id: p.id,
    hostId: p.hostId,
    caps: Math.round(share * 100),
    planet: planetName(p),
    x: host.x,
    y: host.y,
  });
  return true;
}
