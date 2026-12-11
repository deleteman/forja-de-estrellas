// Maldecir: cancela las obras de la civilización (lo hecho se queda en el planeta).
import { civProjects } from './targets';
import type { GodHelp } from './types';

export const curseHelp: GodHelp = {
  power: 'curse',
  projects: civProjects,
  apply: () => ({ cancel: 'curse' }),
};
