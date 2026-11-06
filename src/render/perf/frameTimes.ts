// Tiempos de fotograma para el panel de rendimiento: guarda los últimos N y da la mediana y el
// percentil 95 (los tirones se ven en el p95 aunque la media vaya bien). Puro.

export class FrameTimes {
  private readonly samples: number[];
  private next = 0;
  private count = 0;

  constructor(readonly size = 120) {
    this.samples = new Array<number>(size).fill(0);
  }

  push(ms: number): void {
    this.samples[this.next] = ms;
    this.next = (this.next + 1) % this.size;
    this.count = Math.min(this.count + 1, this.size);
  }

  get length(): number {
    return this.count;
  }

  /** Percentil p (0 a 1) de las muestras guardadas; 0 si no hay ninguna. */
  percentile(p: number): number {
    if (this.count === 0) return 0;
    const sorted = this.samples.slice(0, this.count).sort((a, b) => a - b);
    const i = Math.min(this.count - 1, Math.max(0, Math.ceil(p * this.count) - 1));
    return sorted[i]!;
  }
}

/** Bytes en MB con un decimal y coma («0,6 MB»). */
export function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

/** Milisegundos con un decimal y coma. */
export function formatMs(ms: number): string {
  return ms.toFixed(1).replace('.', ',');
}
