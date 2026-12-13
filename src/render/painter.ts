// Lo que necesitan las capas de la escena para dibujar, sin saber con qué: el Canvas 2D de siempre
// (canvas/CanvasPainter.ts) o Pixi (pixi/region/PixiPainter.ts). Así cada capa se escribe una vez y
// los dos renders dibujan lo mismo (la paridad de docs/render-paridad.md sale de aquí). Coordenadas
// en píxeles de la resolución lógica; colores como hex #rrggbb (Pixi los ajusta a la paleta).
import type { GasGrid } from '../sim/gas';
import type { Camera } from './camera';
import type { TextAlign } from './font';

/** Una imagen hecha por código y guardada en caché (hoy, el disco con halo de una estrella). */
export interface StarSpriteSpec {
  color: string;
  radiusPx: number;
  light: number;
  haloScale: number;
}

/**
 * En qué capa cae lo que se dibuja. Canvas las ignora; Pixi las separa: al halo (`glow`) le llegará
 * el bloom, la sombra (`shade`, la noche) oscurece multiplicando con el rol `night.shade` y la luz
 * (`light`, ventanas y farolas) se suma a lo de debajo.
 */
export type PaintLayer = 'base' | 'glow' | 'shade' | 'light';

/** Una imagen de una sola tinta hecha por código (las nubes): transparencia 0..255 por píxel. */
export interface MaskImage {
  /** Cambia si cambia la imagen (sirve de clave de la caché). */
  key: string;
  w: number;
  h: number;
  alpha: Uint8Array;
}

/**
 * Lo poco del contexto 2D que usan las capas «de puntos» (planetas, choques, bólidos, alarmas,
 * fogonazos): color, transparencia y rectángulos. En Canvas es el contexto de verdad; en Pixi, un
 * adaptador que convierte cada fillRect en un rect del Painter.
 */
export interface PixelCtx {
  fillStyle: string | CanvasGradient | CanvasPattern;
  globalAlpha: number;
  fillRect(x: number, y: number, w: number, h: number): void;
}

/** Un color CSS (#rrggbb o rgb/rgba) como hex y transparencia. null si no se entiende. */
export function parseCssColor(css: string): { hex: string; alpha: number } | null {
  if (/^#[0-9a-f]{6}$/i.test(css)) return { hex: css.toLowerCase(), alpha: 1 };
  if (/^#[0-9a-f]{3}$/i.test(css)) {
    const [r, g, b] = css.slice(1);
    return { hex: `#${r}${r}${g}${g}${b}${b}`.toLowerCase(), alpha: 1 };
  }
  const m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(
    css,
  );
  if (!m) return null;
  const hex = [m[1], m[2], m[3]]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(Number(v))))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
  return { hex: `#${hex}`, alpha: m[4] === undefined ? 1 : Math.max(0, Math.min(1, Number(m[4]))) };
}

/**
 * Franjas horizontales [x, y, ancho] que llenan el anillo entre r0 y r1 alrededor de (cx, cy), en
 * píxeles enteros: dos por fila donde la fila cruza el agujero, una donde no.
 */
export function annulusSpans(
  cx: number,
  cy: number,
  r0: number,
  r1: number,
): Array<[number, number, number]> {
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);
  const outer = Math.max(0, r1);
  const inner = Math.max(0, r0);
  const out: Array<[number, number, number]> = [];
  for (let dy = -Math.floor(outer); dy <= Math.floor(outer); dy++) {
    const wo = Math.floor(Math.sqrt(outer * outer - dy * dy));
    const wi = Math.abs(dy) < inner ? Math.ceil(Math.sqrt(inner * inner - dy * dy)) : 0;
    if (wi === 0) {
      out.push([x0 - wo, y0 + dy, wo * 2 + 1]);
    } else if (wo >= wi) {
      out.push([x0 - wo, y0 + dy, wo - wi + 1]);
      out.push([x0 + wi, y0 + dy, wo - wi + 1]);
    }
  }
  return out;
}

export interface Painter {
  /** Rectángulo relleno. alpha de 0 a 1. */
  rect(x: number, y: number, w: number, h: number, color: string, alpha?: number): void;
  /** Disco de estrella con halo, centrado en (cx, cy). */
  star(spec: StarSpriteSpec, cx: number, cy: number): void;
  /** Texto con la fuente 3 × 5; (x, y) es el borde superior. */
  text(text: string, x: number, y: number, color: string, align?: TextAlign, alpha?: number): void;
  /** Anillo relleno entre los radios r0 y r1 (zona templada, órbitas prohibidas). */
  annulus(cx: number, cy: number, r0: number, r1: number, color: string, alpha?: number): void;
  /** Para las capas de puntos que dibujan con fillStyle/globalAlpha/fillRect. */
  pixels(): PixelCtx;
  /** La niebla del gas, entera, colocada según la cámara. */
  gas(gas: GasGrid, camera: Camera): void;
  /** Cambia la capa de lo que venga después. */
  layer(layer: PaintLayer): void;
  /** Una imagen de una tinta, estirada a w × h. false si este render no puede (Node). */
  mask(
    image: MaskImage,
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    alpha?: number,
  ): boolean;
  /**
   * Un tile de la hoja (nombre de data/tileset.json) de `size` píxeles, teñido. false si este render
   * no tiene tiles (Canvas): quien llama dibuja entonces sus puntos de siempre.
   */
  tile(name: string, x: number, y: number, size: number, color: string, alpha?: number): boolean;
  /**
   * Una imagen a color de art/ (ruta desde la raíz, render/spriteUrls.ts), sin teñir, escalada por
   * `scale`, centrada en `cx` y con su última fila sobre `bottom`. false si aún no está cargada o
   * este render no tiene imágenes (Node): quien llama dibuja entonces otra cosa.
   */
  sprite(
    path: string,
    cx: number,
    bottom: number,
    scale: number,
    alpha?: number,
    opts?: SpriteOpts,
  ): boolean;
}

/** Colores de una imagen cambiados por otros (`key` los distingue en la caché). */
export interface ColorSwap {
  key: string;
  pairs: ReadonlyArray<readonly [string, string]>;
}

/**
 * Cómo dibujar un sprite que se mueve (personas, fase 11): estirado sx × sy desde el pie (el
 * salto), volteado en horizontal y con colores cambiados (piel, pelo y ojos de cada persona).
 */
export interface SpriteOpts {
  sx?: number;
  sy?: number;
  flip?: boolean;
  swap?: ColorSwap;
}
