// Sembrar vida sobre el mundo que se terraforma: si ya tiene agua y temperatura (el paso en curso es
// el aire), sus microbios hacen el aire de golpe (lo mismo que la obra: airStep).
import { stepById } from '../terraformSteps/registry';
import { planetProjects } from './targets';
import type { GodHelp } from './types';

export const seedLifeHelp: GodHelp = {
  power: 'seed_life',
  projects: planetProjects,
  apply: (c) => {
    if (c.project.step !== 'air') return null;
    stepById('air')!.apply(c);
    return 'air';
  },
};
