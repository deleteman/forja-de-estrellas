// Lo que hacen los botones del menú que tocan códigos: compartir el universo de ahora y abrir uno.
// Habla con el navegador (diálogos con el QR y la cámara), así que no está en sim/.
import type { Rules } from '../rules/config';
import type { World } from '../sim/state';
import { decodeScenario, encodeScenario } from './code';
import { scenarioFromWorld, worldFromScenario, type Scenario } from './scenario';

/**
 * Diálogo para los códigos (render/ui/codeDialog.ts): enseña uno como QR y pide uno con la cámara,
 * una foto o pegado. Nunca window.prompt (recorta los textos largos).
 */
export interface CodeUi {
  /** Enseña el código como QR (con su título), para compartirlo o guardarlo como imagen. */
  show(code: string, title: string): void;
  /** Pide un código: con la cámara, desde una foto o pegado. Null si se cierra sin abrir. */
  ask(): Promise<string | null>;
}

/** Lo que necesita del juego. */
export interface MenuHost {
  world: World;
  codeUi: CodeUi;
  /** Reglas de rules.json (leyes normales). */
  baseRules: Rules;
  notify(text: string): void;
  /**
   * Pregunta y, si dice que sí, cambia de universo (recarga el juego). `from` es el escenario del
   * que sale (si trae reto, se empieza con él).
   */
  replaceWorld(world: World, question: string, from?: Scenario): void;
  /** Se ha hecho y entregado un código (logro Arquitecto). */
  shared?(): void;
}

/** Compartir: pide un nombre, hace el código del universo de ahora y enseña su QR. */
export async function shareWorld(host: MenuHost): Promise<void> {
  const name = window.prompt('Nombre del escenario:', 'Mi universo');
  if (name === null) return;
  const description = window.prompt('Una línea que lo describa:', '') ?? '';
  try {
    const scenario = scenarioFromWorld(host.world, host.baseRules.laws, {
      name: name.trim() || 'Mi universo',
      description: description.trim(),
    });
    const code = await encodeScenario(scenario);
    host.codeUi.show(code, scenario.name);
    host.shared?.();
  } catch (e) {
    host.notify((e as Error)?.message || 'No se pudo hacer el código');
  }
}

/** Abrir código: lo pide, lo lee y, si está bien, pregunta antes de cambiar de universo. */
export async function openCode(host: MenuHost): Promise<void> {
  const code = await host.codeUi.ask();
  if (!code) return;
  const res = await decodeScenario(code, host.baseRules);
  if (!res.ok) {
    host.notify(res.reason);
    return;
  }
  const s = res.scenario;
  const world = worldFromScenario(s, host.baseRules, Date.now() & 0x7fffffff);
  const about = s.description ? ` (${s.description})` : '';
  const challenge = s.challenge ? ` Es un reto: ${s.challenge.text}.` : '';
  host.replaceWorld(world, `¿Abrir «${s.name}»${about}?${challenge}`, s);
}
