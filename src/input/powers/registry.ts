// Tabla de poderes. Añadir un poder es crear su archivo y añadirlo aquí; nada más cambia.
import { brush } from './brush';
import { compress } from './compress';
import { eraser } from './eraser';
import { info } from './info';
import { name } from './name';
import { push } from './push';
import type { Power } from './types';

export const POWERS: readonly Power[] = [brush, eraser, compress, push, info, name];

export function powerById(id: string): Power | undefined {
  return POWERS.find((p) => p.id === id);
}
