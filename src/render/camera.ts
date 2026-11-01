// Cámara: traduce entre celdas del mapa y píxeles de pantalla, con zoom y desplazamiento.
import { CELL_PX } from '../rules/stars';
import { VIEW_H, VIEW_W } from './screen';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 6;

export class Camera {
  /** Celda que queda en la esquina superior izquierda de la pantalla. */
  x = 0;
  y = 0;
  zoom = 1;

  constructor(
    private readonly cols: number,
    private readonly rows: number,
  ) {
    this.clamp();
  }

  /**
   * Zoom mínimo: el que hace que el mapa cubra toda la pantalla (nunca menos de MIN_ZOOM). En una
   * pantalla más alargada que el mapa, el mapa llena el ancho y lo que sobra arriba o abajo se ve
   * arrastrando.
   */
  get minZoom(): number {
    return Math.max(MIN_ZOOM, VIEW_W / (this.cols * CELL_PX), VIEW_H / (this.rows * CELL_PX));
  }

  /** Píxeles de pantalla por celda. */
  get cellPx(): number {
    return CELL_PX * this.zoom;
  }

  toScreen(wx: number, wy: number): [number, number] {
    return [(wx - this.x) * this.cellPx, (wy - this.y) * this.cellPx];
  }

  toWorld(sx: number, sy: number): [number, number] {
    return [sx / this.cellPx + this.x, sy / this.cellPx + this.y];
  }

  /** Mueve la cámara en píxeles de pantalla (arrastrar con dos dedos). */
  panBy(dsx: number, dsy: number): void {
    this.x -= dsx / this.cellPx;
    this.y -= dsy / this.cellPx;
    this.clamp();
  }

  /** Pone el punto (wx, wy) del mapa en el centro de la pantalla (lo que se pueda). */
  centerOn(wx: number, wy: number): void {
    this.x = wx - VIEW_W / this.cellPx / 2;
    this.y = wy - VIEW_H / this.cellPx / 2;
    this.clamp();
  }

  /** Cambia el zoom dejando quieto el punto de pantalla (sx, sy). */
  zoomAt(sx: number, sy: number, zoom: number): void {
    const [wx, wy] = this.toWorld(sx, sy);
    this.zoom = Math.min(Math.max(MAX_ZOOM, this.minZoom), Math.max(this.minZoom, zoom));
    this.x = wx - sx / this.cellPx;
    this.y = wy - sy / this.cellPx;
    this.clamp();
  }

  /** Mantiene el mapa cubriendo toda la pantalla (o centrado si cabe entero). */
  clamp(): void {
    if (this.zoom < this.minZoom) {
      // La pantalla ha crecido: se acerca lo justo para seguir cubriéndola, sin mover el centro.
      const cx = this.x + VIEW_W / this.cellPx / 2;
      const cy = this.y + VIEW_H / this.cellPx / 2;
      this.zoom = this.minZoom;
      this.x = cx - VIEW_W / this.cellPx / 2;
      this.y = cy - VIEW_H / this.cellPx / 2;
    }
    const viewW = VIEW_W / this.cellPx;
    const viewH = VIEW_H / this.cellPx;
    this.x = viewW >= this.cols ? (this.cols - viewW) / 2 : clamp(this.x, 0, this.cols - viewW);
    this.y = viewH >= this.rows ? (this.rows - viewH) / 2 : clamp(this.y, 0, this.rows - viewH);
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
