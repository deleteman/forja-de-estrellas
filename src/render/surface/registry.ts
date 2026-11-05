// Las cosas que se ven en la superficie, en orden: lo que se mueve primero (es lo que se toca
// antes), luego lo construido y el terreno. La textura la pone la primera que diga que la casilla
// es suya; se dibujan todas, cada una en su capa.
import { cities } from './cities';
import { fields } from './fields';
import { fish } from './fish';
import { forest } from './forest';
import { herds } from './herds';
import { ports } from './ports';
import { roads } from './roads';
import { shimmer } from './shimmer';
import { town } from './town';
import type { SurfaceEntity } from './types';
import { volcano } from './volcano';

export const SURFACE_ENTITIES: readonly SurfaceEntity[] = [
  ports,
  fish,
  herds,
  shimmer,
  volcano,
  town,
  roads,
  fields,
  forest,
  cities,
];
