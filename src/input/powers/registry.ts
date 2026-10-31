// Tabla de poderes y de pestañas. Añadir un poder es crear su archivo y añadirlo aquí.
import { attract } from './attract';
import { blackHole } from './blackHole';
import { brush } from './brush';
import { compress } from './compress';
import { eraser } from './eraser';
import { ignite } from './ignite';
import { info } from './info';
import { name } from './name';
import { push } from './push';
import { seed } from './seed';
import { supernova } from './supernova';
import type { Power, PowerCategory } from './types';

export const POWERS: readonly Power[] = [
  brush,
  eraser,
  compress,
  seed,
  push,
  attract,
  ignite,
  supernova,
  blackHole,
  info,
  name,
];

export interface CategoryInfo {
  id: PowerCategory;
  label: string;
  icon: string;
}

export const CATEGORIES: readonly CategoryInfo[] = [
  { id: 'create', label: 'Crear', icon: 'spark' },
  { id: 'move', label: 'Mover', icon: 'move' },
  { id: 'energy', label: 'Energía', icon: 'bolt' },
  { id: 'destroy', label: 'Destruir', icon: 'boom' },
  { id: 'info', label: 'Info', icon: 'info' },
];

export function powerById(id: string): Power | undefined {
  return POWERS.find((p) => p.id === id);
}

export function powersIn(category: PowerCategory): Power[] {
  return POWERS.filter((p) => p.category === category);
}
