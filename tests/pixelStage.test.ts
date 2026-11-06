// El escenario de Pixi dibuja a la misma resolución interna que la interfaz (256 de alto, ancho
// según la pantalla) y se coloca igual en pantalla.
import { describe, expect, it } from 'vitest';
import { pixelStageSize } from '../src/render/pixi/pipeline/stageSize';
import { MAX_W, fitToViewport, logicalSize } from '../src/render/screen';

describe('pixelStageSize', () => {
  const cases: Array<[string, number, number, number, number]> = [
    // nombre, ancho CSS, alto CSS, ancho interno, alto interno
    ['móvil 19,5:9 apaisado', 844, 390, 554, 256],
    ['móvil 20:9 apaisado', 915, 412, 569, 256],
    ['pantalla 3:2 justa', 1080, 720, 384, 256],
    ['monitor 32:9, tope de ancho', 3840, 1080, MAX_W, 256],
    ['tableta 4:3, más alto', 1024, 768, 384, 288],
  ];

  for (const [name, w, h, iw, ih] of cases) {
    it(`${name}: ${w}×${h} → ${iw}×${ih}`, () => {
      const s = pixelStageSize(w, h);
      expect(s.internal).toEqual({ w: iw, h: ih });
      // Mismo sitio y tamaño que el lienzo de la interfaz, para que encajen píxel a píxel.
      expect(s.internal).toEqual(logicalSize(w, h));
      expect(s.css).toEqual(fitToViewport(w, h, iw, ih));
      expect(s.css.width).toBeLessThanOrEqual(w);
      expect(s.css.height).toBeLessThanOrEqual(h);
      // Sin deformar: la escala es la misma en los dos ejes (salvo el redondeo a píxeles).
      expect(Math.abs(s.css.width / iw - s.css.height / ih)).toBeLessThan(0.01);
    });
  }

  it('sin tamaño (aún sin maquetar) cae en la resolución base', () => {
    expect(pixelStageSize(0, 0).internal).toEqual({ w: 384, h: 256 });
  });
});
