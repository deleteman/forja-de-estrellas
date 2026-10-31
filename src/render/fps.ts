// Cuenta cuántas veces ocurre algo por segundo (fotogramas, pasos de simulación...).
// Se actualiza una vez por ventana para que el número no baile en pantalla.

export class RateMeter {
  private count = 0;
  private elapsed = 0;
  private current = 0;

  constructor(private readonly windowMs = 500) {}

  /** Registra n ocurrencias durante dtMs milisegundos. */
  tick(dtMs: number, n = 1): void {
    this.count += n;
    this.elapsed += dtMs;
    if (this.elapsed >= this.windowMs) {
      this.current = (this.count * 1000) / this.elapsed;
      this.count = 0;
      this.elapsed = 0;
    }
  }

  get rate(): number {
    return this.current;
  }
}
