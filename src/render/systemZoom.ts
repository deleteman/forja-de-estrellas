// Zoom de la vista de sistema: agranda las órbitas alrededor de un punto (pellizco o rueda) y deja
// moverse arrastrando. Los planetas y la estrella también crecen, pero más despacio que las órbitas
// (zoom^BODY_GROWTH) para que no se pisen. Puro: transforma el marco de la vista, no dibuja.
import type { SystemFrame } from './systemGeometry';

export const SYSTEM_MIN_ZOOM = 1;
export const SYSTEM_MAX_ZOOM = 8;
/** Exponente con que crecen los cuerpos: a ×8, un planeta se ve unas 4,8 veces más grande. */
export const BODY_GROWTH = 0.75;

/** Cuánto se agrandan planetas y estrella con ese zoom. */
export function bodyScale(zoom: number): number {
  return Math.pow(Math.max(1, zoom), BODY_GROWTH);
}

export class SystemZoom {
  zoom = 1;
  /** Desplazamiento del centro de la estrella respecto a su sitio sin zoom (píxeles). */
  panX = 0;
  panY = 0;
  /** El marco sin zoom del último fotograma (el centro cambia si hay una ficha abierta). */
  private base: SystemFrame | null = null;

  reset(): void {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
  }

  /** El marco con el zoom aplicado; recuerda el de partida para los gestos. */
  apply(f: SystemFrame): SystemFrame {
    this.base = f;
    this.clamp();
    return {
      ...f,
      cx: f.cx + this.panX,
      cy: f.cy + this.panY,
      rMin: f.rMin * this.zoom,
      rMax: f.rMax * this.zoom,
      bodyScale: bodyScale(this.zoom),
    };
  }

  /** Cambia el zoom dejando quieto el punto de pantalla (sx, sy). */
  zoomAt(sx: number, sy: number, zoom: number): void {
    if (!this.base) return;
    const z = Math.min(SYSTEM_MAX_ZOOM, Math.max(SYSTEM_MIN_ZOOM, zoom));
    // Todo escala desde el centro de la estrella: el punto bajo el dedo sigue bajo el dedo.
    const cx = this.base.cx + this.panX;
    const cy = this.base.cy + this.panY;
    const k = z / this.zoom;
    this.panX = sx - (sx - cx) * k - this.base.cx;
    this.panY = sy - (sy - cy) * k - this.base.cy;
    this.zoom = z;
    this.clamp();
  }

  panBy(dx: number, dy: number): void {
    this.panX += dx;
    this.panY += dy;
    this.clamp();
  }

  /** Sin zoom no se mueve; con zoom, el sistema no se va más allá de su borde. */
  private clamp(): void {
    const max = this.base ? this.base.rMax * (this.zoom - 1) : 0;
    this.panX = Math.min(max, Math.max(-max, this.panX));
    this.panY = Math.min(max, Math.max(-max, this.panY));
  }
}
