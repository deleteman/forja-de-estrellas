// Piezas de la interfaz que no necesitan navegador: formato de números, cámara y Empujar.
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { Camera, MAX_ZOOM } from '../src/render/camera';
import {
  formatAge,
  formatMass,
  formatNumber,
  formatPercent,
  formatSpeed,
  formatYear,
} from '../src/render/format';
import { wrapText, measureText } from '../src/render/font';
import { gasColor, gasIntensity } from '../src/render/gasLayer';
import { pushImpulse } from '../src/input/powers/push';
import { createStar } from '../src/sim/bodies';
import { UiFrame } from '../src/render/ui/widgets';

describe('formato de números', () => {
  it('punto de miles y coma decimal', () => {
    expect(formatNumber(1000)).toBe('1.000');
    expect(formatNumber(1234567)).toBe('1.234.567');
    expect(formatNumber(0.08, 2)).toBe('0,08');
    expect(formatNumber(999)).toBe('999');
  });

  it('años del universo', () => {
    expect(formatYear(12_000)).toBe('Año 12.000');
    expect(formatYear(1_000_000)).toBe('Año 1 millón');
    expect(formatYear(3_400_000)).toBe('Año 3,4 millones');
    expect(formatYear(2_300_000_000)).toBe('Año 2.300 millones');
  });

  it('edades', () => {
    expect(formatAge(60_000)).toBe('60.000 años');
    expect(formatAge(12_000_000)).toBe('12 millones de años');
  });

  it('la masa no redondea hacia el umbral de ignición', () => {
    expect(formatMass(0.0799)).toBe('0,079 soles');
    expect(formatMass(0.08)).toBe('0,080 soles');
    expect(formatMass(0.29)).toBe('0,29 soles');
    expect(formatMass(1)).toBe('1,00 sol');
    expect(formatMass(12.34)).toBe('12,3 soles');
  });

  it('velocidad y porcentaje', () => {
    expect(formatSpeed(640_000, 1000)).toBe('×640');
    expect(formatSpeed(2_000, 1000)).toBe('×2');
    expect(formatPercent(0)).toBe('0%');
    expect(formatPercent(0.014)).toBe('1,4%');
  });
});

describe('partir texto', () => {
  it('ninguna línea pasa del ancho', () => {
    const lines = wrapText('Las estrellas pequeñas gastan despacio y viven muchísimo', 80);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(measureText(l)).toBeLessThanOrEqual(80);
    expect(lines.join(' ')).toBe('Las estrellas pequeñas gastan despacio y viven muchísimo');
  });
});

describe('cámara', () => {
  it('a zoom 1 el mapa entero llena la pantalla', () => {
    const cam = new Camera(96, 64);
    expect(cam.toScreen(0, 0)).toEqual([0, 0]);
    expect(cam.toScreen(96, 64)).toEqual([384, 256]);
  });

  it('el zoom deja quieto el punto bajo los dedos', () => {
    const cam = new Camera(96, 64);
    const before = cam.toWorld(200, 100);
    cam.zoomAt(200, 100, 3);
    const after = cam.toWorld(200, 100);
    expect(after[0]).toBeCloseTo(before[0], 6);
    expect(after[1]).toBeCloseTo(before[1], 6);
  });

  it('no se sale del mapa ni pasa del zoom máximo', () => {
    const cam = new Camera(96, 64);
    cam.zoomAt(0, 0, 100);
    expect(cam.zoom).toBe(MAX_ZOOM);
    cam.panBy(10_000, 10_000);
    expect(cam.x).toBe(0);
    expect(cam.y).toBe(0);
    cam.panBy(-10_000, -10_000);
    expect(cam.x).toBeCloseTo(96 - 96 / MAX_ZOOM, 6);
  });
});

describe('Empujar', () => {
  it('empuja en la dirección del gesto y cuesta más con más masa', () => {
    const light = createStar(1, { mass: 1, x: 0, y: 0 }, rules);
    const heavy = createStar(2, { mass: 16, x: 0, y: 0 }, rules);
    const [lx, ly] = pushImpulse(light, 10, 0, rules);
    const [hx] = pushImpulse(heavy, 10, 0, rules);
    expect(lx).toBeGreaterThan(0);
    expect(ly).toBe(0);
    expect(hx).toBeCloseTo(lx / 4, 6);
  });
});

describe('gas en pantalla', () => {
  it('sin gas no se ve nada y con más gas brilla más', () => {
    expect(gasIntensity(0)).toBe(0);
    expect(gasIntensity(2)).toBeGreaterThan(gasIntensity(0.5));
    expect(gasIntensity(100)).toBeLessThanOrEqual(1);
  });

  it('el hidrógeno puro es azul y el gas rico dorado', () => {
    const [r0, , b0] = gasColor(0);
    const [r1, , b1] = gasColor(0.1);
    expect(b0).toBeGreaterThan(r0);
    expect(r1).toBeGreaterThan(b1);
  });
});

describe('UiFrame', () => {
  it('encuentra el botón tocado y los paneles tapan el mapa', () => {
    const ui = new UiFrame();
    ui.button({ id: 'a', x: 0, y: 0, w: 32, h: 32, onPress: () => {} });
    ui.panel({ x: 100, y: 100, w: 50, h: 50 });
    expect(ui.buttonAt(10, 10)?.id).toBe('a');
    expect(ui.buttonAt(40, 10)).toBeUndefined();
    expect(ui.covers(120, 120)).toBe(true);
    expect(ui.covers(200, 200)).toBe(false);
  });
});
