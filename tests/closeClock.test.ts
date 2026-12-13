// Reloj cercano (fase 11, hito 3): de cerca un segundo son días, el mundo avanza los años
// acumulados un paso de stepYears cada vez, y al alejarse vuelven las velocidades cósmicas.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { TimeControl } from '../src/sim/time';
import { closeClockOn, lodAlpha } from '../src/render/surfaceLod';
import {
  clockDateText,
  clockNotice,
  closeDateText,
  closeSpeedText,
  dayOfYear,
} from '../src/render/ui/clockText';
import {
  BELOW_PAD,
  TIME_LINE,
  belowTimeBar,
  drawTimeBar,
  timeBarBottom,
  timeButtons,
} from '../src/render/ui/hud';
import { THEME, UiFrame, drawPlatedText, plateRect } from '../src/render/ui/widgets';
import { GLYPH_H, measureText } from '../src/render/font';

/** Un ctx que apunta hasta dónde baja todo lo que se pinta con fillRect. */
function bottomCtx(): { ctx: CanvasRenderingContext2D; bottom: () => number } {
  let bottom = 0;
  const state: Record<string | symbol, unknown> = {
    fillStyle: '',
    fillRect: (_x: number, y: number, _w: number, h: number) => {
      bottom = Math.max(bottom, y + h);
    },
  };
  const ctx = new Proxy(state, {
    get: (t, k) => (k in t ? t[k] : () => undefined),
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, bottom: () => bottom };
}

describe('la fecha y el reloj se leen sobre cualquier fondo', () => {
  it('lo de debajo de la barra de tiempo no pisa la fecha ni el reloj cercano', () => {
    const tc = new TimeControl(rules.sim, rules.surface.closeClock);
    tc.setClose(true);
    const { ctx, bottom } = bottomCtx();
    drawTimeBar(ctx, new UiFrame(), tc, 300_000_000, 0);
    expect(bottom()).toBeLessThanOrEqual(timeBarBottom());
    // El fondo del bloque de datos (planeta en la superficie, estrella en el sistema) empieza
    // por debajo.
    expect(belowTimeBar() - BELOW_PAD).toBeGreaterThan(timeBarBottom());
  });

  it('lo mismo con la velocidad real de lejos (segunda línea en naranja)', () => {
    const tc = new TimeControl(rules.sim, rules.surface.closeClock);
    tc.setSpeed(3);
    const { ctx, bottom } = bottomCtx();
    drawTimeBar(ctx, new UiFrame(), tc, 1e9, 1);
    expect(bottom()).toBeLessThanOrEqual(timeBarBottom());
  });

  it('placa: el texto va sobre un fondo oscuro que lo cubre entero', () => {
    const text = 'Reloj cercano · 1 s = 30 días';
    const r = plateRect(text, 4, 40);
    expect(r.x).toBeLessThan(4);
    expect(r.y).toBeLessThan(40);
    expect(r.x + r.w).toBeGreaterThan(4 + measureText(text));
    expect(r.y + r.h).toBeGreaterThan(40 + GLYPH_H);
    // Lo primero que se pinta es la placa, con el color de los paneles.
    const calls: Array<{ style: string; rect: number[] }> = [];
    const fake = {
      fillStyle: '' as unknown,
      globalAlpha: 1,
      fillRect(x: number, y: number, w: number, h: number) {
        calls.push({ style: String(fake.fillStyle), rect: [x, y, w, h] });
      },
      drawImage() {},
    };
    const ctx = fake as unknown as CanvasRenderingContext2D;
    drawPlatedText(ctx, text, 4, 40, THEME.warn);
    expect(calls[0]).toEqual({ style: THEME.panel, rect: [r.x, r.y, r.w, r.h] });
  });

  it('las placas de la fecha y de la línea de debajo se tocan sin pisarse', () => {
    const a = plateRect('Año 2.000 · día 31', 4, 40);
    const b = plateRect('Reloj cercano', 4, 40 + TIME_LINE);
    expect(a.y + a.h).toBe(b.y);
  });
});

const close = rules.surface.closeClock;
const sim = rules.sim;

function newTime(): TimeControl {
  return new TimeControl(sim, close);
}

/** Un segundo a 60 fps: pasos dados y años que suman. */
function runSecond(tc: TimeControl) {
  let steps = 0;
  let years = 0;
  for (let i = 0; i < 60; i++) {
    const plan = tc.advance(1000 / 60);
    steps += plan.steps;
    years += plan.steps * plan.yearsPerStep;
  }
  return { steps, years };
}

describe('reloj cercano', () => {
  it('las reglas traen velocidades de día, mes y año por segundo', () => {
    expect(close.speeds.map((s) => s.days)).toEqual([1, 30, 365]);
    expect(close.daysPerYear).toBe(365);
  });

  it('a zoom cercano, un segundo a la velocidad más lenta es un día', () => {
    const tc = newTime();
    tc.setClose(true);
    const r = runSecond(tc);
    expect(r.steps).toBe(0);
    expect(tc.pendingYears * close.daysPerYear).toBeCloseTo(close.speeds[0]!.days, 6);
  });

  it('cada velocidad cercana da sus días por segundo', () => {
    for (let i = 0; i < close.speeds.length; i++) {
      const tc = newTime();
      tc.setClose(true);
      tc.setCloseSpeed(i);
      runSecond(tc);
      expect(tc.pendingYears * close.daysPerYear).toBeCloseTo(close.speeds[i]!.days, 6);
    }
  });

  it('el mundo da un paso de stepYears al acumular los años cercanos', () => {
    const tc = newTime();
    tc.setClose(true);
    tc.setCloseSpeed(close.speeds.length - 1); // un año por segundo
    let steps = 0;
    let years = 0;
    // stepYears segundos (con fotogramas de 250 ms, el tope) dan justo un paso.
    const frames = (sim.stepYears * 1000) / 250;
    for (let i = 0; i < frames; i++) {
      const plan = tc.advance(250);
      steps += plan.steps;
      years += plan.steps * plan.yearsPerStep;
    }
    expect(steps).toBe(1);
    expect(years).toBe(sim.stepYears);
    expect(tc.pendingYears).toBeLessThan(1e-6);
  });

  it('al alejarse vuelven las velocidades cósmicas, con la que había', () => {
    const tc = newTime();
    tc.setSpeed(1);
    expect(tc.setClose(true)).toBe(true);
    tc.setCloseSpeed(2);
    expect(tc.setClose(false)).toBe(true);
    expect(tc.speedIndex).toBe(1);
    const r = runSecond(tc);
    expect(r.years).toBeCloseTo(sim.speeds[1]! * sim.stepYears * sim.stepsPerSecond, 3);
    // La cercana también se recuerda para la próxima vez.
    tc.setClose(true);
    expect(tc.closeSpeedIndex).toBe(2);
  });

  it('cambiar al mismo reloj no cuenta como cambio', () => {
    const tc = newTime();
    expect(tc.setClose(false)).toBe(false);
    expect(tc.setClose(true)).toBe(true);
    expect(tc.setClose(true)).toBe(false);
  });

  it('sin closeClock se queda en el reloj cósmico', () => {
    const tc = new TimeControl(sim);
    expect(tc.setClose(true)).toBe(false);
    expect(tc.close).toBe(false);
  });

  it('pausar con el reloj cercano no pierde los días vividos', () => {
    const tc = newTime();
    tc.setClose(true);
    runSecond(tc);
    const before = tc.pendingYears;
    tc.togglePause();
    expect(tc.advance(1000).steps).toBe(0);
    tc.togglePause();
    expect(tc.pendingYears).toBeCloseTo(before, 9);
  });

  it('manda desde que las personas se ven enteras (el mismo número que su capa)', () => {
    const lod = rules.surface.lod;
    const people = lod.layers.people;
    expect(closeClockOn(people, lod)).toBe(true);
    expect(closeClockOn(people - 0.01, lod)).toBe(false);
    expect(lodAlpha('people', people, lod)).toBe(1);
    expect(closeClockOn(lod.maxCell, lod)).toBe(true);
    expect(closeClockOn(lod.startCell, lod)).toBe(false);
  });
});

describe('se ve qué reloj manda', () => {
  it('la barra enseña Día, Mes y Año de cerca y ×1..×1000 de lejos', () => {
    const tc = newTime();
    expect(timeButtons(tc).map((b) => b.label)).toEqual(sim.speeds.map((s) => `×${s}`));
    tc.setClose(true);
    const near = timeButtons(tc);
    expect(near.map((b) => b.label)).toEqual(close.speeds.map((s) => s.label));
    expect(near.every((b) => b.id.startsWith('time:close:'))).toBe(true);
    near[1]!.press();
    expect(tc.closeSpeedIndex).toBe(1);
    expect(tc.speedIndex).toBe(0);
    expect(timeButtons(tc)[1]!.active).toBe(true);
  });

  it('la fecha de cerca lleva el día y corre con los años acumulados', () => {
    expect(dayOfYear(10, 365)).toBe(1);
    expect(dayOfYear(10.5, 365)).toBe(183);
    expect(dayOfYear(10.999999, 365)).toBe(365);
    expect(closeDateText(4_512_003 + 119 / 365, 365)).toBe('Año 4.512.003 · día 120');
    const tc = newTime();
    tc.setClose(true);
    tc.setCloseSpeed(1);
    runSecond(tc);
    expect(clockDateText(tc, 2000)).toBe('Año 2.000 · día 31');
    tc.setClose(false);
    expect(clockDateText(tc, 2000)).toBe('Año 2.000');
  });

  it('el aviso dice cuánto corre un segundo y avisa al volver', () => {
    expect(closeSpeedText(1, 365)).toBe('1 s = 1 día');
    expect(closeSpeedText(30, 365)).toBe('1 s = 30 días');
    expect(closeSpeedText(365, 365)).toBe('1 s = 1 año');
    const tc = newTime();
    tc.setClose(true);
    expect(clockNotice(tc)).toBe('Reloj cercano: 1 s = 1 día');
    tc.setClose(false);
    expect(clockNotice(tc)).toContain('cósmico');
  });
});
