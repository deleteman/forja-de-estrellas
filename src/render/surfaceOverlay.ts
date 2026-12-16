// Lo que va encima del suelo de la superficie, igual para los dos renders (a través de un Painter):
// los casquetes del invierno, lo que vive y se mueve, las nubes, la noche, las luces y ciudades, el
// brillo de los cráteres con radiación, las ruinas que arden y las explosiones nucleares. El suelo
// (mapa de colores en Canvas, tiles en Pixi) ya está dibujado debajo.
import type { Rules } from '../rules/config';
import { biomeIndex } from '../rules/surface';
import { LIFE_LOOK } from '../rules/surfaceLife';
import { cloudCover } from '../rules/weather';
import type { Notable } from '../sim/people/notables';
import type { ReactionFeed } from '../sim/people/reactionFeed';
import type { Painter } from './painter';
import { drawRubble, type TownsEnv } from './surface/buildings';
import { faunaFrame, faunaOff, type FaunaView } from './surface/fauna';
import { peopleActors } from './surface/people';
import { sceneTiles } from './surface/types';
import { lodAlpha } from './surfaceLod';
import { drawIceGlow } from './moonGlow';
import { drawLifeDetails } from './surfaceCreatures';
import type { SurfaceFx } from './surfaceFx';
import { isNightAt, nightStart, wrapCols } from './surfaceLayout';
import type { SceneFrame, SurfaceScene } from './surfaceScene';
import { drawClouds, drawSeasons } from './surfaceWeather';

/** Lo que hace falta para pintar lo de encima del suelo en un fotograma. */
export interface OverlayDraw {
  scene: SurfaceScene;
  rules: Rules;
  /** Fila de pantalla del borde de arriba del mapa, píxeles por casilla y columna del borde izquierdo. */
  top: number;
  cell: number;
  scroll: number;
  viewW: number;
  /** Reloj del día (noche, nubes, lo que se mueve) y reloj real (efectos). */
  dayClock: number;
  clock: number;
  seed: number;
  planetId: number;
  /** Hay un pincel en la mano: las nubes se ven tenues. */
  painting: boolean;
  /** El suelo lleva tiles (ver DrawEnv.tiled). */
  tiled: boolean;
  fx: Pick<SurfaceFx, 'drawRuins' | 'drawBlasts' | 'drawNatural'> &
    Partial<Pick<SurfaceFx, 'rubbleNow'>>;
  /** Modo ligero: las nubes se quedan quietas. */
  staticClouds?: boolean;
  /** Cuánto se ve el suelo de los pueblos horneado a 48 px debajo (PixiSurface o CanvasDetail). */
  townBaked?: number;
  /**
   * Cuánto lleva ya el suelo dibujado el hielo del invierno (tileLooks con `frozenTiles`): 1 en Pixi,
   * lo que se ve del suelo de cerca en el Canvas. Lo que falta se pinta en cuadrados de su color.
   */
  seasonsInGround?: number;
  /** La gente que el jugador cambió (world.notables). */
  notables?: readonly Notable[];
  /** Año del mundo (edad y generaciones de la gente). */
  year?: number;
  /** Lo que pasa en el planeta y le llega a la gente (fase 11, hito 6). */
  reactions?: ReactionFeed;
}

/** Oscuridad de la noche (lo que se pierde de luz): la penumbra y la noche cerrada. */
export const NIGHT_DUSK = 0.3;
export const NIGHT_DARK = 0.62;
/** Color de la noche en el Canvas (encima, con la oscuridad como transparencia). */
const NIGHT_COLOR = '#000010';

const CRATER = biomeIndex('crater');

export function paintSurfaceOverlay(p: Painter, o: OverlayDraw): void {
  const { scene, rules } = o;
  const { map } = scene;
  const px = p.pixels();
  const frame: SceneFrame = {
    x: 0,
    y: o.top,
    cw: o.cell,
    ch: o.cell,
    scroll: o.scroll,
    width: o.viewW,
  };
  const night = nightStart(o.dayClock, rules, map.cols);
  const isNight = (col: number) => isNightAt(col, night, map.cols);
  const towns = townsEnv(o);
  // Los habitantes (fase 11, hito 4), dentro del plano de cada pueblo.
  const peopleAlpha = lodAlpha('people', o.cell, rules.surface.lod);
  if (towns && peopleAlpha > 0) {
    towns.actors = peopleActors(
      {
        alpha: peopleAlpha,
        people: rules.surface.people,
        hop: rules.surface.hop,
        notables: o.notables ?? [],
        year: o.year ?? 0,
        ...(o.reactions ? { reactions: o.reactions } : {}),
        time: o.dayClock,
        isNight,
        painter: p,
        ctx: px,
        scene,
        frame,
      },
      towns,
    );
  }
  // Los animales de cerca (hito 7): desde la misma capa que la gente, también fuera de los pueblos.
  let fauna: FaunaView | null = null;
  if (peopleAlpha > 0 && !map.banded) {
    fauna = faunaFrame({
      scene,
      frame,
      rules,
      seed: o.seed,
      planetId: o.planetId,
      alpha: peopleAlpha,
      time: o.dayClock,
      isNight,
      ...(o.reactions ? { reactions: o.reactions } : {}),
    });
  } else faunaOff(scene);
  const details = (layer: 'under' | 'over', dark: (col: number) => boolean) =>
    drawLifeDetails(px, scene, frame, o.dayClock, dark, {
      layer,
      creatures: true,
      shimmerShare: rules.surface.life.shimmerShare,
      painter: p,
      tiled: o.tiled,
      ...(towns ? { towns } : {}),
      ...(fauna ? { fauna } : {}),
    });
  // Las estaciones: el invierno de cada hemisferio agranda sus casquetes.
  if (!map.banded) drawSeasons(px, scene, frame, o.dayClock, rules, o.seasonsInGround ?? 0);
  // Lo que vive y se mueve, bajo la noche; las luces y las ciudades, encima.
  details('under', () => false);
  // Las nubes pasan por encima de todo menos de las luces; con un pincel se ven tenues. Una luna
  // seca no tiene aire que las lleve.
  if (!map.banded && !scene.dryMoon) {
    const cover = cloudCover(map.water, rules.surface);
    const time = o.staticClouds ? 0 : o.dayClock;
    drawClouds(p, frame, o.seed, o.planetId, cover, time, rules, o.painting, map);
  }
  p.layer('shade');
  drawNight(p, o, night);
  p.layer('base');
  // La vida bajo el hielo brilla por las grietas también de noche.
  drawIceGlow(p, o);
  details('over', isNight);
  if (scene.fallout) drawCraterGlow(p, o);
  const fxFrame = {
    top: o.top,
    cell: o.cell,
    cols: map.cols,
    scroll: o.scroll,
    mapW: map.cols * o.cell,
  };
  if (towns && o.fx.rubbleNow) drawRubble(p, frame, o.fx.rubbleNow(o.clock), towns);
  o.fx.drawRuins(px, fxFrame, o.clock);
  o.fx.drawBlasts(px, fxFrame, o.clock);
  o.fx.drawNatural(px, fxFrame, o.clock);
}

/** Lo que necesita el plano de los pueblos, o null si su capa no se ve a este tamaño. */
export function townsEnv(o: OverlayDraw): TownsEnv | null {
  const { rules } = o;
  const alpha = lodAlpha('towns', o.cell, rules.surface.lod);
  if (alpha <= 0 || o.scene.map.banded) return null;
  const stageIds = rules.life.stages.map((s) => s.id);
  const from = Math.max(0, stageIds.indexOf(rules.life.civFrom));
  return {
    alpha,
    rules: rules.surface.settlement,
    stageIds,
    civStageIds: stageIds.slice(from),
    seed: o.seed,
    planetId: o.planetId,
    reach: Math.max(...rules.surface.life.cityRadius) + 1,
    baked: o.townBaked ?? 0,
    lights: rules.surface.people.lights,
  };
}

/** Medio planeta a oscuras, con una franja de penumbra a cada lado. */
function drawNight(p: Painter, o: OverlayDraw, start: number): void {
  const { cols, rows } = o.scene.map;
  const half = cols / 2;
  const mapW = cols * o.cell;
  const shade = (from: number, width: number, dark: number) => {
    const x0 = (wrapCols(from - o.scroll, cols) - cols) * o.cell;
    for (let x = x0; x < o.viewW; x += mapW) {
      p.rect(Math.round(x), o.top, Math.round(width * o.cell), rows * o.cell, NIGHT_COLOR, dark);
    }
  };
  shade(start - 1, 1, NIGHT_DUSK);
  shade(start, half, NIGHT_DARK);
  shade(start + half, 1, NIGHT_DUSK);
}

/** Mientras dura la radiación, los cráteres brillan con un verde que late. */
function drawCraterGlow(p: Painter, o: OverlayDraw): void {
  const { scene } = o;
  const { map } = scene;
  const craters = sceneTiles(scene, 'crater', (k) => map.biome[k] === CRATER);
  if (craters.length === 0) return;
  const alpha = 0.25 + 0.2 * Math.sin(o.clock * 3);
  const inset = Math.max(1, Math.round(o.cell / 4));
  const mapW = map.cols * o.cell;
  const size = o.cell - 2 * inset;
  for (const k of craters) {
    const i = k % map.cols;
    const y = o.top + Math.floor(k / map.cols) * o.cell;
    const x0 = wrapCols(i - o.scroll, map.cols) * o.cell;
    for (let x = Math.round(x0); x < o.viewW; x += mapW) {
      p.rect(x + inset, y + inset, size, size, LIFE_LOOK.craterGlow, alpha);
    }
  }
}
