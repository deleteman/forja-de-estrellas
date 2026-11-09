// Calidad del render Pixi (render/quality.ts) y el filtro de paleta: qué se pide por la dirección y
// se recuerda, cómo se decide con lo medido al arrancar y que el shader de paleta lleve los 32
// colores con la misma distancia que Palette.ts.
import { describe, expect, it } from 'vitest';
import {
  LIGHT_BELOW_FPS,
  PROBE_SECONDS,
  PROBE_WARMUP_SECONDS,
  QUALITY_KEY,
  QualityProbe,
  chooseQuality,
  medianFps,
  paletteFilterOn,
  qualityChoice,
} from '../src/render/quality';
import { PALETTE, PALETTE_SIZE, colorDistance } from '../src/render/pixi/assets/Palette';
import { PALETTE_FRAGMENT, paletteUniform } from '../src/render/pixi/pipeline/paletteShader';

function memory(): { getItem(k: string): string | null; setItem(k: string, v: string): void } {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

describe('calidad pedida', () => {
  it('automática si nadie dice nada; la de la dirección se recuerda', () => {
    const s = memory();
    expect(qualityChoice('', s)).toBe('auto');
    expect(qualityChoice('?quality=light', s)).toBe('light');
    expect(s.getItem(QUALITY_KEY)).toBe('light');
    expect(qualityChoice('', s)).toBe('light');
    expect(qualityChoice('?quality=auto', s)).toBe('auto');
    expect(qualityChoice('?quality=rara', s)).toBe('auto');
  });

  it('?light=1 sigue siendo ligero; sin almacenamiento también funciona', () => {
    expect(qualityChoice('?light=1', null)).toBe('light');
    expect(qualityChoice('?quality=normal', null)).toBe('normal');
  });

  it('el filtro de paleta va apagado salvo que se encienda, y se recuerda', () => {
    const s = memory();
    expect(paletteFilterOn('', s)).toBe(false);
    expect(paletteFilterOn('?palette=on', s)).toBe(true);
    expect(paletteFilterOn('', s)).toBe(true);
    expect(paletteFilterOn('?palette=off', s)).toBe(false);
  });
});

describe('medir al arrancar', () => {
  it('la mediana decide: por debajo del umbral, ligero', () => {
    expect(medianFps([16, 17, 16, 100])).toBeCloseTo(1000 / 17);
    expect(chooseQuality(new Array(60).fill(1000 / 60))).toBe('normal');
    expect(chooseQuality(new Array(30).fill(1000 / (LIGHT_BELOW_FPS - 5)))).toBe('light');
    expect(chooseQuality([])).toBe('light');
  });

  it('no cuenta los primeros fotogramas y decide una sola vez', () => {
    const probe = new QualityProbe();
    // Un arranque lento (carga) y luego 60 fps: normal.
    expect(probe.add(PROBE_WARMUP_SECONDS * 1000)).toBeNull();
    let mode = null;
    for (let t = 0; t <= PROBE_SECONDS * 1000 + 50 && !mode; t += 1000 / 60) {
      mode = probe.add(1000 / 60);
    }
    expect(mode).toBe('normal');
    expect(probe.add(16)).toBeNull();
    expect(probe.result).toBe('normal');
  });
});

describe('filtro de paleta', () => {
  it('lleva los 32 colores de la paleta, en 0..255', () => {
    const u = paletteUniform(PALETTE.values);
    expect(u.length).toBe(PALETTE_SIZE * 3);
    const first = PALETTE.values[0]!;
    expect([u[0], u[1], u[2]]).toEqual([(first >> 16) & 255, (first >> 8) & 255, first & 255]);
    expect(PALETTE_FRAGMENT).toContain(`uPalette[${PALETTE_SIZE}]`);
  });

  it('usa la misma distancia «redmean» que Palette.ts', () => {
    // Los pesos del shader y los de colorDistance: verde 4, rojo y azul 2 ± rm/256.
    expect(PALETTE_FRAGMENT).toContain('4.0 * d.g * d.g');
    expect(PALETTE_FRAGMENT).toContain('(2.0 + rm / 256.0) * d.r * d.r');
    expect(colorDistance(0x000000, 0x000100)).toBe(4);
  });
});

describe('data/render.json fija calidad y paleta', () => {
  it('lo que fija el archivo gana a la dirección y a lo guardado', () => {
    const s = memory();
    s.setItem(QUALITY_KEY, 'normal');
    expect(qualityChoice('?quality=normal', s, { quality: 'light' })).toBe('light');
    expect(qualityChoice('?light=1', s, { quality: 'normal' })).toBe('normal');
    expect(paletteFilterOn('?palette=off', s, { palette: 'on' })).toBe(true);
    expect(paletteFilterOn('?palette=on', s, { palette: 'off' })).toBe(false);
  });

  it('null o un valor raro no fija nada', () => {
    expect(qualityChoice('?quality=light', null, { quality: null })).toBe('light');
    expect(qualityChoice('', null, { quality: 'rara' })).toBe('auto');
    expect(paletteFilterOn('?palette=on', null, { palette: null })).toBe(true);
  });

  it('data/render.json solo lleva valores que se entienden', async () => {
    const json = (await import('../data/render.json')).default as Record<string, unknown>;
    expect([null, 'auto', 'normal', 'light']).toContain(json.quality);
    expect([null, 'on', 'off']).toContain(json.palette);
  });
});
