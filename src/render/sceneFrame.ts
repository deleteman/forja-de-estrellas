// Qué fotograma de escena se le pide al render (Renderer.ts) según lo que está abierto: la región,
// la vista de sistema, el suelo de la superficie (solo si otro render lo dibuja: Pixi) o nada (el
// lienzo de la interfaz pinta la vista entera). Puro: solo elige y junta.
import type { Rules } from '../rules/config';
import type { Body } from '../sim/bodies';
import type { World } from '../sim/world';
import type { Camera } from './camera';
import type { SceneFrame } from './Renderer';
import type { RegionLayers } from './region/drawRegion';
import type { SurfaceView } from './screens/surfaceView';
import type { SystemScene, SystemView } from './screens/systemView';

export interface FrameState {
  world: World;
  rules: Rules;
  clock: number;
  orbitClock: number;
  /** Lo que está abierto: sin vista ni pantalla encima, el mapa de la región. */
  onMap: boolean;
  region: {
    camera: Camera;
    selected: Body | undefined;
    layers: RegionLayers;
    shake: [number, number];
  };
  /** La escena del sistema de este fotograma (null si no se ve). */
  system: { view: Pick<SystemView, 'paint'>; scene: SystemScene | null };
  /** El suelo de la superficie para otro render (SurfaceView.baseFrame), o null. */
  surface: NonNullable<ReturnType<SurfaceView['baseFrame']>> | null;
  viewW: number;
  viewH: number;
  perf: boolean;
}

export function sceneFrame(s: FrameState): SceneFrame {
  const common = { world: s.world, rules: s.rules, clock: s.clock, orbitClock: s.orbitClock };
  if (s.onMap) return { view: 'region', ...common, ...s.region, perf: s.perf };
  if (s.system.scene) {
    return {
      view: 'system',
      ...common,
      system: s.system.view,
      scene: s.system.scene,
      perf: s.perf,
    };
  }
  if (s.surface) {
    return {
      view: 'surface',
      ...s.surface,
      mapSeed: s.world.mapSeed,
      clock: s.clock,
      viewW: s.viewW,
      viewH: s.viewH,
      perf: s.perf,
    };
  }
  return { view: 'canvas' };
}
