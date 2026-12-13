// Los objetos del suelo a 48 px (fase 11, paso 3 de docs/fases/fase-11-suelo48.md): cada nombre de
// data/tileset.json `names` que tenga dibujo en art/terreno/objetos/<nombre>.png se pinta con él, a
// color y sin teñir; lo que aún no tiene dibujo (caminos, iconos de ciudad) sigue con Kenney.
// Puro: no importa pixi.js.

/** Carpeta de los dibujos: el nombre del archivo es el de tileset.json `names`. */
export const OBJECTS_DIR = 'art/terreno/objetos/';

/**
 * Texeles que la base del objeto queda por encima del borde de abajo de la casilla (lo mismo que la
 * hoja objetos-vista.png de scripts/sprites/terreno.py).
 */
export const BASE_LIFT = 2;

/** El nombre de un objeto a partir de la ruta de su PNG (null si no está en la carpeta). */
export function objectName(path: string): string | null {
  const i = path.lastIndexOf(OBJECTS_DIR);
  if (i < 0 || !path.endsWith('.png')) return null;
  const name = path.slice(i + OBJECTS_DIR.length, -4);
  return name && !name.includes('/') ? name : null;
}

/**
 * El objeto a color en pantalla (lo que se mueve, como el barco): desde que se empieza a ver el suelo
 * a 48 px (`lod.detail.fadeFrom`), con la casilla de `size` px. Por debajo, el tile de Kenney.
 */
export function objectOnScreen(size: number, fadeFrom: number): boolean {
  return size > fadeFrom;
}

/**
 * Dónde y a qué tamaño va en pantalla un objeto de w × h texeles dibujado para una casilla de `tile`
 * texeles, si la casilla mide `size` px y empieza en (x, y): el mismo sitio que en el horneado.
 */
export function objectRect(
  w: number,
  h: number,
  tile: number,
  x: number,
  y: number,
  size: number,
): { x: number; y: number; w: number; h: number } {
  const k = size / tile;
  const at = propSpot(w, h, tile);
  return {
    x: Math.round(x + at.x * k),
    y: Math.round(y + at.y * k),
    w: Math.max(1, Math.round(w * k)),
    h: Math.max(1, Math.round(h * k)),
  };
}

/**
 * Dónde va un objeto de w × h texeles en una casilla de `cell` texeles: centrado a lo ancho y con la
 * base BASE_LIFT por encima del borde de abajo (sin salirse por arriba si es tan alto como la casilla).
 */
export function propSpot(w: number, h: number, cell: number): { x: number; y: number } {
  return {
    x: Math.floor((cell - w) / 2),
    y: Math.max(0, cell - h - BASE_LIFT),
  };
}
