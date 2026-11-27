// Tabla de tipos de efecto del clima. Un efecto nuevo con un tipo que ya existe es solo una
// entrada en data/climate.json; un tipo nuevo es un archivo en kinds/ y una línea aquí.
import { biomeKind } from './kinds/biome';
import { capsKind } from './kinds/caps';
import { coastKind } from './kinds/coast';
import { harvestKind } from './kinds/harvest';
import { populationKind } from './kinds/population';
import { seaKind } from './kinds/sea';
import type { EffectKind } from './types';

export const CLIMATE_EFFECT_KINDS: Readonly<Record<string, EffectKind>> = Object.fromEntries(
  [capsKind, seaKind, biomeKind, coastKind, harvestKind, populationKind].map((k) => [k.id, k]),
);
