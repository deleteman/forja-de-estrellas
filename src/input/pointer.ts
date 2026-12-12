// Gestos con Pointer Events: un dedo aplica el poder, dos dedos mueven y hacen zoom, toque corto
// sobre un cuerpo abre su ficha. En ordenador: rueda para zoom y botón derecho para mover.
// El zoom va a lo que se esté viendo (el mapa o la vista de sistema): `zoomTarget`.
import { bodyAt, currentRadius, type Body } from '../sim/bodies';
import type { Camera } from '../render/camera';
import { VIEW_H, VIEW_W } from '../render/screen';
import type { Draggable, UiFrame } from '../render/ui/widgets';
import type { Gesture, Power, PowerEnv } from './powers/types';

/** Movimiento (píxeles de canvas) por debajo del cual un gesto sigue contando como toque. */
const TAP_MOVE = 4;
/** Tiempo tras el que un dedo quieto sobre un cuerpo empieza el gesto del poder. */
const TAP_MS = 280;
/** Tolerancia para acertar a un cuerpo con el dedo, en píxeles de canvas. */
const HIT_PX = 8;
/** Dos toques sobre el mismo cuerpo en menos de esto son un doble toque. */
const DOUBLE_TAP_MS = 350;

export interface InputHost {
  ui: UiFrame;
  camera: Camera;
  env: PowerEnv;
  power(): Power;
  /** ¿Puede usarse el poder activo ahora? (si no, se avisa). */
  canUse(power: Power): boolean;
  /** Primer contacto de cualquier dedo (arranca el audio en los móviles). */
  onPointerDown(): void;
  /** Toque corto sobre un cuerpo, antes de que actúe el poder. */
  onBodyTap(body: Body): void;
  /** Doble toque sobre un cuerpo (entrar en su sistema). */
  onBodyDoubleTap(body: Body): void;
  /** ¿Hay una pantalla encima del mapa? Entonces el mapa no recibe gestos. */
  modal(): boolean;
  /** Lo que reciben el pellizco y la rueda ahora (null: nada hace zoom). */
  zoomTarget(): Zoomable | null;
}

/** Algo con zoom y desplazamiento: la cámara del mapa o la vista de sistema. */
export interface Zoomable {
  readonly zoom: number;
  zoomAt(sx: number, sy: number, zoom: number): void;
  panBy(dsx: number, dsy: number): void;
}

type Mode =
  'idle' | 'button' | 'drag' | 'swallow' | 'pending' | 'gesture' | 'pinch' | 'pan' | 'ignore';

interface Ptr {
  sx: number;
  sy: number;
  startSx: number;
  startSy: number;
  t0: number;
}

export class PointerInput {
  private readonly ptrs = new Map<number, Ptr>();
  private mode: Mode = 'idle';
  private buttonId = '';
  private gesture: Gesture | null = null;
  private gesturePower: Power | null = null;
  private pendingBody: Body | null = null;
  private pinch = { dist: 1, midX: 0, midY: 0, zoom: 1 };
  /** Lo que se mueve al arrastrar en modo 'pan' (botón derecho o un panel que se arrastra). */
  private panTarget: ((dx: number, dy: number) => void) | null = null;
  private zoomed: Zoomable | null = null;
  private dragged: Draggable | null = null;
  private dragMoved = false;
  private lastTap = { id: -1, t: 0 };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly host: InputHost,
  ) {
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e, false));
    canvas.addEventListener('pointercancel', (e) => this.up(e, true));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
  }

  /** Gesto en curso (para que los poderes lo dibujen). */
  get activeGesture(): Gesture | null {
    return this.mode === 'gesture' ? this.gesture : null;
  }

  get activePower(): Power | null {
    return this.mode === 'gesture' ? this.gesturePower : null;
  }

  /** Se llama cada fotograma: aplica el poder mientras el dedo sigue apoyado. */
  update(dtSec: number, now = performance.now()): void {
    if (this.mode === 'pending') {
      const p = this.firstPtr();
      if (p && this.pendingBody && now - p.t0 > TAP_MS) this.beginGesture(p, this.pendingBody);
    }
    if (this.mode === 'gesture' && this.gesture && this.gesturePower?.hold) {
      this.gesturePower.hold(this.host.env, this.gesture, dtSec);
    }
    // Pulsación larga sobre un arrastrable (el supervolcán del pincel Volcán).
    if (this.mode === 'drag' && !this.dragMoved && this.dragged?.onHold) {
      const p = this.firstPtr();
      if (p) this.dragged.onHold(p.sx, p.sy, (now - p.t0) / 1000);
    }
  }

  private toCanvas(e: PointerEvent | WheelEvent): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * VIEW_W, ((e.clientY - r.top) / r.height) * VIEW_H];
  }

  private firstPtr(): Ptr | undefined {
    return this.ptrs.values().next().value;
  }

  private down(e: PointerEvent): void {
    e.preventDefault();
    this.canvas.setPointerCapture?.(e.pointerId);
    const [sx, sy] = this.toCanvas(e);
    const ptr: Ptr = { sx, sy, startSx: sx, startSy: sy, t0: performance.now() };
    this.ptrs.set(e.pointerId, ptr);
    this.host.onPointerDown();

    const target = this.host.zoomTarget();
    if (this.ptrs.size === 2 && target) {
      this.startPinch(target);
      return;
    }
    if (this.ptrs.size > 2) return;

    if (e.pointerType === 'mouse' && e.button !== 0) {
      this.mode = target ? 'pan' : 'swallow';
      this.panTarget = target ? (dx, dy) => target.panBy(dx, dy) : null;
      return;
    }

    const button = this.host.ui.buttonAt(sx, sy);
    if (button) {
      this.mode = 'button';
      this.buttonId = button.id;
      return;
    }
    const draggable = this.host.ui.draggableAt(sx, sy);
    if (draggable) {
      this.mode = 'drag';
      this.dragged = draggable;
      this.dragMoved = false;
      return;
    }
    if (this.host.ui.covers(sx, sy)) {
      const pan = this.host.ui.panelAt(sx, sy)?.onPan;
      this.mode = pan ? 'pan' : 'swallow';
      this.panTarget = pan ?? null;
      return;
    }

    const [wx, wy] = this.host.camera.toWorld(sx, sy);
    const env = this.host.env;
    const tol = HIT_PX / this.host.camera.cellPx;
    const body = bodyAt(env.world.bodies, wx, wy, tol, (b) => currentRadius(b, env.rules));
    if (body) {
      this.mode = 'pending';
      this.pendingBody = body;
      return;
    }
    const power = this.host.power();
    // Poderes de toque (Ficha, Nombrar) o que necesitan un cuerpo (Empujar): se espera a ver
    // si es un toque. Los de arrastre (Pincel, Borrar, Comprimir) empiezan ya.
    if (power.needsBody || (!power.start && !power.hold)) {
      this.mode = 'pending';
      this.pendingBody = null;
      return;
    }
    this.beginGesture(ptr, null);
  }

  private beginGesture(p: Ptr, body: Body | null): void {
    const power = this.host.power();
    if (!this.host.canUse(power) || (power.needsBody && !body)) {
      this.mode = 'ignore';
      return;
    }
    const [wx, wy] = this.host.camera.toWorld(p.sx, p.sy);
    this.gesture = { startX: wx, startY: wy, x: wx, y: wy, body };
    this.gesturePower = power;
    this.mode = 'gesture';
    power.start?.(this.host.env, this.gesture);
  }

  private move(e: PointerEvent): void {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    const [sx, sy] = this.toCanvas(e);
    const dsx = sx - p.sx;
    const dsy = sy - p.sy;
    p.sx = sx;
    p.sy = sy;

    switch (this.mode) {
      case 'pending':
        if (Math.hypot(sx - p.startSx, sy - p.startSy) > TAP_MOVE) {
          this.beginGesture(p, this.pendingBody);
        }
        break;
      case 'gesture':
        if (this.gesture) {
          const [wx, wy] = this.host.camera.toWorld(sx, sy);
          this.gesture.x = wx;
          this.gesture.y = wy;
        }
        break;
      case 'drag':
        if (Math.hypot(sx - p.startSx, sy - p.startSy) > TAP_MOVE) this.dragMoved = true;
        if (this.dragMoved) this.dragged?.onDrag?.(sx, sy);
        break;
      case 'pinch':
        this.updatePinch();
        break;
      case 'pan':
        this.panTarget?.(dsx, dsy);
        break;
    }
  }

  private up(e: PointerEvent, cancelled: boolean): void {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    const [sx, sy] = this.toCanvas(e);
    this.ptrs.delete(e.pointerId);

    if (this.mode === 'pinch') {
      // Al levantar un dedo del pellizco no se empieza a pintar con el otro.
      this.mode = this.ptrs.size > 0 ? 'ignore' : 'idle';
      return;
    }
    if (this.ptrs.size > 0) return;

    const env = this.host.env;
    if (!cancelled) {
      if (this.mode === 'button') {
        const b = this.host.ui.buttonAt(sx, sy);
        if (b && b.id === this.buttonId) b.onPress();
      } else if (this.mode === 'drag' && this.dragged) {
        if (this.dragMoved) this.dragged.onDrop?.(sx, sy);
        else this.dragged.onTap(sx, sy);
      } else if (this.mode === 'pending') {
        const power = this.host.power();
        if (this.pendingBody) {
          const body = this.pendingBody;
          const now = performance.now();
          const double = this.lastTap.id === body.id && now - this.lastTap.t < DOUBLE_TAP_MS;
          this.lastTap = double ? { id: -1, t: 0 } : { id: body.id, t: now };
          this.host.onBodyTap(body);
          if (double) this.host.onBodyDoubleTap(body);
          else if (power.tapBody && this.host.canUse(power)) power.tapBody(env, body);
          else env.openSheet(body);
        } else if (power.tapEmpty && this.host.canUse(power)) {
          const [wx, wy] = this.host.camera.toWorld(sx, sy);
          power.tapEmpty(env, wx, wy);
        }
      }
    }
    this.finishGesture();
    this.mode = 'idle';
    this.pendingBody = null;
    this.dragged = null;
    this.panTarget = null;
  }

  private finishGesture(): void {
    if (this.mode === 'gesture' && this.gesture && this.gesturePower) {
      this.gesturePower.end?.(this.host.env, this.gesture);
    }
    this.gesture = null;
    this.gesturePower = null;
  }

  private startPinch(target: Zoomable): void {
    // El segundo dedo termina lo que hiciera el primero: si arrastraba algo (la superficie), se
    // suelta para que no siga arrastrando desde donde estaba al volver a un dedo.
    this.finishGesture();
    const first = this.firstPtr();
    if (this.mode === 'drag' && this.dragMoved && first) this.dragged?.onDrop?.(first.sx, first.sy);
    this.dragged = null;
    this.zoomed = target;
    const [a, b] = [...this.ptrs.values()] as [Ptr, Ptr];
    this.pinch = {
      dist: Math.max(1, Math.hypot(a.sx - b.sx, a.sy - b.sy)),
      midX: (a.sx + b.sx) / 2,
      midY: (a.sy + b.sy) / 2,
      zoom: target.zoom,
    };
    this.mode = 'pinch';
  }

  private updatePinch(): void {
    const [a, b] = [...this.ptrs.values()] as [Ptr, Ptr];
    if (!a || !b) return;
    const dist = Math.max(1, Math.hypot(a.sx - b.sx, a.sy - b.sy));
    const midX = (a.sx + b.sx) / 2;
    const midY = (a.sy + b.sy) / 2;
    const cam = this.zoomed;
    if (!cam) return;
    cam.panBy(midX - this.pinch.midX, midY - this.pinch.midY);
    cam.zoomAt(midX, midY, this.pinch.zoom * (dist / this.pinch.dist));
    this.pinch.midX = midX;
    this.pinch.midY = midY;
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    const cam = this.host.zoomTarget();
    if (!cam) return;
    const [sx, sy] = this.toCanvas(e);
    cam.zoomAt(sx, sy, cam.zoom * Math.exp(-e.deltaY * 0.0015));
  }
}
