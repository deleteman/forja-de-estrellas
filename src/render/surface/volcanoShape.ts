// Forma de los volcanes (puro): cada mancha de casillas de volcán es una sola montaña, no una
// casilla con su conito. La altura de cada casilla sale de lo lejos que está del borde de la
// mancha; la cima es la más alta, con un cráter de lava, y unas coladas bajan de ella por la
// ladera. La luz viene del noroeste. Sale del mapa (nada se guarda) y se calcula una vez por mapa.
import { biomeIndex, type SurfaceMap } from '../../rules/surface';
import { tileHash } from '../../rules/surfaceDecor';
import { LIFE_LOOK } from '../../rules/surfaceLife';
import { mixColor, type SurfaceScene } from '../surfaceScene';

const VOLCANO = biomeIndex('volcano');
const DIAG = Math.SQRT2;

/** Qué es cada casilla de un volcán. */
export const PART = { none: 0, slope: 1, rim: 2, lava: 3, flow: 4, crust: 5 } as const;

/** Un volcán: su cima, cuántas casillas tiene y lo alto que es (distancia del borde a la cima). */
export interface Volcano {
  summit: number;
  tiles: number;
  height: number;
}

export interface VolcanoShape {
  /** 0 en el borde, 1 en la cima. */
  rise: Float32Array;
  /** −1 a la sombra (ladera del sureste), 1 a la luz (ladera del noroeste). */
  lit: Float32Array;
  part: Uint8Array;
  /** Hacia dónde baja la colada en esa casilla (índice en STEPS), o −1. */
  flowDir: Int8Array;
  volcanoes: Volcano[];
}

/** Las ocho vecinas: [dx, dy, peso]. */
export const STEPS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, DIAG],
  [-1, 1, DIAG],
  [1, -1, DIAG],
  [-1, -1, DIAG],
];

/** Vecina de k a (dx, dy), dando la vuelta a lo ancho; −1 fuera del mapa por arriba o abajo. */
function neighbor(cols: number, rows: number, k: number, dx: number, dy: number): number {
  const y = Math.floor(k / cols) + dy;
  if (y < 0 || y >= rows) return -1;
  const x = ((((k % cols) + dx) % cols) + cols) % cols;
  return y * cols + x;
}

type ShapeMap = Pick<SurfaceMap, 'cols' | 'rows' | 'biome'>;

/** La forma de todos los volcanes del mapa. */
export function volcanoShape(map: ShapeMap): VolcanoShape {
  const { cols, rows, biome } = map;
  const n = cols * rows;
  const isV = (k: number) => k >= 0 && biome[k] === VOLCANO;
  const dist = new Float32Array(n);
  const rise = new Float32Array(n);
  const lit = new Float32Array(n);
  const part = new Uint8Array(n);
  const flowDir = new Int8Array(n).fill(-1);
  const volcanoes: Volcano[] = [];

  // Distancia al borde: la vecina de fuera más cercana (1 de lado, √2 en diagonal) y después se
  // relaja hacia dentro hasta que no cambia.
  const all: number[] = [];
  for (let k = 0; k < n; k++) {
    if (!isV(k)) continue;
    all.push(k);
    let d = Infinity;
    for (const [dx, dy, w] of STEPS) if (!isV(neighbor(cols, rows, k, dx, dy))) d = Math.min(d, w);
    dist[k] = d;
  }
  for (let changed = true; changed;) {
    changed = false;
    for (const k of all) {
      for (const [dx, dy, w] of STEPS) {
        const j = neighbor(cols, rows, k, dx, dy);
        if (isV(j) && dist[j]! + w < dist[k]! - 1e-6) {
          dist[k] = dist[j]! + w;
          changed = true;
        }
      }
    }
  }

  // Manchas (vecinas de lado) y, en cada una, su cima.
  const group = new Int32Array(n).fill(-1);
  for (const start of all) {
    if (group[start]! >= 0) continue;
    const id = volcanoes.length;
    const members: number[] = [start];
    group[start] = id;
    for (let i = 0; i < members.length; i++) {
      for (const [dx, dy] of STEPS.slice(0, 4)) {
        const j = neighbor(cols, rows, members[i]!, dx, dy);
        if (isV(j) && group[j]! < 0) {
          group[j] = id;
          members.push(j);
        }
      }
    }
    let summit = members[0]!;
    for (const k of members) if (dist[k]! > dist[summit]! + 1e-6) summit = k;
    const height = dist[summit]!;
    volcanoes.push({ summit, tiles: members.length, height });
    shapeOne(map, members, summit, height, dist, rise, lit, part, flowDir);
  }
  return { rise, lit, part, flowDir, volcanoes };
}

function shapeOne(
  map: ShapeMap,
  members: number[],
  summit: number,
  height: number,
  dist: Float32Array,
  rise: Float32Array,
  lit: Float32Array,
  part: Uint8Array,
  flowDir: Int8Array,
): void {
  const { cols, rows } = map;
  const d = (k: number) => (k >= 0 && map.biome[k] === VOLCANO ? dist[k]! : 0);
  const sx = summit % cols;
  const sy = Math.floor(summit / cols);
  // El cráter: un cuarto de la altura, al menos la casilla de la cima.
  const crater = Math.max(0.5, height * 0.3);
  for (const k of members) {
    rise[k] = height > 0 ? dist[k]! / height : 1;
    // Pendiente: sube hacia el sureste = la ladera mira al noroeste, a la luz.
    const gx = d(neighbor(cols, rows, k, 1, 0)) - d(neighbor(cols, rows, k, -1, 0));
    const gy = d(neighbor(cols, rows, k, 0, 1)) - d(neighbor(cols, rows, k, 0, -1));
    // Coseno entre la pendiente y la luz: cambia poco a poco alrededor de la montaña.
    const g = Math.hypot(gx, gy);
    lit[k] = g > 0 ? (gx + gy) / (Math.SQRT2 * g) : 0;
    let dx = Math.abs((k % cols) - sx);
    if (dx > cols / 2) dx = cols - dx;
    const r = Math.hypot(dx, Math.floor(k / cols) - sy);
    part[k] =
      r <= crater * 0.55 ? PART.lava : r <= crater + 0.5 && height >= 2 ? PART.rim : PART.slope;
  }
  part[summit] = PART.lava;
  if (height < 2) return;

  // Coladas: bajan de la cima por la vecina que más baja en su dirección, hasta el borde.
  const flows = Math.min(4, 1 + Math.floor(height / 2));
  for (let f = 0; f < flows; f++) {
    const angle = tileHash(cols, summit, f, 41) * Math.PI * 2;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const fresh = f === 0;
    let k = summit;
    for (let guard = 0; guard < height * 4; guard++) {
      let best = -1;
      let bestScore = -Infinity;
      let bestStep = -1;
      STEPS.forEach(([sdx, sdy, w], i) => {
        const j = neighbor(cols, rows, k, sdx, sdy);
        if (j < 0 || map.biome[j] !== VOLCANO || dist[j]! > dist[k]! + 1e-6) return;
        const drop = (dist[k]! - dist[j]!) / w;
        const score = ((sdx * ux + sdy * uy) / w) * 0.7 + drop;
        if (score > bestScore) {
          bestScore = score;
          best = j;
          bestStep = i;
        }
      });
      if (best < 0) break;
      flowDir[k] = bestStep;
      if (part[best] === PART.slope || part[best] === PART.crust) {
        part[best] = fresh ? PART.flow : PART.crust;
        flowDir[best] = bestStep;
      }
      k = best;
      if (dist[k]! <= 1) break;
    }
  }
}

const cache = new WeakMap<SurfaceScene, VolcanoShape>();

/** La forma de los volcanes de la escena, calculada una vez por escena (como sceneTiles). */
export function volcanoShapeOf(scene: SurfaceScene): VolcanoShape {
  let shape = cache.get(scene);
  if (!shape) cache.set(scene, (shape = volcanoShape(scene.map)));
  return shape;
}

/** Ceniza: la roca del volcán aclarada con el gris del humo (la ladera a la luz). */
const ASH = mixColor(LIFE_LOOK.volcanoRock, LIFE_LOOK.smoke, 0.7);
const SHADOW = mixColor(LIFE_LOOK.volcanoRock, '#000000', 0.35);
const CRUST = mixColor(LIFE_LOOK.volcanoLava, LIFE_LOOK.volcanoRock, 0.5);

/** Color de la casilla k de un volcán (null si no es de un volcán). `jitter` (0-1) da grano. */
export function volcanoColor(shape: VolcanoShape, k: number, jitter = 0.5): string | null {
  const p = shape.part[k]!;
  if (p === PART.none) return null;
  if (p === PART.lava)
    return shape.rise[k]! >= 0.999 ? LIFE_LOOK.volcanoGlow : LIFE_LOOK.volcanoLava;
  if (p === PART.flow) return LIFE_LOOK.volcanoLava;
  if (p === PART.crust) return CRUST;
  if (p === PART.rim) return mixColor(ASH, LIFE_LOOK.smoke, 0.25);
  return slopeColor(shape, k, jitter);
}

/** Ladera: a la luz, ceniza; a la sombra, roca oscura; más clara cuanto más alta. */
export function slopeColor(shape: VolcanoShape, k: number, jitter = 0.5): string {
  const t = Math.max(
    0,
    Math.min(1, 0.45 + shape.lit[k]! * 0.42 + (shape.rise[k]! - 0.5) * 0.3 + (jitter - 0.5) * 0.12),
  );
  return t >= 0.5
    ? mixColor(LIFE_LOOK.volcanoRock, ASH, (t - 0.5) * 2)
    : mixColor(SHADOW, LIFE_LOOK.volcanoRock, t * 2);
}
