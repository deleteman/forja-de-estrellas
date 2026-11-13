// Sesión del modo editor (sección 12 del GDD): el propio juego con el tiempo parado y todos los
// poderes gratis. Guarda el título y la descripción del escenario y, al Guardar, hace el código.
import type { Laws } from '../rules/laws';
import type { World } from '../sim/state';
import { encodeScenario } from './code';
import type { CodeUi } from './menuActions';
import { scenarioFromWorld, type Scenario } from './scenario';

/** Título que se pone si no se escribe ninguno. */
export const DEFAULT_TITLE = 'Mi escenario';
/** Una línea: lo que cabe en la cabecera y en el mensaje de WhatsApp. */
export const MAX_TITLE = 32;
export const MAX_DESCRIPTION = 80;

/** Texto de una línea, sin saltos y con su largo máximo. */
export function oneLine(text: string, max: number): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, max);
}

export class EditorSession {
  active = false;
  title = DEFAULT_TITLE;
  description = '';

  enter(): void {
    this.active = true;
  }

  exit(): void {
    this.active = false;
  }

  setTitle(text: string): void {
    this.title = oneLine(text, MAX_TITLE) || DEFAULT_TITLE;
  }

  setDescription(text: string): void {
    this.description = oneLine(text, MAX_DESCRIPTION);
  }

  /** El universo de ahora como escenario, con el título y la descripción del editor. */
  scenario(world: World, normal: Laws): Scenario {
    return scenarioFromWorld(world, normal, { name: this.title, description: this.description });
  }

  /** Guardar: hace el código y lo copia al portapapeles. */
  async save(
    world: World,
    normal: Laws,
    notify: (text: string) => void,
    ui: CodeUi,
  ): Promise<string | null> {
    try {
      const code = await encodeScenario(this.scenario(world, normal));
      ui.show(code, this.title);
      return code;
    } catch (e) {
      notify((e as Error)?.message || 'No se pudo hacer el código');
      return null;
    }
  }
}
