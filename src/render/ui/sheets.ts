// Las fichas que se abren al tocar algo (estrella, nube de gas, planeta, sistema), cada una en su
// entrada de la tabla SHEETS: añadir una ficha es una entrada más, no otro caso en game.ts. Cada
// una dibuja la suya y devuelve false si lo que enseñaba ya no existe (y hay que cerrarla).
import type { Rules } from '../../rules/config';
import type { Body } from '../../sim/bodies';
import { lifeStatus } from '../../sim/life';
import { findPlanet, type Planet } from '../../sim/planets';
import { seedsIn } from '../../sim/seeds';
import { systemText } from '../../sim/starSystems';
import { findBody, type World } from '../../sim/state';
import { sceneOf } from '../surfaceScene';
import { galaxyText } from './galaxyText';
import { drawGasSheet, drawStarSheet } from './hud';
import { drawPlanetSheet } from './planetSheet';
import { drawSystemSheet } from './systemSheet';
import type { UiFrame } from './widgets';

export type Sheet =
  | { kind: 'star'; id: number }
  | { kind: 'gas'; cx: number; cy: number }
  | { kind: 'planet'; id: number }
  | { kind: 'system'; id: number };

/** Lo que las fichas necesitan del juego. */
export interface SheetEnv {
  ctx: CanvasRenderingContext2D;
  ui: UiFrame;
  world: World;
  rules: Rules;
  clock: number;
  /** Ya se está en la vista de sistema (la ficha de estrella no ofrece entrar). */
  inSystem: boolean;
  systemSheetView: { page: number };
  close(): void;
  nameStar(star: Body): void;
  openSystem(star: Body): void;
  namePlanet(planet: Planet): void;
  nameCiv(planet: Planet): void;
  openSurface(planet: Planet): void;
  /** Cierra la ficha de planeta y suelta el planeta elegido en la vista de sistema. */
  closePlanet(): void;
  /** Tocar una luna en la ficha de su planeta (solo en la vista de sistema): acercarse a ella. */
  focusMoon?(moon: Planet): void;
}

type Drawer<K extends Sheet['kind']> = (
  sheet: Extract<Sheet, { kind: K }>,
  env: SheetEnv,
) => boolean;

export const SHEETS: { [K in Sheet['kind']]: Drawer<K> } = {
  star(sheet, env) {
    const star = findBody(env.world, sheet.id);
    if (!star) return false;
    const actions = {
      onClose: () => env.close(),
      onName: () => env.nameStar(star),
      onSystem: env.inSystem ? undefined : () => env.openSystem(star),
    };
    const system = systemText(env.world, star);
    drawStarSheet(env.ctx, env.ui, star, env.rules, system, actions, galaxyText(env.world, star));
    return true;
  },
  gas(sheet, env) {
    const { cx, cy } = sheet;
    const seeded = seedsIn(env.world, cx + 0.5, cy + 0.5, 0.5);
    drawGasSheet(env.ctx, env.ui, env.world.gas, cx, cy, env.rules, () => env.close(), seeded);
    return true;
  },
  planet(sheet, env) {
    const { world, rules } = env;
    const planet = findPlanet(world, sheet.id);
    const host = planet ? findBody(world, planet.hostId) : undefined;
    if (!planet || !host) return false;
    drawPlanetSheet(
      env.ctx,
      env.ui,
      planet,
      host,
      rules,
      lifeStatus(world, rules, planet),
      sceneOf(world, rules, planet),
      env.clock,
      {
        onClose: () => env.closePlanet(),
        onName: () => env.namePlanet(planet),
        onNameCiv: () => env.nameCiv(planet),
        onSurface: () => env.openSurface(planet),
        onMoon: env.focusMoon && ((moon) => env.focusMoon!(moon)),
      },
      world,
    );
    return true;
  },
  system(sheet, env) {
    const host = findBody(env.world, sheet.id);
    if (!host) return false;
    drawSystemSheet(env.ctx, env.ui, env.world, env.rules, host, env.systemSheetView, () =>
      env.close(),
    );
    return true;
  },
};

/** Dibuja la ficha abierta; false si hay que cerrarla. */
export function drawSheet(sheet: Sheet, env: SheetEnv): boolean {
  return (SHEETS[sheet.kind] as Drawer<Sheet['kind']>)(sheet, env);
}
