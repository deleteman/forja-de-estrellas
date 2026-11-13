// QR de los códigos: base44 y el gas en bytes (ida y vuelta), el QR que sale es de un tamaño que se
// lee con la cámara, y un QR hecho con `qrcode` se lee con `jsqr` y abre el mismo escenario.
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/config';
import { paintMix, withLaws } from '../src/rules/laws';
import { QR_ERROR_LEVEL, QR_MARGIN, qrFileName, qrSegments, qrVersion } from '../src/render/ui/qr';
import { looksLikeCode, scanSize } from '../src/render/ui/qrScan';
import { QR_MAX_CHARS, decodeScenario, encodeScenario } from '../src/share/code';
import { INCLUDED } from '../src/share/included';
import {
  BASE44,
  byteToGas,
  fromBase44,
  gasToByte,
  packScenario,
  toBase44,
  unpackScenario,
} from '../src/share/packed';
import { scenarioFromWorld } from '../src/share/scenario';
import { forEachInCircle } from '../src/sim/gas';
import { createWorld } from '../src/sim/world';

/** Un universo grande con muchas nubes de gas rico (lo más pesado que se suele compartir). */
function cloudyWorld(mapSize: number) {
  const w = createWorld(withLaws(rules, { ...rules.laws, mapSize, initialMetallicity: 1 }), 1);
  const mix = paintMix(withLaws(rules, w.laws, w.gas));
  for (let k = 0; k < 16; k++) {
    const cx = (k * 37) % w.gas.cols;
    const cy = (k * 23) % w.gas.rows;
    forEachInCircle(w.gas, cx, cy, 7, (i, wt) => {
      mix.forEach((f, g) => {
        if (!f) return;
        const layer = w.gas.groups[g]!;
        layer[i] = (layer[i] ?? 0) + 2 * wt * f;
        if (g < 8) w.gas.density[i] = (w.gas.density[i] ?? 0) + 2 * wt * f;
        if (!w.gas.active.includes(g)) w.gas.active.push(g);
      });
    });
  }
  return scenarioFromWorld(w, rules.laws, { name: 'Muchas nubes', description: '' });
}

describe('base44 y gas en bytes', () => {
  it('base44 ida y vuelta, con bytes sueltos y extremos', () => {
    for (const bytes of [[], [0], [255], [0, 0], [255, 255], [1, 2, 3], [9, 200, 77, 0, 255]]) {
      const b = new Uint8Array(bytes);
      expect(fromBase44(toBase44(b))).toEqual(b);
    }
    expect(BASE44).toHaveLength(44);
    expect(fromBase44('abc')).toBeNull();
    expect(fromBase44('::::')).toBeNull();
  });

  it('el gas en un byte: cero es cero, crece siempre y vuelve con menos de un 3 % de error', () => {
    expect(gasToByte(0)).toBe(0);
    expect(byteToGas(0)).toBe(0);
    let last = 0;
    for (const v of [1e-4, 1e-3, 0.0095, 0.05, 0.3, 1, 2.8, 4]) {
      const q = gasToByte(v);
      expect(q).toBeGreaterThan(last);
      last = q;
      expect(Math.abs(byteToGas(q) - v) / v).toBeLessThan(0.03);
    }
  });

  it('empaquetar y desempaquetar: lo que no es gas vuelve igual', () => {
    const s = INCLUDED[1]!;
    const back = unpackScenario(packScenario(s)) as typeof s;
    expect({ ...back, gas: {} }).toEqual({ ...s, gas: {} });
    expect(Object.keys(back.gas)).toEqual(Object.keys(s.gas));
    expect(unpackScenario(new Uint8Array([0, 200, 1]))).toBeNull();
  });
});

describe('tamaño del QR', () => {
  it('los retos incluidos salen en QR pequeños', async () => {
    for (const s of INCLUDED) {
      const code = await encodeScenario(s);
      expect(await qrVersion(code), s.id).toBeLessThanOrEqual(22);
    }
  });

  it.each([0, 1, 2])('un mapa %i lleno de nubes cabe en un QR legible', async (size) => {
    const code = await encodeScenario(cloudyWorld(size));
    expect(code.length).toBeLessThanOrEqual(QR_MAX_CHARS);
    expect(await qrVersion(code)).toBeLessThanOrEqual(25);
    expect((await decodeScenario(code, rules)).ok).toBe(true);
  });
});

/** Pinta los módulos del QR en píxeles RGBA (como lo vería una cámara perfecta). */
function qrPixels(code: string, px = 4) {
  const qr = QRCode.create(qrSegments(code), { errorCorrectionLevel: QR_ERROR_LEVEL });
  const n = qr.modules.size;
  const side = (n + QR_MARGIN * 2) * px;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!qr.modules.get(y, x)) continue;
      for (let dy = 0; dy < px; dy++) {
        for (let dx = 0; dx < px; dx++) {
          const i = (((y + QR_MARGIN) * px + dy) * side + (x + QR_MARGIN) * px + dx) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
      }
    }
  }
  return { data, side };
}

describe('hacer y leer el QR', () => {
  it('un QR hecho con qrcode se lee con jsqr y abre el mismo escenario', async () => {
    const s = INCLUDED[0]!;
    const code = await encodeScenario(s);
    const { data, side } = qrPixels(code);
    const read = jsQR(data, side, side);
    expect(read?.data).toBe(code);
    const res = await decodeScenario(read!.data, rules);
    expect(res.ok && res.scenario.name).toBe(s.name);
  });

  it('solo se aceptan textos que parecen un código del juego', () => {
    expect(looksLikeCode('FE2-ABC')).toBe(true);
    expect(looksLikeCode('https://ejemplo.com')).toBe(false);
    expect(looksLikeCode(null)).toBe(false);
  });

  it('las fotos grandes se reducen sin deformarse, y las pequeñas no se agrandan', () => {
    expect(scanSize(4000, 3000)).toEqual({ w: 1024, h: 768 });
    expect(scanSize(300, 200)).toEqual({ w: 300, h: 200 });
  });

  it('la imagen se llama como el escenario', () => {
    expect(qrFileName('Jardín rojo')).toBe('forja-jardin-rojo.png');
    expect(qrFileName('¡¡!!')).toBe('forja-escenario.png');
  });
});
