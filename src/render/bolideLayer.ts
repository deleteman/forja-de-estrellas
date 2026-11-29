// Cometas y asteroides lanzados a un planeta, en la vista de sistema: el viaje desde fuera del
// sistema, el choque y el golpe. Se distinguen a simple vista:
// - el cometa es una cabeza de hielo blanca con su coma y dos colas (iones azules, recta; polvo
//   claro, curvada) que apuntan siempre lejos de la estrella; al chocar levanta vapor de agua.
// - el asteroide es una roca irregular que da vueltas, del color de la familia del elemento que
//   lleva, con estela de polvo de ese color; se pone al rojo al llegar y al chocar lanza
//   escombros de su color y deja un cráter brillante unos instantes.
// Cada tipo es una entrada de BOLIDE_LOOKS. Solo dibuja: la simulación está en sim/bolides.ts.
import familiesJson from '../../data/families.json';
import type { Rules } from '../rules/config';
import { elementByZ } from '../rules/elements';
import { bolideProgress, type Bolide } from '../sim/bolides';
import { findPlanet } from '../sim/planets';
import type { World } from '../sim/state';
import { mixColor } from './surfaceScene';
import { bodyOnScreen } from './moonView';
import type { SystemFrame } from './systemGeometry';
import type { PixelCtx } from './painter';

const FAMILIES = familiesJson as Record<string, { color: string }>;

/** Color de roca de un asteroide sin elemento conocido. */
const ROCK = '#8a7458';
/** Píxeles más allá de la última órbita desde donde llegan los bólidos. */
const ENTRY_PX = 30;
/** Ángulo áureo: cada bólido llega desde una dirección distinta, sin azar. */
const GOLDEN = 2.399963;

/** El color de un asteroide: el de la familia de su elemento (roca si no se sabe). */
export function bolideColor(b: Pick<Bolide, 'z'>): string {
  const el = b.z === null ? undefined : elementByZ(b.z);
  return (el && FAMILIES[el.family]?.color) || ROCK;
}

type Point = [number, number];

/** De dónde sale el bólido: fuera de la última órbita, en una dirección fija por su id. */
export function bolideStart(b: Pick<Bolide, 'id'>, f: SystemFrame): Point {
  const a = b.id * GOLDEN + 0.7;
  const r = f.rMax + ENTRY_PX;
  return [f.cx + Math.cos(a) * r, f.cy + Math.sin(a) * r];
}

/**
 * Dónde está en el viaje (k = 0 al salir, 1 al llegar): una curva que cae hacia el planeta,
 * cada vez más deprisa.
 */
export function bolidePoint(start: Point, end: Point, travel: number): Point {
  // Casi recto al principio y acelerando al final, como algo que cae.
  const k = 0.45 * travel + 0.55 * travel * travel;
  // Punto de control desviado a un lado: el bólido llega en curva, no en línea recta.
  const mx = (start[0] + end[0]) / 2;
  const my = (start[1] + end[1]) / 2;
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const c: Point = [mx - dy * 0.25, my + dx * 0.25];
  const u = 1 - k;
  return [
    u * u * start[0] + 2 * u * k * c[0] + k * k * end[0],
    u * u * start[1] + 2 * u * k * c[1] + k * k * end[1],
  ];
}

function dot(ctx: PixelCtx, x: number, y: number, color: string, size = 1): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), size, size);
}

/** Lo que necesita cada aspecto para dibujar el viaje y el golpe. */
export interface BolideScene {
  b: Bolide;
  /** Posición actual, la de un momento antes (para la dirección) y la del planeta. */
  at: Point;
  before: Point;
  planet: Point;
  planetR: number;
  star: Point;
  travel: number;
  clock: number;
}

export interface BolideLook {
  drawFlight(ctx: PixelCtx, s: BolideScene): void;
  /** a: 0–1 del golpe; `from`: dirección (unitaria) desde la que llegó. */
  drawHit(ctx: PixelCtx, s: BolideScene, a: number, from: Point): void;
}

function unit(dx: number, dy: number): Point {
  const d = Math.hypot(dx, dy) || 1;
  return [dx / d, dy / d];
}

/** Partículas en círculo alrededor de un punto. */
function ring(
  ctx: PixelCtx,
  [x, y]: Point,
  radius: number,
  n: number,
  spin: number,
  colors: readonly string[],
): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + spin;
    dot(ctx, x + Math.cos(a) * radius, y + Math.sin(a) * radius, colors[i % colors.length]!);
  }
}

const COMET: BolideLook = {
  drawFlight(ctx, s) {
    const [x, y] = s.at;
    // Las colas apuntan lejos de la estrella, y son más largas cuanto más cerca está.
    const [ax, ay] = unit(x - s.star[0], y - s.star[1]);
    const [mx, my] = unit(s.at[0] - s.before[0], s.at[1] - s.before[1]);
    const len = 16 + 8 * s.travel;
    for (let i = 1; i <= len; i++) {
      const t = i / len;
      ctx.globalAlpha = 0.95 * (1 - t * 0.85);
      // Cola de iones: recta y azul.
      dot(ctx, x + ax * i, y + ay * i, '#7ab8ff');
      // Cola de polvo: se curva hacia atrás del camino, más ancha y clara.
      const bend = t * t * 6;
      dot(ctx, x + ax * i * 0.8 - mx * bend, y + ay * i * 0.8 - my * bend, '#f0e8d0');
      if (i % 3 === 0)
        dot(ctx, x + ax * i * 0.8 - mx * bend + ay, y + ay * i * 0.8 - my * bend - ax, '#c8c0a8');
    }
    ctx.globalAlpha = 0.6 + 0.3 * Math.sin(s.clock * 12);
    // La coma: un halo azulado en cruz alrededor de la cabeza.
    for (const [ox, oy] of [
      [-1, 0],
      [2, 0],
      [0, -1],
      [0, 2],
      [1, -1],
      [1, 2],
      [-1, 1],
      [2, 1],
    ]) {
      dot(ctx, x - 0.5 + ox!, y - 0.5 + oy!, '#bfe6ff');
    }
    ctx.globalAlpha = 1;
    dot(ctx, x - 0.5, y - 0.5, '#ffffff', 2);
  },
  drawHit(ctx, s, a, from) {
    const fade = 1 - a;
    const contact: Point = [s.planet[0] - from[0] * s.planetR, s.planet[1] - from[1] * s.planetR];
    if (a < 0.2) {
      ctx.globalAlpha = 1 - a / 0.2;
      ring(ctx, contact, 1 + a * 15, 10, 0, ['#ffffff']);
    }
    ctx.globalAlpha = Math.max(0, fade);
    // Vapor de agua: una nube que se abre alrededor del planeta y lo envuelve.
    ring(ctx, s.planet, s.planetR + 2 + a * 8, 20, s.clock * 2, ['#cfe8ff', '#7ab8ff', '#ffffff']);
    ring(ctx, s.planet, s.planetR + 1, 12, -s.clock * 3, ['#7ab8ff']);
    // Gotas que salen del punto del choque y vuelven a caer.
    for (let i = 0; i < 6; i++) {
      const ang = Math.atan2(-from[1], -from[0]) + (i - 2.5) * 0.35;
      const h = Math.sin(a * Math.PI) * (5 + (i % 3) * 2);
      dot(ctx, contact[0] - Math.cos(ang) * h, contact[1] - Math.sin(ang) * h, '#cfe8ff');
    }
    ctx.globalAlpha = 1;
  },
};

/** Tres siluetas de roca (3 × 3 con huecos) que se alternan: parece que da vueltas. */
const ROCK_SHAPES: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>> = [
  // [x, y, tono]: 0 luz, 1 color, 2 sombra
  [
    [0, 0, 0],
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, 1],
    [2, 1, 2],
    [1, 2, 2],
    [2, 2, 2],
  ],
  [
    [1, 0, 0],
    [2, 0, 1],
    [0, 1, 1],
    [1, 1, 1],
    [2, 1, 2],
    [0, 2, 2],
    [1, 2, 2],
  ],
  [
    [0, 0, 0],
    [1, 0, 1],
    [2, 0, 1],
    [0, 1, 1],
    [1, 1, 2],
    [1, 2, 2],
    [2, 1, 2],
  ],
];

const ASTEROID: BolideLook = {
  drawFlight(ctx, s) {
    const color = bolideColor(s.b);
    const tones = [mixColor(color, '#ffffff', 0.45), color, mixColor(color, '#000000', 0.55)];
    const [x, y] = s.at;
    const [mx, my] = unit(s.at[0] - s.before[0], s.at[1] - s.before[1]);
    // Estela de polvo de su color, corta.
    for (let i = 2; i <= 7; i++) {
      ctx.globalAlpha = 0.7 - i * 0.08;
      dot(ctx, x - mx * i * 1.3 + ((i * 7) % 3) - 1, y - my * i * 1.3, tones[i % 2 ? 1 : 2]!);
    }
    // Al final del viaje se pone al rojo: un brillo naranja por delante.
    if (s.travel > 0.75) {
      ctx.globalAlpha = (s.travel - 0.75) / 0.25;
      dot(ctx, x + mx * 2, y + my * 2, '#ffd65a');
      dot(ctx, x - 1 + mx, y + my * 1.5 - 1, '#ff8a3a');
      dot(ctx, x + 1 + mx * 1.5, y + my, '#ff8a3a');
    }
    ctx.globalAlpha = 1;
    const shape = ROCK_SHAPES[Math.floor(s.clock * 8 + s.b.id) % ROCK_SHAPES.length]!;
    for (const [ox, oy, tone] of shape) dot(ctx, x - 1 + ox, y - 1 + oy, tones[tone]!);
  },
  drawHit(ctx, s, a, from) {
    const color = bolideColor(s.b);
    const fade = 1 - a;
    const contact: Point = [s.planet[0] - from[0] * s.planetR, s.planet[1] - from[1] * s.planetR];
    if (a < 0.25) {
      ctx.globalAlpha = 1 - a / 0.25;
      ring(ctx, contact, 1 + a * 14, 14, 0, ['#ffffff', '#ffd65a']);
    }
    ctx.globalAlpha = Math.max(0, fade);
    // Escombros de su color y chispas que salen del punto del choque hacia atrás.
    const back = Math.atan2(-from[1], -from[0]);
    for (let i = 0; i < 20; i++) {
      const ang = back + (((i * 0.618) % 1) - 0.5) * 2.6;
      const d = 2 + Math.sqrt(a) * (8 + (i % 5) * 3);
      dot(
        ctx,
        contact[0] + Math.cos(ang) * d,
        contact[1] + Math.sin(ang) * d,
        i % 3 ? color : '#ff8a3a',
      );
    }
    // Una nube de polvo de su color que rodea el planeta.
    ring(ctx, s.planet, s.planetR + 1 + a * 3, 14, s.clock, [color]);
    // El cráter: brilla del color del elemento sobre el planeta y se apaga.
    ctx.globalAlpha = Math.max(0, fade * 1.2 - 0.2);
    dot(ctx, contact[0] + from[0] - 0.5, contact[1] + from[1] - 0.5, color, 2);
    ctx.globalAlpha = 1;
  },
};

export const BOLIDE_LOOKS: Record<string, BolideLook> = { comet: COMET, asteroid: ASTEROID };

/** Dibuja los bólidos que van a planetas de esta estrella. */
export function drawBolides(
  ctx: PixelCtx,
  world: World,
  hostId: number,
  orbitClock: number,
  clock: number,
  f: SystemFrame,
  rules: Rules,
): void {
  for (const b of world.bolides) {
    if (b.hostId !== hostId) continue;
    const p = findPlanet(world, b.planetId);
    const look = BOLIDE_LOOKS[b.kind];
    if (!p || !look) continue;
    // Planeta o luna: adonde se ve el cuerpo al que se lanzó.
    const on = bodyOnScreen(world, p, orbitClock, f, rules);
    if (!on) continue;
    const planet: Point = [on.x, on.y];
    const start = bolideStart(b, f);
    const { travel, aftermath } = bolideProgress(b, rules);
    const s: BolideScene = {
      b,
      at: bolidePoint(start, planet, travel),
      before: bolidePoint(start, planet, Math.max(0, travel - 0.05)),
      planet,
      planetR: on.r,
      star: [f.cx, f.cy],
      travel,
      clock,
    };
    if (aftermath === null) {
      look.drawFlight(ctx, s);
    } else {
      const last = bolidePoint(start, planet, 0.95);
      look.drawHit(ctx, s, aftermath, unit(planet[0] - last[0], planet[1] - last[1]));
    }
  }
}
