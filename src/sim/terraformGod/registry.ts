// La tabla de lo que hace cada poder del dios a una obra de terraformación en curso, y el punto
// por el que pasan los poderes: `helpTerraform` mira qué obras le sirven, hace el efecto del propio
// poder (`effect`), lo apunta (historia `terraform` con from `helped`, evento `terraform_helped`) y
// pone la obra al día (un paso hecho cuenta como hecho). Lo que acaba con una obra por el diario
// (Al agujero, Empujar fuera, choques) está en endings.ts.
import type { Rules } from '../../rules/config';
import { rememberPlanet, type Planet } from '../planets';
import { emit, type World } from '../state';
import {
  failProject,
  projectContext,
  syncProject,
  terraformEventBase,
  type TerraformProject,
} from '../terraform';
import { asteroidHelp, cometHelp } from './bolides';
import { blessHelp } from './bless';
import { curseHelp } from './curse';
import { coolHelp, warmHelp } from './heat';
import { seedLifeHelp } from './seedLife';
import { stepById } from '../terraformSteps/registry';
import type { GodHelp, HelpEffect } from './types';

export const GOD_HELPS: readonly GodHelp[] = [
  blessHelp,
  curseHelp,
  warmHelp,
  coolHelp,
  cometHelp,
  asteroidHelp,
  seedLifeHelp,
];

export interface HelpOptions {
  /** Elemento del asteroide. */
  z?: number;
  /** Lo que hace el poder por su cuenta; `helped`: alguna obra ya recibió la ayuda. */
  effect?: (helped: boolean) => void;
}

interface Done {
  t: TerraformProject;
  effect: HelpEffect;
}

/**
 * Un poder del dios cae sobre `planet`. Devuelve lo que les hizo a las obras: sus ayudas y
 * `cancelled` por cada una que canceló (vacío si no tocó ninguna).
 */
export function helpTerraform(
  world: World,
  rules: Rules,
  planet: Planet,
  power: string,
  opts: HelpOptions = {},
): Array<HelpEffect | 'cancelled'> {
  const help = GOD_HELPS.find((h) => h.power === power);
  const done: Done[] = [];
  let cancelled = 0;
  for (const t of help ? help.projects(world, planet) : []) {
    const c = projectContext(world, rules, t);
    if (!c) continue;
    const r = help!.apply({ ...c, project: t, ...(opts.z !== undefined ? { z: opts.z } : {}) });
    if (r === null) continue;
    if (typeof r === 'object') {
      failProject(world, t, r.cancel);
      cancelled++;
    } else done.push({ t, effect: r });
  }
  opts.effect?.(done.length > 0);
  for (const { t, effect } of done) record(world, rules, t, power, effect);
  return [...done.map((d) => d.effect), ...Array<'cancelled'>(cancelled).fill('cancelled')];
}

function record(
  world: World,
  rules: Rules,
  t: TerraformProject,
  power: string,
  effect: HelpEffect,
): void {
  const c = projectContext(world, rules, t);
  if (!c) return;
  rememberPlanet(c.planet, {
    year: world.year,
    kind: 'terraform',
    from: 'helped',
    value: effect,
    who: c.civ.name,
  });
  emit(world, {
    type: 'terraform_helped',
    ...terraformEventBase(world, t, c.civ, c.planet),
    power,
    effect,
    step: t.step,
    // Con esto el paso en curso queda hecho (Manos a la obra).
    completes: stepById(t.step)!.units(c) === 0,
  });
  syncProject(world, rules, t);
}
