// Lo que el juego conecta a la pantalla de leyes y al menú principal, aparte de game.ts para que
// no crezca: las acciones de cada pantalla y la marca de «ir directo al mapa» tras recargar.
import type { Rules } from './rules/config';
import { SLIDERS, SWITCHES, type Laws } from './rules/laws';
import type { LawsActions } from './render/screens/lawsScreen';
import type { MenuActions } from './render/screens/mainMenu';
import { openCode, shareWorld, type MenuHost } from './share/menuActions';
import { setSliderLaw, toggleSwitchLaw } from './sim/laws';
import type { World } from './sim/state';

/** Tras cambiar de universo desde el menú, la recarga va directa al mapa. */
export const STRAIGHT_TO_MAP = 'forja-de-estrellas:straight-to-map';

/** Tras abrir un código, la recarga lo cuenta para el logro Fan. */
export const OPENED_CODE = 'forja-de-estrellas:opened-code';

/** Deja una marca para esta pestaña (sobrevive a la recarga). */
export function setFlag(key: string): void {
  try {
    sessionStorage.setItem(key, '1');
  } catch {
    // Sin almacenamiento: sale el menú otra vez, nada más.
  }
}

/** Lee y borra una marca de esta pestaña. */
export function takeFlag(key: string): boolean {
  try {
    const on = sessionStorage.getItem(key) === '1';
    sessionStorage.removeItem(key);
    return on;
  } catch {
    return false;
  }
}

/** Acciones de la pantalla de leyes: cada cambio va al mundo (y por tanto a las reglas) al momento. */
export function lawsActions(
  world: World,
  rules: Rules,
  normal: Laws,
  close: () => void,
  warning?: string,
): LawsActions {
  return {
    ...(warning ? { warning } : {}),
    setSlider: (id, value) => setSliderLaw(world, rules, id, value),
    toggle: (id) => toggleSwitchLaw(world, id),
    reset: () => {
      for (const { id } of SLIDERS) setSliderLaw(world, rules, id, normal[id]);
      for (const { id } of SWITCHES) if (world.laws[id] !== normal[id]) toggleSwitchLaw(world, id);
    },
    close,
  };
}

/** Acciones del menú principal. */
export function menuActions(
  host: MenuHost & {
    newGame(sizeIndex: number): void;
    newScenario(id: string): void;
    close(): void;
    editor(): void;
    challenges(): void;
    backToEditor(): void;
    exitEditor(): void;
  },
): MenuActions {
  return {
    continue: host.close,
    newGame: (i) => host.newGame(i),
    newScenario: (id) => host.newScenario(id),
    openCode: () => void openCode(host),
    share: () => void shareWorld(host),
    editor: () => host.editor(),
    challenges: () => host.challenges(),
    backToEditor: () => host.backToEditor(),
    exitEditor: () => host.exitEditor(),
  };
}
