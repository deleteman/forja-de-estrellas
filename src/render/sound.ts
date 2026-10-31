// Sonidos sintetizados con Web Audio (sin archivos). Los navegadores móviles no dejan sonar
// nada hasta el primer toque, así que el audio se arranca con `unlock()` en ese momento.
// Los sonidos definitivos los elegirá el diseñador en la fase 6.

export type SoundName = 'ignite' | 'supernova' | 'kilonova' | 'element' | 'medal';

export class Sound {
  private ctx: AudioContext | null = null;
  muted = false;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
    } catch {
      this.ctx = null;
    }
  }

  play(name: SoundName): void {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    switch (name) {
      case 'ignite':
        this.tone(ctx, now, 'sine', 140, 50, 0.35, 0.4);
        break;
      case 'supernova':
        this.noise(ctx, now, 2.2, 0.6);
        this.tone(ctx, now, 'sine', 70, 30, 1.6, 0.5);
        break;
      case 'kilonova':
        [880, 1320, 1760].forEach((f, i) =>
          this.tone(ctx, now + i * 0.02, 'sine', f, f, 2.4, 0.18),
        );
        break;
      case 'element':
        this.tone(ctx, now, 'square', 1200, 1600, 0.09, 0.08);
        break;
      case 'medal':
        this.tone(ctx, now, 'triangle', 988, 988, 0.5, 0.2);
        this.tone(ctx, now + 0.12, 'triangle', 1319, 1319, 0.7, 0.2);
        break;
    }
  }

  private tone(
    ctx: AudioContext,
    at: number,
    type: OscillatorType,
    from: number,
    to: number,
    duration: number,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), at + duration);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + duration + 0.05);
  }

  private noise(ctx: AudioContext, at: number, duration: number, volume: number): void {
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, at);
    filter.frequency.exponentialRampToValueAtTime(120, at + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(at);
  }
}

/** Vibración del móvil donde exista (en iPhone no hay: se ignora). */
export function vibrate(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Sin vibración.
  }
}
