// Contrato de los poderes del dios. Cada poder es un objeto con sus propios manejadores de
// gesto; se registran en registry.ts y la barra inferior los enseña en ese orden.
import type { Rules } from '../../rules/config';
import type { Body } from '../../sim/bodies';
import type { Belt, Planet } from '../../sim/planets';
import type { World } from '../../sim/world';
import type { Camera } from '../../render/camera';
import type { MoonDrop } from '../../render/moonView';

/** Lo que un poder puede tocar del juego. */
export interface PowerEnv {
  world: World;
  rules: Rules;
  /** Radio del pincel elegido, en celdas. */
  brushRadius(): number;
  /** Píxeles por celda de la cámara del mapa (para pasar un alcance en pantalla a celdas). */
  cellPx(): number;
  openSheet(body: Body): void;
  openGasSheet(x: number, y: number): void;
  askName(body: Body): void;
  /** Mensaje corto encima de la barra de poderes. */
  notify(text: string): void;
  /** Elemento elegido para Sembrar (número atómico) o null. */
  seedZ(): number | null;
  openElementPicker(): void;
  /** Entra en el sistema de una estrella (Lupa). */
  openSystem(body: Body): void;
  openPlanetSheet(planet: Planet): void;
  askPlanetName(planet: Planet): void;
  /** ¿Se ha ganado esta recompensa ("name:planets"...)? */
  hasReward(reward: string): boolean;
  /** Pregunta sí o no al jugador. */
  confirm(text: string): boolean;
}

/** Pestañas de la barra de poderes (como en WorldBox). */
export type PowerCategory = 'create' | 'move' | 'energy' | 'destroy' | 'life' | 'info' | 'editor';

/** Un gesto de un dedo sobre el mapa, en coordenadas de celda. */
export interface Gesture {
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** Cuerpo bajo el dedo al empezar (si lo había). */
  body: Body | null;
}

export interface OverlayContext {
  ctx: CanvasRenderingContext2D;
  camera: Camera;
  env: PowerEnv;
  timeSec: number;
}

/** Una opción de un poder (p. ej. la masa de la Estrella del editor), en su fila de botones. */
export interface PowerOption {
  id: string;
  label: string;
  /** Nombre corto si el largo no cabe. */
  short?: string;
  /** Muestra de color en la esquina del botón. */
  color?: string;
}

export interface Power {
  id: string;
  label: string;
  /** Nombre corto para la barra si el largo no cabe en el botón (7 letras como mucho). */
  short?: string;
  icon: string;
  category: PowerCategory;
  /** Al tocar su botón estando ya elegido (p. ej. cambiar el tamaño del pincel). */
  onReselect?(env: PowerEnv): void;
  /** Recompensa necesaria para usarlo ("power:push"); sin ella sale bloqueado. */
  requires?: string;
  /** El gesto solo empieza sobre un cuerpo (p. ej. Empujar). */
  needsBody?: boolean;
  /** Toque corto sobre un cuerpo. Si no se define, se abre su ficha. */
  tapBody?(env: PowerEnv, body: Body): void;
  /** Toque corto sobre el vacío. */
  tapEmpty?(env: PowerEnv, x: number, y: number): void;
  start?(env: PowerEnv, g: Gesture): void;
  /** Se llama cada fotograma mientras el dedo sigue apoyado (tiempo real, también en pausa). */
  hold?(env: PowerEnv, g: Gesture, dtSec: number): void;
  end?(env: PowerEnv, g: Gesture): void;
  /** Dibujo encima del mapa (anillo del pincel, flecha...). `g` es null si no hay gesto. */
  draw?(o: OverlayContext, g: Gesture | null): void;
  /** Al elegirlo hay que escoger antes un elemento (Sembrar, Asteroide). */
  needsElement?: boolean;
  /**
   * En la vista de sistema: toque sobre un planeta. Si no se define (o devuelve false), se abre
   * su ficha.
   */
  tapPlanet?(env: PowerEnv, planet: Planet): boolean | void;
  /** En la vista de sistema: toque sobre un cinturón de asteroides (solo si se define). */
  tapBelt?(env: PowerEnv, belt: Belt): void;
  /** En la vista de sistema: arrastrar un planeta y soltarlo a `distanceAU` de su estrella. */
  dropPlanet?(env: PowerEnv, planet: Planet, distanceAU: number): void;
  /** En la vista de sistema, con zoom: arrastrar una luna y soltarla sobre su planeta o fuera. */
  dropMoon?(env: PowerEnv, moon: Planet, drop: MoonDrop): void;
  /**
   * Opciones del poder: con él elegido salen en una fila encima de la barra, con la elegida
   * marcada y `detail` encima, para que siempre se vea qué se va a poner.
   */
  options?(env: PowerEnv): PowerOption[];
  chosen?(env: PowerEnv): string;
  choose?(env: PowerEnv, id: string): void;
  /** Texto de lo elegido («Enana roja de 0,20 soles»). */
  detail?(env: PowerEnv): string;
}
