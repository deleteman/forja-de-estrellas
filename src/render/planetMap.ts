// Mini mapa pixel de un planeta para su ficha (fase 4; en la fase 5 será la miniatura de la
// superficie). Continentes por ruido con la semilla del planeta, colores según su tipo, casquetes
// si hace frío y, encima, la vida según su etapa: mar verdoso con microbios, continentes verdes con
// vida compleja y, desde Tribus, ciudades con fuegos o luces en la cara de noche, humo, satélites
// y naves. Solo dibuja.
import { hashSeed, seededRandom } from '../rules/names';
import type { Planet } from '../sim/planets';

/** Tamaño de cada casilla del mini mapa en píxeles. */
export const MAP_CELL = 2;

/** Lo que el mapa necesita saber de la vida del planeta. */
export interface MapLife {
  /** Id de la etapa (microbes, complex, tribes...) o null si no hay vida. */
  stage: string | null;
  /** Índice de la etapa en rules.life.stages (para contar ciudades). */
  stageIndex: number;
  /** Índice de la primera etapa de civilización (Tribus). */
  civFrom: number;
  /** Color de la civilización (fronteras y luces) o null. */
  civColor: string | null;
}

const heightCache = new Map<string, Float32Array>();

/** Ruido de valor con interpolación suave, que da la vuelta en horizontal. */
function valueNoise(grid: Float32Array, gw: number, gh: number, u: number, v: number): number {
  const x = u * gw;
  const y = v * (gh - 1);
  const x0 = Math.floor(x);
  const y0 = Math.min(gh - 2, Math.floor(y));
  const fx = x - x0;
  const fy = y - y0;
  const s = (t: number) => t * t * (3 - 2 * t);
  const at = (i: number, j: number) => grid[j * gw + (((i % gw) + gw) % gw)]!;
  const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * s(fx);
  const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * s(fx);
  return a + (b - a) * s(fy);
}

/** Alturas 0–1 del planeta (siempre las mismas para el mismo planeta). Se guardan en caché. */
export function planetHeights(planetId: number, cols: number, rows: number): Float32Array {
  const key = `${planetId}:${cols}x${rows}`;
  const cached = heightCache.get(key);
  if (cached) return cached;
  const rnd = seededRandom(hashSeed(planetId, 7919));
  const octaves = [
    { gw: 6, gh: 4, w: 0.6 },
    { gw: 12, gh: 7, w: 0.3 },
    { gw: 24, gh: 12, w: 0.1 },
  ].map((o) => ({ ...o, grid: Float32Array.from({ length: o.gw * o.gh }, () => rnd()) }));
  const out = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      let h = 0;
      for (const o of octaves)
        h += o.w * valueNoise(o.grid, o.gw, o.gh, i / cols, j / (rows - 1 || 1));
      out[j * cols + i] = h;
    }
  }
  heightCache.set(key, out);
  return out;
}

/** Nivel del mar: qué fracción de las casillas queda bajo el agua según la barra de agua. */
export function seaFraction(p: Pick<Planet, 'type' | 'bars'>): number {
  if (p.type === 'ocean') return Math.min(0.9, 0.6 + p.bars.water);
  if (p.type === 'rocky') return Math.min(0.55, p.bars.water * 3);
  return 0;
}

/** Altura por debajo de la cual hay mar (el cuantil de las alturas). */
function seaLevel(heights: Float32Array, fraction: number): number {
  if (fraction <= 0) return -1;
  const sorted = Float32Array.from(heights).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))]!;
}

/** Cuántas ciudades se ven en cada etapa de civilización. */
export function cityCount(life: MapLife): number {
  if (!life.stage || life.stageIndex < life.civFrom) return 0;
  return 2 + (life.stageIndex - life.civFrom) * 2;
}

function baseColor(type: string, h: number, sea: number, j: number, rows: number): string {
  const lat = Math.abs(j / (rows - 1 || 1) - 0.5) * 2;
  switch (type) {
    case 'lava':
      return h > 0.62 ? '#ff7a2a' : h > 0.45 ? '#5a1a10' : '#2a0c08';
    case 'snowball':
      return h > 0.6 ? '#ffffff' : '#cfe8ff';
    case 'iron':
      return h > 0.55 ? '#c8ccd8' : '#7a7e88';
    case 'carbon':
      return h > 0.7 ? '#9a9ab8' : '#1a1a24';
    case 'gas_giant':
      return Math.floor(j / 2 + h * 3) % 2 ? '#e0a050' : '#b8743a';
    case 'ice_giant':
      return Math.floor(j / 2 + h * 3) % 2 ? '#6ad8d0' : '#4aa8b0';
    default:
      if (h <= sea) return h < sea - 0.08 ? '#1a4aa8' : '#2a6ad8';
      if (lat > 0.85) return '#e8f0ff';
      return h > sea + 0.25 ? '#7a6a5a' : '#9a8a6a';
  }
}

/** Lo que no cambia de un fotograma a otro: los colores de cada casilla y dónde están las ciudades. */
interface MapBase {
  key: string;
  cities: number[];
  heights: Float32Array;
  sea: number;
  /** Imagen ya pintada (null donde no hay canvas, como en las pruebas). */
  image: CanvasImageSource | null;
}

type Paintable = Pick<Planet, 'id' | 'type' | 'bars' | 'cls'>;

/** Clave de lo que cambia el dibujo de fondo: si no cambia, se reutiliza la imagen. */
export function mapKey(p: Paintable, life: MapLife, cols: number, rows: number): string {
  return [
    p.id,
    p.type,
    p.bars.water.toFixed(3),
    life.stage,
    life.stageIndex,
    life.civColor,
    cols,
    rows,
  ].join('|');
}

/** Ciudades: casillas de tierra elegidas siempre igual para este planeta. */
function chooseCities(
  p: Paintable,
  life: MapLife,
  heights: Float32Array,
  sea: number,
  cols: number,
  rows: number,
): number[] {
  const cities = new Set<number>();
  const want = p.cls === 'rocky' ? cityCount(life) : 0;
  if (want === 0) return [];
  const rnd = seededRandom(hashSeed(p.id, 104729));
  for (let tries = 0; cities.size < want && tries < want * 40; tries++) {
    const k = Math.floor(rnd() * heights.length);
    const j = Math.floor(k / cols);
    if (heights[k]! > sea && j > 0 && j < rows - 1) cities.add(k);
  }
  return [...cities];
}

/** Pinta el fondo (terreno, vida y ciudades de día) con su esquina en (x, y). */
function paintBase(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  p: Paintable,
  life: MapLife,
  cities: number[],
  heights: Float32Array,
  sea: number,
  x: number,
  y: number,
  cols: number,
  rows: number,
): void {
  const solid = p.cls === 'rocky';
  const hasMicrobes = !!life.stage && solid;
  const hasComplex = !!life.stage && life.stage !== 'microbes' && solid;
  const citySet = new Set(cities);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      const h = heights[k]!;
      let color = baseColor(p.type, h, sea, j, rows);
      const water = solid && h <= sea;
      if (water && hasMicrobes) color = h < sea - 0.08 ? '#1a6a7a' : '#2a8a8a';
      if (!water && hasComplex && h < sea + 0.25 && color !== '#e8f0ff') color = '#3a8a3a';
      if (citySet.has(k)) color = life.civColor ?? '#c8c8c8';
      ctx.fillStyle = color;
      ctx.fillRect(x + i * MAP_CELL, y + j * MAP_CELL, MAP_CELL, MAP_CELL);
    }
  }
}

/** Un lienzo fuera de pantalla donde guardar el fondo (null si no hay, como en Node). */
function offscreen(w: number, h: number): OffscreenCanvas | HTMLCanvasElement | null {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

/** El fondo de la ficha abierta: solo se repinta cuando cambia su clave. */
let cached: MapBase | null = null;

/** Veces que se ha repintado el fondo (para las pruebas de rendimiento). */
export let basePaints = 0;

function baseFor(p: Paintable, life: MapLife, cols: number, rows: number): MapBase {
  const key = mapKey(p, life, cols, rows);
  if (cached?.key === key) return cached;
  basePaints++;
  const heights = planetHeights(p.id, cols, rows);
  const sea = seaLevel(heights, seaFraction(p));
  const cities = chooseCities(p, life, heights, sea, cols, rows);
  const canvas = offscreen(cols * MAP_CELL, rows * MAP_CELL);
  const c = canvas?.getContext('2d') as
    CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (canvas && c) paintBase(c, p, life, cities, heights, sea, 0, 0, cols, rows);
  cached = { key, cities, heights, sea, image: canvas && c ? canvas : null };
  return cached;
}

/**
 * Dibuja el mini mapa en (x, y) con cols × rows casillas. El fondo se pinta una vez y se guarda;
 * en cada fotograma solo se añaden la noche (que avanza con `time`), las luces, el humo, los
 * satélites y las naves.
 */
export function drawPlanetMap(
  ctx: CanvasRenderingContext2D,
  p: Paintable,
  life: MapLife,
  x: number,
  y: number,
  cols: number,
  rows: number,
  time: number,
): void {
  const base = baseFor(p, life, cols, rows);
  if (base.image) ctx.drawImage(base.image, x, y);
  else paintBase(ctx, p, life, base.cities, base.heights, base.sea, x, y, cols, rows);

  // La noche: una franja de medio mapa que avanza (en dos trozos si da la vuelta).
  const w = cols * MAP_CELL;
  const h = rows * MAP_CELL;
  const start = Math.floor(((time * 0.04) % 1) * cols) * MAP_CELL;
  const half = Math.floor(cols / 2) * MAP_CELL;
  ctx.fillStyle = 'rgba(0, 0, 12, 0.6)';
  ctx.fillRect(x + start, y, Math.min(half, w - start), h);
  if (start + half > w) ctx.fillRect(x, y, start + half - w, h);
  const isNight = (i: number) => {
    const px = i * MAP_CELL;
    return px >= start ? px < start + half : px + w < start + half;
  };

  const list = base.cities;
  if (list.length === 0) return;
  const rel = life.stageIndex - life.civFrom;
  // Luces de noche: fuegos en Tribus y Metales, amarillas en Industrial, blancas después.
  ctx.fillStyle = rel <= 1 ? '#ff9a3a' : rel === 2 ? '#ffd65a' : '#ffffff';
  for (const k of list) {
    if (isNight(k % cols))
      ctx.fillRect(x + (k % cols) * MAP_CELL, y + Math.floor(k / cols) * MAP_CELL, 1, 1);
  }
  // Humo en la era industrial: un pixel gris que sube y se va.
  if (rel >= 2) {
    ctx.fillStyle = 'rgba(160, 160, 160, 0.7)';
    list.forEach((k, n) => {
      const rise = (time * 2 + n) % 3;
      ctx.fillRect(x + (k % cols) * MAP_CELL + 1, y + Math.floor(k / cols) * MAP_CELL - rise, 1, 1);
    });
  }
  // Satélites en Electrónica: puntitos que cruzan el mapa.
  if (rel >= 3) {
    ctx.fillStyle = '#ffffff';
    for (let s = 0; s < 2; s++) {
      const u = (time * (0.15 + s * 0.07) + s * 0.5) % 1;
      ctx.fillRect(x + Math.floor(u * w), y + (s ? h - 2 : 1), 1, 1);
    }
  }
  // Naves en Espacial: salen de una ciudad hacia arriba.
  if (rel >= 5) {
    const k = list[Math.floor(time) % list.length]!;
    const up = (time % 1) * h;
    ctx.fillStyle = life.civColor ?? '#ffffff';
    ctx.fillRect(x + (k % cols) * MAP_CELL, y + Math.floor(k / cols) * MAP_CELL - up, 1, 2);
  }
}
