// Editor · Estrella: toca el mapa y aparece una estrella de la masa elegida. Las masas (una por
// banda de tipo de estrella) salen en una fila encima de la barra; tocar otra vez el botón del
// poder también pasa a la siguiente.
import { starTypeFor } from '../../rules/stars';
import { editorStarMasses, placeEditorStar } from '../../sim/editor';
import { formatMass } from '../../render/format';
import { starLook } from '../../render/starColors';
import type { Power, PowerEnv, PowerOption } from './types';

/** Masa elegida: índice en editorStarMasses (empieza en la del Sol). */
let massIndex = 2;

type RulesEnv = Pick<PowerEnv, 'rules'>;

/** Masa que se coloca ahora. */
export function editorStarMass(env: RulesEnv): number {
  const masses = editorStarMasses(env.rules);
  return masses[Math.min(massIndex, masses.length - 1)] ?? 1;
}

/** «Enana roja de 0,20 soles». */
export function editorStarText(env: RulesEnv): string {
  const mass = editorStarMass(env);
  return `${starLook(starTypeFor(mass, env.rules)).label} de ${formatMass(mass)}`;
}

/** Una opción por masa, con el nombre de su tipo y su color; el corto es la última palabra. */
export function editorStarOptions(env: RulesEnv): PowerOption[] {
  return editorStarMasses(env.rules).map((mass, i) => {
    const look = starLook(starTypeFor(mass, env.rules));
    const last = look.label.split(' ').at(-1) ?? look.label;
    return {
      id: String(i),
      label: look.label,
      short: last.charAt(0).toUpperCase() + last.slice(1),
      color: look.color,
    };
  });
}

export const editorStar: Power = {
  id: 'editor_star',
  label: 'Estrella',
  icon: 'sun',
  category: 'editor',
  onReselect(env) {
    massIndex = (massIndex + 1) % editorStarMasses(env.rules).length;
  },
  options: editorStarOptions,
  chosen: () => String(massIndex),
  choose(env, id) {
    const i = Number(id);
    if (Number.isInteger(i) && i >= 0 && i < editorStarMasses(env.rules).length) massIndex = i;
  },
  detail: (env) => `${editorStarText(env)} · toca el mapa`,
  tapEmpty(env, x, y) {
    placeEditorStar(env.world, env.rules, editorStarMass(env), x, y);
  },
};
