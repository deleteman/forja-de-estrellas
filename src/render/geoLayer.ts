// Vista geopolítica en el mapa (fase 8, docs/gdd/13-interfaz.md): un velo con el color de la
// bandera que manda en cada zona (rules/geo.ts), con la frontera más marcada, rayas de los dos
// colores donde está disputada y un parpadeo suave si esas dos pelearon hace poco. Se enciende sola
// al alejarse (`geo.showBelowZoom`) o desde la leyenda del modo grilla. Se muestrea a baja
// resolución (una muestra cada SAMPLE_PX de pantalla) y las fuentes solo se recalculan cuando
// llega un evento de civilización (`onEvent`, suscrito al diario); entre tanto siguen a sus
// estrellas, y como mucho cada EVENT_SECONDS. Cada muestra mira solo las fuentes de su cubo
// (SourceBuckets). Va por el Painter: igual en Canvas y en Pixi.
import type { Rules } from '../rules/config';
import { geoAt, type GeoCell, type GeoSource } from '../rules/geo';
import type { SimEvent } from '../sim/events';
import { geoSources, type GeoSystem } from '../sim/geo';
import { findBody, type World } from '../sim/state';
import type { Camera } from './camera';
import { civColor } from './civLayer';
import type { Painter } from './painter';
import { VIEW_H, VIEW_W } from './screen';

/** Píxeles de pantalla por muestra. */
export const SAMPLE_PX = 6;
const FILL_ALPHA = 0.22;
const EDGE_ALPHA = 0.7;
/** Cada cuánto (segundos reales) se rehacen las muestras aunque nada cambie (las estrellas se mueven). */
const REFRESH_SECONDS = 0.5;
/** Lo mínimo (segundos reales) entre dos rehechos por eventos de civilización. */
export const EVENT_SECONDS = 0.25;

/** ¿Este evento cambia el mapa de influencias? (todos los de civilizaciones y las guerras). */
export function changesGeo(type: string): boolean {
  return type.startsWith('civ_') || type === 'war' || type === 'alliance' || type === 'plague';
}

/** Clave de una pareja de civilizaciones (sin orden). */
export function pairKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/** En las zonas disputadas, las muestras de la rival forman rayas en diagonal. */
export function rivalStripe(i: number, j: number): boolean {
  return (i + j) % 3 === 0;
}

/** Las muestras de lo que se ve: `cols × rows`, cada una con quién manda (o null). */
export function geoSamples(
  sources: readonly GeoSource[],
  camera: Pick<Camera, 'toWorld' | 'cellPx'>,
  rules: Rules,
  w = VIEW_W,
  h = VIEW_H,
): { cols: number; rows: number; cells: Array<GeoCell | null> } {
  const cols = Math.ceil(w / SAMPLE_PX);
  const rows = Math.ceil(h / SAMPLE_PX);
  const [x0, y0] = camera.toWorld(0, 0);
  const [x1, y1] = camera.toWorld(w, h);
  // Solo las fuentes cuyo círculo toca lo que se ve.
  const near = sources.filter(
    (s) =>
      s.x + s.radius >= x0 && s.x - s.radius <= x1 && s.y + s.radius >= y0 && s.y - s.radius <= y1,
  );
  const cells: Array<GeoCell | null> = new Array(cols * rows).fill(null);
  if (near.length === 0) return { cols, rows, cells };
  // Cada muestra solo mira las fuentes cuyo círculo toca su cubo (en el orden de `near`, así
  // geoAt desempata igual que con la lista entera).
  const buckets = new SourceBuckets(near, Math.max(1, (x1 - x0) / cols) * BUCKET_SAMPLES);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const [x, y] = camera.toWorld((i + 0.5) * SAMPLE_PX, (j + 0.5) * SAMPLE_PX);
      const here = buckets.at(x, y);
      cells[j * cols + i] = here.length === 0 ? null : geoAt(here, x, y, rules);
    }
  }
  return { cols, rows, cells };
}

/** Lado de un cubo, en muestras. */
const BUCKET_SAMPLES = 8;

/** Las fuentes repartidas en cubos de `size` celdas: cada una en los que toca su círculo. */
export class SourceBuckets {
  private readonly map = new Map<string, GeoSource[]>();
  private static readonly EMPTY: GeoSource[] = [];

  constructor(
    sources: readonly GeoSource[],
    private readonly size: number,
  ) {
    for (const s of sources) {
      const bx0 = Math.floor((s.x - s.radius) / size);
      const bx1 = Math.floor((s.x + s.radius) / size);
      const by0 = Math.floor((s.y - s.radius) / size);
      const by1 = Math.floor((s.y + s.radius) / size);
      for (let by = by0; by <= by1; by++) {
        for (let bx = bx0; bx <= bx1; bx++) {
          const k = `${bx},${by}`;
          const list = this.map.get(k);
          if (list) list.push(s);
          else this.map.set(k, [s]);
        }
      }
    }
  }

  at(x: number, y: number): readonly GeoSource[] {
    const k = `${Math.floor(x / this.size)},${Math.floor(y / this.size)}`;
    return this.map.get(k) ?? SourceBuckets.EMPTY;
  }
}

export class GeoOverlay {
  private sources: GeoSystem[] | null = null;
  /** Última guerra de cada pareja (año del mundo). */
  private readonly wars = new Map<string, number>();
  private samples: { key: string; at: number; data: ReturnType<typeof geoSamples> } | null = null;
  /** Llegó un evento de civilización desde la última vez que se rehízo. */
  private dirty = false;

  onEvent(e: SimEvent): void {
    if (!changesGeo(e.type)) return;
    // Una galáctica cambia de sistemas muy a menudo: se rehace como mucho cada EVENT_SECONDS.
    this.dirty = true;
    if (e.type === 'war' && typeof e.winnerId === 'number' && typeof e.loserId === 'number') {
      this.wars.set(pairKey(e.winnerId, e.loserId), e.year);
    }
  }

  /** ¿Se ve? Al alejarse lo bastante, o con la capa encendida en el modo grilla. */
  shown(world: World, camera: Camera, rules: Rules, forced: boolean): boolean {
    if (world.civs.length === 0) return false;
    return forced || camera.zoom <= rules.geo.showBelowZoom + 1e-9;
  }

  /** ¿Pelearon estas dos hace menos de `geo.warMy`? */
  atWar(world: World, rules: Rules, a: number, b: number): boolean {
    const at = this.wars.get(pairKey(a, b));
    return at !== undefined && world.year - at < rules.geo.warMy * 1e6;
  }

  draw(
    p: Painter,
    camera: Camera,
    world: World,
    rules: Rules,
    clock: number,
    forced: boolean,
  ): void {
    if (!this.shown(world, camera, rules, forced)) return;
    const age = this.samples ? clock - this.samples.at : Infinity;
    if (this.dirty && (age >= EVENT_SECONDS || !this.sources)) {
      this.dirty = false;
      this.sources = null;
      this.samples = null;
    }
    if (!this.sources) this.sources = geoSources(world, rules);
    const key = `${camera.x},${camera.y},${camera.zoom},${VIEW_W},${VIEW_H}`;
    if (!this.samples || this.samples.key !== key || clock - this.samples.at > REFRESH_SECONDS) {
      // Las estrellas se mueven: las fuentes las siguen sin recalcular su fuerza.
      for (const s of this.sources) {
        const star = findBody(world, s.starId);
        if (star) {
          s.x = star.x;
          s.y = star.y;
        }
      }
      this.samples = { key, at: clock, data: geoSamples(this.sources, camera, rules) };
    }
    this.paint(p, world, rules, clock, this.samples.data);
  }

  private paint(
    p: Painter,
    world: World,
    rules: Rules,
    clock: number,
    { cols, rows, cells }: ReturnType<typeof geoSamples>,
  ): void {
    const colors = new Map(world.civs.map((c) => [c.id, civColor(c)]));
    const pulse = 0.65 + 0.35 * Math.sin(clock * 3);
    const S = SAMPLE_PX;
    for (let j = 0; j < rows; j++) {
      // Tramos seguidos del mismo color y brillo: un rectángulo cada uno.
      let runStart = 0;
      let runColor: string | null = null;
      let runAlpha = 0;
      const flush = (end: number) => {
        if (runColor) p.rect(runStart * S, j * S, (end - runStart) * S, S, runColor, runAlpha);
      };
      for (let i = 0; i <= cols; i++) {
        const cell = i < cols ? cells[j * cols + i] : null;
        let color: string | null = null;
        let alpha = FILL_ALPHA;
        if (cell) {
          const rival = cell.rival !== null && rivalStripe(i, j);
          color = colors.get(rival ? cell.rival! : cell.civId) ?? null;
          if (cell.rival !== null && this.atWar(world, rules, cell.civId, cell.rival))
            alpha *= pulse;
        }
        if (color !== runColor || alpha !== runAlpha) {
          flush(i);
          runStart = i;
          runColor = color;
          runAlpha = alpha;
        }
      }
    }
    // La frontera: donde cambia la dueña, una línea del color de cada lado.
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const cell = cells[j * cols + i];
        if (!cell) continue;
        const color = colors.get(cell.civId);
        if (!color) continue;
        const other = (di: number, dj: number) => {
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) return false;
          return cells[nj * cols + ni]?.civId !== cell.civId;
        };
        if (other(-1, 0)) p.rect(i * S, j * S, 1, S, color, EDGE_ALPHA);
        if (other(1, 0)) p.rect(i * S + S - 1, j * S, 1, S, color, EDGE_ALPHA);
        if (other(0, -1)) p.rect(i * S, j * S, S, 1, color, EDGE_ALPHA);
        if (other(0, 1)) p.rect(i * S, j * S + S - 1, S, 1, color, EDGE_ALPHA);
      }
    }
  }
}
