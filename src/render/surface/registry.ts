// Las cosas que se ven en la superficie, en orden: lo que se mueve primero (es lo que se toca
// antes), luego lo construido y el terreno. La textura la pone la primera que diga que la casilla
// es suya; se dibujan todas, cada una en su capa.
import { birds } from './birds';
import { buildings } from './buildings';
import { cities } from './cities';
import { fauna } from './fauna';
import { fields } from './fields';
import { fish } from './fish';
import { forest } from './forest';
import { herds } from './herds';
import { launches } from './launches';
import { people } from './people';
import { ports } from './ports';
import { roads } from './roads';
import { shimmer } from './shimmer';
import { town } from './town';
import { townLights } from './townLights';
import type { SurfaceEntity } from './types';
import { volcano } from './volcano';
import { whales } from './whales';

export const SURFACE_ENTITIES: readonly SurfaceEntity[] = [
  people,
  fauna,
  ports,
  fish,
  whales,
  birds,
  herds,
  shimmer,
  volcano,
  town,
  roads,
  fields,
  forest,
  buildings,
  townLights,
  cities,
  launches,
];
