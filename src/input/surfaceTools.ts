// Botones de la barra de la vista de superficie (fase 5): Mover para girar el planeta y los
// pinceles de terreno. Lo que hace cada pincel está en sim/surfaceEdit.ts (SURFACE_TOOLS); aquí
// solo su nombre e icono. Añadir un pincel es una entrada en las dos tablas.

export interface SurfaceButton {
  id: string;
  label: string;
  /** Nombre corto si el largo no cabe en el botón. */
  short?: string;
  icon: string;
}

/** Mover no pinta: arrastrar gira el planeta. */
export const PAN_TOOL = 'pan';

export const SURFACE_BUTTONS: readonly SurfaceButton[] = [
  { id: PAN_TOOL, label: 'Mover', icon: 'move' },
  { id: 'raise', label: 'Subir', icon: 'up' },
  { id: 'sink', label: 'Hundir', icon: 'down' },
  { id: 'forest', label: 'Bosque', icon: 'tree' },
  { id: 'desert', label: 'Desierto', short: 'Desiert', icon: 'dune' },
  { id: 'ice', label: 'Hielo', icon: 'snow' },
  { id: 'volcano', label: 'Volcán', icon: 'volcano' },
];
