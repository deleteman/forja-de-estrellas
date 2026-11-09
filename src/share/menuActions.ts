// Lo que hacen los botones del menú que tocan códigos: compartir el universo de ahora y abrir uno.
// Habla con el navegador (portapapeles, hoja de compartir, diálogos), así que no está en sim/.
import type { Rules } from '../rules/config';
import type { World } from '../sim/state';
import { decodeScenario, encodeScenario } from './code';
import { scenarioFromWorld, worldFromScenario } from './scenario';

/** Lo que necesita del juego. */
export interface MenuHost {
  world: World;
  /** Reglas de rules.json (leyes normales). */
  baseRules: Rules;
  notify(text: string): void;
  /** Pregunta y, si dice que sí, cambia de universo (recarga el juego). */
  replaceWorld(world: World, question: string): void;
}

/** Cómo llegó el código a quien lo comparte. */
export type ShareOutcome = 'shared' | 'copied' | 'shown' | 'cancelled';

/** Hoja de compartir del móvil; si no hay, portapapeles; si tampoco, un diálogo para copiarlo. */
export async function deliverCode(code: string, title: string): Promise<ShareOutcome> {
  const text = `${title} · Forja de Estrellas\n${code}`;
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(code);
    return 'copied';
  } catch {
    window.prompt('Copia este código:', code);
    return 'shown';
  }
}

const OUTCOME_TEXT: Record<ShareOutcome, string> = {
  shared: 'Código compartido',
  copied: 'Código copiado: pégalo donde quieras',
  shown: 'Ahí tienes el código',
  cancelled: 'No se compartió',
};

/** Compartir: pide un nombre, hace el código del universo de ahora y lo entrega. */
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
    host.notify(OUTCOME_TEXT[await deliverCode(code, scenario.name)]);
  } catch (e) {
    host.notify((e as Error)?.message || 'No se pudo hacer el código');
  }
}

/** Abrir código: lo pide, lo lee y, si está bien, pregunta antes de cambiar de universo. */
export async function openCode(host: MenuHost): Promise<void> {
  const code = window.prompt('Pega el código (empieza por FE1-):', '');
  if (!code) return;
  const res = await decodeScenario(code, host.baseRules);
  if (!res.ok) {
    host.notify(res.reason);
    return;
  }
  const s = res.scenario;
  const world = worldFromScenario(s, host.baseRules, Date.now() & 0x7fffffff);
  const about = s.description ? ` (${s.description})` : '';
  host.replaceWorld(world, `¿Abrir «${s.name}»${about}?`);
}
