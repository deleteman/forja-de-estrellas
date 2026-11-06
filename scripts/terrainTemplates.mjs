// Genera las plantillas provisionales del autotiling de la superficie (docs/MIGRACION.md, sesión 4):
//   art/terrain/edges.png       16 tiles de 16 px por fila: una fila por pareja de data/tileset.json
//                               (edges.pairs) y la última, la espuma de costa. La columna es la
//                               máscara (N = 1, E = 2, S = 4, O = 8): hacia qué lados está «lo otro».
//                               Son máscaras blancas sobre transparente: el juego las tiñe.
//   art/terrain/edges-guia.png  la misma hoja ampliada, cada hueco con su número y sus lados, para
//                               repintarla en Piskel sin equivocarse de casilla.
// Uso: node scripts/terrainTemplates.mjs   (solo crea los archivos si no existen; --force los rehace)
import { deflateSync } from 'node:zlib';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const TILE = 16;
const tileset = JSON.parse(readFileSync(new URL('../data/tileset.json', import.meta.url), 'utf8'));
const pairs = tileset.edges.pairs;
const ROWS = pairs.length + 1;
const COLS = 16;
const force = process.argv.includes('--force');

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** ¿Va blanco el píxel (x, y) del tile de máscara `mask` en la fila `row`? */
function edgePixel(row, mask, x, y) {
  const foam = row === pairs.length;
  // Profundidad de la franja desde cada lado: la espuma es fina; los bordes, una franja con
  // tramado. Cada pareja tiene un dibujo distinto para que se distingan al repintarlas.
  const depth = foam ? 2 : 4;
  const sides = [
    [1, y],
    [2, TILE - 1 - x],
    [4, TILE - 1 - y],
    [8, x],
  ];
  for (const [bit, d] of sides) {
    if (!(mask & bit) || d >= depth) continue;
    if (d < depth - 2) return true;
    if (foam) return (x + y) % 2 === 0;
    if (row === 0) return (x + y * 2) % 3 === 0; // agua: ondas
    if (row === 1) return (x * 3 + y) % 4 < 2; // hielo: dientes
    return (x + y) % 2 === 0; // arena: tramado
  }
  return false;
}

function sheet() {
  const w = COLS * TILE;
  const h = ROWS * TILE;
  const px = Buffer.alloc(w * h * 4);
  for (let row = 0; row < ROWS; row++) {
    for (let mask = 0; mask < COLS; mask++) {
      for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < TILE; x++) {
          if (!edgePixel(row, mask, x, y)) continue;
          const p = ((row * TILE + y) * w + mask * TILE + x) * 4;
          px[p] = px[p + 1] = px[p + 2] = px[p + 3] = 255;
        }
      }
    }
  }
  return { w, h, px };
}

// Fuente de 3 × 5 para rotular la guía (dígitos y N E S O).
const GLYPHS = {
  0: '###/#.#/#.#/#.#/###',
  1: '.#./##./.#./.#./###',
  2: '###/..#/###/#../###',
  3: '###/..#/###/..#/###',
  4: '#.#/#.#/###/..#/..#',
  5: '###/#../###/..#/###',
  6: '###/#../###/#.#/###',
  7: '###/..#/..#/..#/..#',
  8: '###/#.#/###/#.#/###',
  9: '###/#.#/###/..#/###',
  // Letras como las de la fuente del juego (src/render/font.ts).
  N: '##./#.#/#.#/#.#/#.#',
  E: '###/#../##./#../###',
  S: '.##/#../.#./..#/##.',
  O: '.#./#.#/#.#/#.#/.#.',
  F: '###/#../##./#../#..',
  ' ': '.../.../.../.../...',
};

function guide() {
  const S = 6;
  const cell = TILE * S;
  const gap = 18;
  const left = 28;
  const w = left + COLS * (cell + 4);
  const h = ROWS * (cell + gap) + 4;
  const px = Buffer.alloc(w * h * 4);
  const set = (x, y, c) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = (y * w + x) * 4;
    px[p] = c[0];
    px[p + 1] = c[1];
    px[p + 2] = c[2];
    px[p + 3] = 255;
  };
  const text = (x, y, s, c, k = 2) => {
    for (const ch of String(s)) {
      const rows = (GLYPHS[ch] ?? GLYPHS[' ']).split('/');
      rows.forEach((r, ry) => {
        for (let rx = 0; rx < 3; rx++) {
          if (r[rx] !== '#') continue;
          for (let dy = 0; dy < k; dy++)
            for (let dx = 0; dx < k; dx++) set(x + rx * k + dx, y + ry * k + dy, c);
        }
      });
      x += 4 * k;
    }
  };
  const bg = [24, 20, 37];
  const base = [62, 137, 72];
  const ink = [255, 255, 255];
  const gold = [254, 174, 52];
  for (let i = 0; i < w * h; i++) {
    px[i * 4] = bg[0];
    px[i * 4 + 1] = bg[1];
    px[i * 4 + 2] = bg[2];
    px[i * 4 + 3] = 255;
  }
  for (let row = 0; row < ROWS; row++) {
    const top = row * (cell + gap) + gap;
    text(4, top + cell / 2 - 5, row, gold, 2);
    for (let mask = 0; mask < COLS; mask++) {
      const x0 = left + mask * (cell + 4);
      for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < TILE; x++) {
          const c = edgePixel(row, mask, x, y) ? ink : base;
          for (let dy = 0; dy < S; dy++)
            for (let dx = 0; dx < S; dx++) set(x0 + x * S + dx, top + y * S + dy, c);
        }
      }
      // Número de la casilla y los lados donde va el borde, encima del tile.
      const sides = [
        mask & 1 ? 'N' : '',
        mask & 2 ? 'E' : '',
        mask & 4 ? 'S' : '',
        mask & 8 ? 'O' : '',
      ].join('');
      text(x0, top - 14, `${mask} ${sides}`, gold, 2);
    }
  }
  return { w, h, px };
}

const out = new URL('../art/terrain/', import.meta.url);
const files = [
  ['edges.png', sheet()],
  ['edges-guia.png', guide()],
];
for (const [name, img] of files) {
  const path = new URL(name, out);
  if (existsSync(path) && !force) {
    console.log(`${name}: ya existe (no se toca; --force para rehacerlo)`);
    continue;
  }
  writeFileSync(path, png(img.w, img.h, img.px));
  console.log(`${name}: ${img.w} × ${img.h}`);
}
