// A qué obras llega un poder del dios según dónde toca.
import { projectOn, type TerraformProject } from '../terraform';
import type { Planet } from '../planets';
import type { World } from '../state';
import { civIdOf } from './types';

/** Bendecir y Maldecir tocan a la civilización: todas sus obras (y la del planeta tocado). */
export function civProjects(world: World, planet: Planet): TerraformProject[] {
  const civId = civIdOf(planet);
  const here = projectOn(world, planet.id);
  return world.terraforms.filter((t) => t === here || (civId !== null && t.civId === civId));
}

/** Los demás, solo la obra del planeta tocado. */
export function planetProjects(world: World, planet: Planet): TerraformProject[] {
  const t = projectOn(world, planet.id);
  return t ? [t] : [];
}
