// Tabla de poderes y de pestañas. Añadir un poder es crear su archivo y añadirlo aquí.
import { asteroid } from './asteroid';
import { attract } from './attract';
import { bless, curse } from './bless';
import { blackHole } from './blackHole';
import { supermassive } from './supermassive';
import { brush } from './brush';
import { comet } from './comet';
import { compress } from './compress';
import { EDITOR_REMNANTS } from './editorRemnants';
import { editorStar } from './editorStar';
import { eraseBody } from './eraseBody';
import { eraser } from './eraser';
import { grb } from './grb';
import { cool, heat } from './heat';
import { ignite } from './ignite';
import { info } from './info';
import { lens } from './lens';
import { name } from './name';
import { orbit } from './orbit';
import { plague } from './plague';
import { push } from './push';
import { ruler } from './ruler';
import { seed } from './seed';
import { seedLife } from './seedLife';
import { supernova } from './supernova';
import { swallow } from './swallow';
import type { Power, PowerCategory } from './types';

export const POWERS: readonly Power[] = [
  brush,
  eraser,
  compress,
  seed,
  push,
  attract,
  orbit,
  comet,
  ignite,
  heat,
  cool,
  supernova,
  blackHole,
  supermassive,
  swallow,
  grb,
  eraseBody,
  asteroid,
  seedLife,
  bless,
  curse,
  plague,
  info,
  lens,
  name,
  ruler,
  editorStar,
  ...EDITOR_REMNANTS,
];

export interface CategoryInfo {
  id: PowerCategory;
  label: string;
  icon: string;
  /** Solo sale en el modo editor. */
  editorOnly?: boolean;
}

export const CATEGORIES: readonly CategoryInfo[] = [
  { id: 'create', label: 'Crear', icon: 'spark' },
  { id: 'move', label: 'Mover', icon: 'move' },
  { id: 'energy', label: 'Energía', icon: 'bolt' },
  { id: 'destroy', label: 'Destruir', icon: 'boom' },
  { id: 'life', label: 'Vida', icon: 'leaf' },
  { id: 'info', label: 'Info', icon: 'info' },
  { id: 'editor', label: 'Editor', icon: 'new', editorOnly: true },
];

/** Pestañas que se ven: las del editor solo con el editor abierto. */
export function categoriesFor(editor: boolean): CategoryInfo[] {
  return CATEGORIES.filter((c) => editor || !c.editorOnly);
}

export function powerById(id: string): Power | undefined {
  return POWERS.find((p) => p.id === id);
}

export function powersIn(category: PowerCategory): Power[] {
  return POWERS.filter((p) => p.category === category);
}
