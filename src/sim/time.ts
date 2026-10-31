// Control del tiempo: pausa y velocidades ×1..×1000. Decide en cada fotograma cuántos pasos
// de simulación toca ejecutar y cuántos años dura cada uno.
//
// A ×1 se ejecutan stepsPerSecond pasos por segundo de stepYears años. A más velocidad se
// ejecutan más pasos por fotograma, hasta maxStepsPerFrame; si con eso no basta, cada paso
// cubre más años. La velocidad real se mide aparte (RealSpeedMeter) para enseñarla.

export interface TimeOptions {
  stepYears: number;
  stepsPerSecond: number;
  speeds: number[];
  maxStepsPerFrame: number;
  /** Tiempo máximo que se acepta de un fotograma (p. ej. al volver de otra pestaña). */
  maxFrameMs?: number;
}

export interface TimePlan {
  steps: number;
  yearsPerStep: number;
  /** El tiempo está quieto a propósito (pausa o congelado): no cuenta para medir la velocidad. */
  stopped?: boolean;
}

export class TimeControl {
  paused = false;
  speedIndex = 0;
  private yearsOwed = 0;
  private frozenMs = 0;
  private readonly maxFrameMs: number;

  constructor(private readonly opts: TimeOptions) {
    if (opts.stepsPerSecond <= 0) throw new Error('stepsPerSecond debe ser mayor que 0');
    if (opts.maxStepsPerFrame < 1) throw new Error('maxStepsPerFrame debe ser al menos 1');
    if (opts.speeds.length === 0) throw new Error('speeds no puede estar vacío');
    this.maxFrameMs = opts.maxFrameMs ?? 250;
  }

  get speed(): number {
    return this.opts.speeds[this.speedIndex] ?? 1;
  }

  get speeds(): readonly number[] {
    return this.opts.speeds;
  }

  /** Años por segundo real a ×1. */
  get baseYearsPerSecond(): number {
    return this.opts.stepYears * this.opts.stepsPerSecond;
  }

  setSpeed(index: number): void {
    this.speedIndex = Math.min(this.opts.speeds.length - 1, Math.max(0, index));
    this.paused = false;
  }

  togglePause(): void {
    this.paused = !this.paused;
    this.yearsOwed = 0;
  }

  /** Congela el tiempo unos milisegundos (p. ej. al forjar un elemento nuevo). */
  freeze(ms: number): void {
    this.frozenMs = Math.max(this.frozenMs, ms);
  }

  /** Pasos y años por paso para un fotograma de dtMs milisegundos reales. */
  advance(dtMs: number): TimePlan {
    if (this.frozenMs > 0) {
      this.frozenMs -= Math.max(0, dtMs);
      return { steps: 0, yearsPerStep: this.opts.stepYears, stopped: true };
    }
    if (this.paused) return { steps: 0, yearsPerStep: this.opts.stepYears, stopped: true };
    const dt = Math.min(Math.max(dtMs, 0), this.maxFrameMs) / 1000;
    this.yearsOwed += dt * this.speed * this.baseYearsPerSecond;
    const stepYears = this.opts.stepYears;
    const wanted = Math.floor(this.yearsOwed / stepYears + 1e-9);
    if (wanted <= this.opts.maxStepsPerFrame) {
      this.yearsOwed -= wanted * stepYears;
      if (this.yearsOwed < 1e-6) this.yearsOwed = Math.max(0, this.yearsOwed);
      return { steps: wanted, yearsPerStep: stepYears };
    }
    const steps = this.opts.maxStepsPerFrame;
    const yearsPerStep = this.yearsOwed / steps;
    this.yearsOwed = 0;
    return { steps, yearsPerStep };
  }

  reset(): void {
    this.yearsOwed = 0;
  }
}

/** Mide cuántos años pasan por segundo real (para enseñar la velocidad de verdad). */
export class RealSpeedMeter {
  private years = 0;
  private elapsed = 0;
  private current = 0;

  constructor(private readonly windowMs = 1000) {}

  tick(dtMs: number, years: number): void {
    this.years += years;
    this.elapsed += dtMs;
    if (this.elapsed >= this.windowMs) {
      this.current = (this.years * 1000) / this.elapsed;
      this.years = 0;
      this.elapsed = 0;
    }
  }

  get yearsPerSecond(): number {
    return this.current;
  }
}
