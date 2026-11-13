// Editor · paleta de restos: un botón por cada entrada de EDITOR_BODIES (enana blanca, estrella de
// neutrones, agujero negro). Toca el mapa y aparece ahí.
import { EDITOR_BODIES, placeEditorBody } from '../../sim/editor';
import type { Power } from './types';

export const EDITOR_REMNANTS: readonly Power[] = EDITOR_BODIES.map((kind): Power => ({
  id: `editor_${kind.id}`,
  label: kind.label,
  short: kind.short,
  icon: kind.icon,
  category: 'editor',
  tapEmpty(env, x, y) {
    placeEditorBody(env.world, env.rules, kind, x, y);
  },
}));
