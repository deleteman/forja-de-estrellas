// El aspecto de una persona de la superficie (fase 11, hito 4): su sprite de art/personajes/ por
// raza y etapa (data/people.json `sprites`, el de detalle en la carpeta de `detailDir`) y los colores
// de la imagen que se cambian por los suyos (`swap`): la sombra de la piel y la luz del pelo
// guardan la misma relación con su color que en el dibujo (también los tonos de `skin.more`, como la
// luz y la nariz de los grises); la barba de pocos días, entre los dos. Sin pelo en la plantilla
// (grises), solo piel y ojos.
import { PEOPLE, type PeopleData } from '../../sim/people/peopleData';
import type { ColorSwap } from '../painter';

/** La imagen de una raza en una etapa (null si no tiene: se dibuja con bloques). */
export function personSprite(
  race: string,
  stage: string,
  detail: boolean,
  data: PeopleData = PEOPLE,
): string | null {
  const path = data.sprites[race]?.[stage];
  if (!path) return null;
  if (!detail) return path;
  for (const [small, big] of Object.entries(data.detailDir)) {
    if (path.startsWith(small)) return big + path.slice(small.length);
  }
  return null;
}

function rgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function hex([r, g, b]: readonly number[]): string {
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${c(r!)}${c(g!)}${c(b!)}`;
}

/** `color` con la misma relación (canal a canal) que tiene `to` con `from` en el dibujo. */
export function relate(color: string, from: string, to: string): string {
  const c = rgb(color);
  const a = rgb(from);
  const b = rgb(to);
  if (!c || !a || !b) return color;
  return hex(c.map((v, i) => (a[i]! > 0 ? (v * b[i]!) / a[i]! : b[i]!)));
}

/** Mezcla de dos colores (t = 0: a; 1: b). */
export function mixHex(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  if (!x || !y) return a;
  return hex(x.map((v, i) => v + (y[i]! - v) * t));
}

/** Los colores de una persona en su sprite (null si su raza no tiene plantilla de colores). */
export function personSwap(
  race: string,
  who: { skin: string; hair: string; eyes: string },
  data: PeopleData = PEOPLE,
): ColorSwap | null {
  const t = data.swap[race];
  if (!t) return null;
  const pairs: Array<[string, string]> = [
    [t.skin.light, who.skin],
    [t.skin.shadow, relate(who.skin, t.skin.light, t.skin.shadow)],
    ...(t.skin.more ?? []).map((c): [string, string] => [c, relate(who.skin, t.skin.light, c)]),
    [t.eyes, who.eyes],
  ];
  if (who.hair && t.hair) {
    pairs.push(
      [t.hair.base, who.hair],
      [t.hair.light, relate(who.hair, t.hair.base, t.hair.light)],
    );
    if (t.stubble) pairs.push([t.stubble, mixHex(who.skin, who.hair, 0.5)]);
  }
  return { key: `${who.skin}${who.hair}${who.eyes}`, pairs };
}
