// Botones de la barra de la vista de superficie (fase 5): Mover para girar el planeta, los
// pinceles de terreno, los de vida y los desastres. Lo que hace cada pincel de terreno está en
// sim/surfaceEdit.ts (SURFACE_TOOLS), cada uno de vida en sim/placeLife.ts (LIFE_PLACERS) y cada
// desastre en sim/surfaceDisasters.ts (SURFACE_DISASTERS); aquí solo su nombre e icono. Añadir
// uno es una entrada en las dos tablas.

export interface SurfaceButton {
  id: string;
  label: string;
  /** Nombre corto si el largo no cabe en el botón. */
  short?: string;
  icon: string;
  /** Pone vida en la casilla tocada (sin tamaño de pincel): el id es el de LIFE_PLACERS. */
  life?: boolean;
  /** Suelta un desastre en la casilla tocada (con su propio radio): el id es el de
   * SURFACE_DISASTERS. */
  disaster?: boolean;
  /** Recompensa de logro que hace falta («power:meteor»): sin ella sale con candado. */
  requires?: string;
}

/** Segundos que hay que mantener el pincel Volcán sobre una montaña para un supervolcán (GDD). */
export const SUPERVOLCANO_HOLD_SECONDS = 2;
/** El pincel que, pulsado sobre una montaña, la hace estallar. */
export const SUPERVOLCANO_TOOL = 'volcano';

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
  {
    id: 'microbes',
    label: 'Microbios',
    short: 'Microb',
    icon: 'seed',
    life: true,
    requires: 'power:microbes',
  },
  {
    id: 'animals',
    label: 'Animales',
    short: 'Animal',
    icon: 'leaf',
    life: true,
    requires: 'power:animals',
  },
  { id: 'tribe', label: 'Tribu', icon: 'flame', life: true, requires: 'power:tribe' },
  {
    id: 'meteor',
    label: 'Meteorito',
    short: 'Meteor',
    icon: 'comet',
    disaster: true,
    requires: 'power:meteor',
  },
  { id: 'plague', label: 'Plaga', icon: 'skull', disaster: true, requires: 'power:surface_plague' },
  { id: 'drought', label: 'Sequía', icon: 'sun', disaster: true, requires: 'power:drought' },
  {
    id: 'flare',
    label: 'Fogonazo',
    short: 'Fogon',
    icon: 'flare',
    disaster: true,
    requires: 'power:flare',
  },
];

/** ¿Es un pincel de vida? */
export function isLifeTool(id: string): boolean {
  return SURFACE_BUTTONS.some((b) => b.id === id && b.life);
}

/** ¿Es un desastre? */
export function isDisasterTool(id: string): boolean {
  return SURFACE_BUTTONS.some((b) => b.id === id && b.disaster);
}

/** ¿Se usa con un toque, sin tamaños de pincel (vida y desastres)? */
export function isTapTool(b: SurfaceButton): boolean {
  return !!(b.life || b.disaster);
}
