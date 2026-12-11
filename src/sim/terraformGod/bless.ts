// Bendecir: el paso en curso tarda la mitad de lo que le quedaba (`god.blessShare`), una vez por paso.
import { blessedTiming } from '../../rules/terraform';
import { civProjects } from './targets';
import type { GodHelp } from './types';

export const blessHelp: GodHelp = {
  power: 'bless',
  projects: civProjects,
  apply: ({ project: t }) => {
    if (t.blessed === t.step) return null;
    Object.assign(t, blessedTiming(t.years, t.unitYears));
    t.blessed = t.step;
    return 'halved';
  },
};
