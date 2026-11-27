// Tabla de finales del clima. Un final nuevo es un archivo en esta carpeta, su entrada en
// data/climate.json `endings` y una línea aquí. El orden es el de evaluación.
import { extinctionEnding } from './extinction';
import { runawayEnding } from './runaway';
import { snowballEnding } from './snowball';
import type { ClimateEnding } from './types';

export const CLIMATE_ENDINGS: readonly ClimateEnding[] = [
  runawayEnding,
  extinctionEnding,
  snowballEnding,
];
