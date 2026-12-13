// Control del tiempo: pausa y velocidades ×1..×1000. Decide en cada fotograma cuántos pasos
// de simulación toca ejecutar y cuántos años dura cada uno.
//
// A ×1 se ejecutan stepsPerSecond pasos por segundo de stepYears años. A más velocidad se
// ejecutan más pasos por fotograma, hasta maxStepsPerFrame y hasta los que caben en
// stepBudgetMs según lo que han tardado los últimos (`recordSteps`); si con eso no basta, cada
// paso cubre más años: los años no se pierden, lo que se frena es el movimiento. La velocidad
// real se mide aparte (RealSpeedMeter) para enseñarla.
//
// Reloj cercano (fase 11, hito 3): al acercarse a la superficie hasta ver personas, los años
// corren a días por segundo (`closeClock`); se acumulan y el mundo da un paso de stepYears al
// llegar. Al alejarse vuelve el reloj cósmico con la velocidad que tenía.

export interface TimeOptions {
  stepYears: number;
  stepsPerSecond: number;
  speeds: number[];
  maxStepsPerFrame: number;
  /** Tiempo máximo que se acepta de un fotograma (p. ej. al volver de otra pestaña). */
  maxFrameMs?: number;
  /** Milisegundos de simulación por fotograma como mucho (sin él, solo cuenta maxStepsPerFrame). */
  stepBudgetMs?: number;
}

/** Peso de la última medida en la media de lo que tarda un paso. */
const STEP_COST_WEIGHT = 0.2;

export interface TimePlan {
  steps: number;
  yearsPerStep: number;
  /** El tiempo está quieto a propósito (pausa o congelado): no cuenta para medir la velocidad. */
  stopped?: boolean;
}

/**
 * Reloj cercano (fase 11, hito 3): velocidades en días por segundo real. El mundo avanza los años
 * acumulados y da un paso de stepYears cuando llegan.
 */
export interface CloseClockOptions {
  speeds: readonly { days: number; label: string }[];
  daysPerYear: number;
}

export class TimeControl {
  paused = false;
  /** Velocidad del reloj cósmico (la que se guarda). */
  speedIndex = 0;
  /** Velocidad del reloj cercano: la suya propia, se recuerda al alejarse. */
  closeSpeedIndex = 0;
  private closeOn = false;
  private yearsOwed = 0;
  private frozenMs = 0;
  private readonly maxFrameMs: number;
  /** Media de lo que tarda un paso, en milisegundos (0 = aún sin medir). */
  private stepMs = 0;

  constructor(
    private readonly opts: TimeOptions,
    private readonly closeOpts?: CloseClockOptions,
  ) {
    if (opts.stepsPerSecond <= 0) throw new Error('stepsPerSecond debe ser mayor que 0');
    if (opts.maxStepsPerFrame < 1) throw new Error('maxStepsPerFrame debe ser al menos 1');
    if (opts.speeds.length === 0) throw new Error('speeds no puede estar vacío');
    if (closeOpts && (closeOpts.speeds.length === 0 || closeOpts.daysPerYear <= 0)) {
      throw new Error('closeClock necesita velocidades y daysPerYear mayor que 0');
    }
    this.maxFrameMs = opts.maxFrameMs ?? 250;
  }

  /** ¿Manda el reloj cercano? */
  get close(): boolean {
    return this.closeOn;
  }

  /** Cambia de reloj; devuelve true si ha cambiado. Sin closeClock se queda en el cósmico. */
  setClose(on: boolean): boolean {
    const next = on && !!this.closeOpts;
    if (next === this.closeOn) return false;
    this.closeOn = next;
    return true;
  }

  get closeSpeeds(): readonly { days: number; label: string }[] {
    return this.closeOpts?.speeds ?? [];
  }

  get daysPerYear(): number {
    return this.closeOpts?.daysPerYear ?? 365;
  }

  /** Días por segundo real del reloj cercano a su velocidad de ahora. */
  get closeDaysPerSecond(): number {
    return this.closeSpeeds[this.closeSpeedIndex]?.days ?? 0;
  }

  setCloseSpeed(index: number): void {
    const n = this.closeSpeeds.length;
    this.closeSpeedIndex = Math.min(Math.max(0, n - 1), Math.max(0, index));
    this.paused = false;
  }

  /** Años que van por segundo real con el reloj que manda (sin contar la pausa). */
  get yearsPerSecond(): number {
    if (this.closeOn) return this.closeDaysPerSecond / this.daysPerYear;
    return this.speed * this.baseYearsPerSecond;
  }

  /** Años acumulados que aún no han dado un paso (el reloj cercano los enseña como días). */
  get pendingYears(): number {
    return this.yearsOwed;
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
    // Con el reloj cercano lo acumulado son días vividos: no se pierden al pausar.
    if (!this.closeOn) this.yearsOwed = 0;
  }

  /** Congela el tiempo unos milisegundos (p. ej. al forjar un elemento nuevo). */
  freeze(ms: number): void {
    this.frozenMs = Math.max(this.frozenMs, ms);
  }

  /** Apunta lo que tardaron `steps` pasos (en milisegundos reales). */
  recordSteps(steps: number, ms: number): void {
    if (steps <= 0 || !(ms >= 0)) return;
    const per = ms / steps;
    this.stepMs = this.stepMs === 0 ? per : this.stepMs + (per - this.stepMs) * STEP_COST_WEIGHT;
  }

  /** Pasos que se dan como mucho en un fotograma: los que caben en el presupuesto, al menos 1. */
  get stepCap(): number {
    const max = this.opts.maxStepsPerFrame;
    const budget = this.opts.stepBudgetMs;
    if (!budget || this.stepMs <= 0) return max;
    return Math.max(1, Math.min(max, Math.floor(budget / this.stepMs)));
  }

  /** Pasos y años por paso para un fotograma de dtMs milisegundos reales. */
  advance(dtMs: number): TimePlan {
    if (this.frozenMs > 0) {
      this.frozenMs -= Math.max(0, dtMs);
      return { steps: 0, yearsPerStep: this.opts.stepYears, stopped: true };
    }
    if (this.paused) return { steps: 0, yearsPerStep: this.opts.stepYears, stopped: true };
    const dt = Math.min(Math.max(dtMs, 0), this.maxFrameMs) / 1000;
    this.yearsOwed += dt * this.yearsPerSecond;
    const stepYears = this.opts.stepYears;
    const wanted = Math.floor(this.yearsOwed / stepYears + 1e-9);
    const cap = this.stepCap;
    if (wanted <= cap) {
      this.yearsOwed -= wanted * stepYears;
      if (this.yearsOwed < 1e-6) this.yearsOwed = Math.max(0, this.yearsOwed);
      return { steps: wanted, yearsPerStep: stepYears };
    }
    const steps = cap;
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
