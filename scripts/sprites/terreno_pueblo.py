"""Suelo de los pueblos a 48 px (8 subceldas de 6 texeles por casilla), en hojas en vez de pintado
por código en el juego (las compone render/surface/townFloor.ts).

- Suelos: casillas de 48 × 48 (sombra y luz) que el juego tiñe con los tres tonos de
  data/buildings.json `grounds` y muestrea por texel global, así siguen de una subcelda a otra.
- Calles: piezas de una subcelda (6 × 6) por máscara N1 E2 S4 O8 (lados con calle): bordillo y raya.
- Bordes blandos: piezas de 6 × 6 por máscara (y 4 esquinas) para camino/suelo y suelo/hierba; el
  blanco es «lo de arriba» que entra en la subcelda de abajo (hierba < suelo < camino y plaza).
- Plaza (4 × 4 subceldas) con su dibujo, fogata a color (2 × 2), sombras por ancho de pie.
- Los 9 objetos de `props` (hoy en píxeles en buildings.json) en PNG, con el mismo dibujo.
"""
import json
import math
import os

import numpy as np
from PIL import Image

from terreno_lib import LUZ, NADA, OUTLINE, ROOT, SOMBRA, SUB, T, Mask, mask_of, pebble, scatter

# ---------------------------------------------------------------- suelos (48 × 48)


def tierra(m, rnd):
    """Tierra pisada: manchas de dos tamaños, piedrecitas y alguna huella de rueda o pisada."""
    for x, y in scatter(rnd, 3, 14, margin=11):
        m.blob(x, y, rnd.uniform(5, 8), SOMBRA, rnd, squash=0.6)
    for x, y in scatter(rnd, 2, 18, margin=9):
        m.blob(x, y, rnd.uniform(3, 5), LUZ, rnd, squash=0.6)
    for x, y in scatter(rnd, 5, 10):
        pebble(m, x, y, 2, 2)


def _stones(m, rnd, w, h, round_=True):
    """Hiladas de piedras de w × h desplazadas media piedra; junta en sombra, canto de arriba y de
    la izquierda claro. Se repite cada 48 (w y h dividen 48): todas las variantes empalman. Lo que
    cambia por variante: alguna piedra hundida (sombra) o más clara, solo dentro."""
    special = {}
    for row in range(T // h):
        for col in range(T // w):
            if 0 < row < T // h - 1 and 0 < col < T // w - 1:
                r = rnd.random()
                special[(row, col)] = SOMBRA if r < 0.06 else LUZ if r < 0.12 else None
    for row in range(T // h):
        for col in range(T // w):
            x0 = col * w + (w // 2 if row % 2 else 0)
            y0 = row * h
            fillv = special.get((row, col))
            for j in range(h):
                for i in range(w):
                    corner = round_ and (i in (0, w - 1)) and (j in (0, h - 1))
                    if i == w - 1 or j == h - 1 or corner:
                        v = SOMBRA
                    elif i == 0 or j == 0:
                        v = LUZ
                    else:
                        v = fillv if fillv is not None else NADA
                    m.set(x0 + i, y0 + j, v)


def empedrado(m, rnd):
    _stones(m, rnd, 8, 6, round_=True)


def adoquin(m, rnd):
    _stones(m, rnd, 6, 4, round_=False)


def _tiles(m, rnd, s, checker):
    """Baldosas de s × s con bisel (luz arriba e izquierda, junta en sombra). `checker`: una de cada
    dos más clara (las baldosas claras de las etapas modernas)."""
    cracked = {(rnd.randrange(1, T // s - 1), rnd.randrange(1, T // s - 1))}
    for row in range(T // s):
        for col in range(T // s):
            for j in range(s):
                for i in range(s):
                    x, y = col * s + i, row * s + j
                    if i == s - 1 or j == s - 1:
                        v = SOMBRA
                    elif i == 0 or j == 0:
                        v = LUZ
                    elif checker and (row + col) % 2 == 0:
                        v = LUZ
                    else:
                        v = NADA
                    m.set(x, y, v)
            if (row, col) in cracked:   # una baldosa rajada en diagonal
                for k in range(2, s - 2):
                    m.set(col * s + k, row * s + s - 1 - k, SOMBRA)


def baldosa_oscura(m, rnd):
    _tiles(m, rnd, 12, False)


def baldosa_clara(m, rnd):
    _tiles(m, rnd, 8, True)


def asfalto(m, rnd):
    """Asfalto: manchas de parche y alguna grieta corta."""
    for x, y in scatter(rnd, 2, 18, margin=11):
        m.blob(x, y, rnd.uniform(4, 7), SOMBRA, rnd, squash=0.7)
    for x, y in scatter(rnd, 3, 12, margin=8):
        for i in range(rnd.randint(3, 5)):
            m.set(x + i, y + (i // 2), LUZ)


SUELOS = [("tierra", tierra), ("empedrado", empedrado), ("adoquin", adoquin),
          ("baldosa_oscura", baldosa_oscura), ("baldosa_clara", baldosa_clara), ("asfalto", asfalto)]
VARIANTES = 3
# Qué suelo es cada `pattern` de buildings.json `grounds` (hasta que el diseñador lo cambie allí).
PATTERN = {"dirt": "tierra", "cobble": "empedrado", "tiles": "baldosa_oscura"}


def suelo(name, v):
    return mask_of(dict(SUELOS)[name], "suelo|" + name, v)


# ---------------------------------------------------------------- calles (6 × 6)
N, E, S, O = 1, 2, 4, 8


def calle(mask):
    """(bordillo, raya) de una subcelda de calle: bordillo en los lados sin calle; raya a trazos
    (3 sí, 3 no) por el medio en los tramos rectos."""
    curb = np.zeros((SUB, SUB), bool)
    if not mask & N:
        curb[0, :] = True
    if not mask & S:
        curb[SUB - 1, :] = True
    if not mask & O:
        curb[:, 0] = True
    if not mask & E:
        curb[:, SUB - 1] = True
    lane = np.zeros((SUB, SUB), bool)
    mid = SUB // 2
    if mask == E | O:
        lane[mid, 0:3] = True
    elif mask == N | S:
        lane[0:3, mid] = True
    return _img(curb), _img(lane)


# ---------------------------------------------------------------- bordes blandos (6 × 6)
def _depth(t, base, amp, waves, phase):
    return base + math.sin(math.pi * t) * amp * math.sin(math.pi * t * waves + phase)


PIEZAS = [("camino", 2.2, 1.0, 3, 0.4), ("hierba", 2.0, 1.2, 2, 1.1)]
VARIANTES_PIEZA = 2


def pieza(kind, col, v):
    """Blanco = lo de arriba que entra. col 0..15 = máscara de lados; 16..19 = esquinas NE, SE, SO,
    NO. La onda vale lo mismo en las puntas de cada lado: empalma con la vecina."""
    _, base, amp, waves, phase = dict((p[0], p) for p in PIEZAS)[kind]
    phase += v * 1.7
    ys, xs = np.mgrid[0:SUB, 0:SUB] + 0.5
    if col >= 16:
        cx, cy = [(SUB, 0), (SUB, SUB), (0, SUB), (0, 0)][col - 16]
        return _img(np.hypot(xs - cx, ys - cy) < base)
    on = np.zeros((SUB, SUB), bool)
    for side in (N, E, S, O):
        if not col & side:
            continue
        if side == N:
            d, t = ys, xs / SUB
        elif side == S:
            d, t = SUB - ys, 1 - xs / SUB
        elif side == E:
            d, t = SUB - xs, ys / SUB
        else:
            d, t = xs, 1 - ys / SUB
        on |= d < np.vectorize(lambda u: _depth(u, base, amp, waves, phase))(t)
    return _img(on)


# ---------------------------------------------------------------- plaza, fogata, sombras
def plaza():
    """Dibujo de la plaza (4 × 4 subceldas): borde de losas, un anillo y una rosa de los vientos de
    piedra en el centro."""
    n = 4 * SUB
    m = Mask(n, n)
    c = n / 2 - 0.5
    for y in range(n):
        for x in range(n):
            d = math.hypot(x - c, y - c)
            if x in (0, 1) or y in (0, 1):
                m.set(x, y, LUZ if (x + y) % 6 else SOMBRA)
            elif x in (n - 1, n - 2) or y in (n - 1, n - 2):
                m.set(x, y, SOMBRA)
            elif 7.4 <= d < 8.8:
                # anillo: claro arriba a la izquierda, en sombra abajo a la derecha
                m.set(x, y, SOMBRA if x + y > 2 * c else LUZ)
            elif d < 2.6:
                m.set(x, y, LUZ if x + y < 2 * c else SOMBRA)
            elif 3.6 < d < 6.6 and (abs(x - c) < 1 or abs(y - c) < 1):
                m.set(x, y, LUZ)   # rosa de los vientos: cuatro brazos
            elif 3.6 < d < 5.6 and abs(abs(x - c) - abs(y - c)) < 1:
                m.set(x, y, SOMBRA)   # y cuatro más cortos en diagonal
    return m


def fogata():
    """Fogata (2 × 2 subceldas) a color: anillo de piedras, ceniza y dos troncos cruzados. La llama
    la pone el juego (partícula)."""
    from terreno_lib import color
    n = 2 * SUB
    im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    px = im.load()
    stones = [color("silver"), color("grey_blue"), color("slate")]
    c = n / 2 - 0.5
    for y in range(n):
        for x in range(n):
            d = math.hypot(x - c, (y - c) * 1.15)
            if 4 <= d < 6:
                k = int((math.atan2(y - c, x - c) + math.pi) / (math.tau / 7))
                tone = stones[0] if x + y < 2 * c - 2 else stones[2] if x + y > 2 * c + 2 else stones[1]
                if (k + int(d)) % 3 != 2:
                    px[x, y] = (*tone, 255)
                else:
                    px[x, y] = (*OUTLINE, 255)
            elif d < 4:
                px[x, y] = (*color("dark_brown"), 255)
    for i in range(3, 9):   # troncos
        px[i, i] = (*color("brown"), 255)
        px[i, 11 - i] = (*color("clay"), 255)
    px[5, 5] = px[6, 6] = (*color("orange"), 255)   # brasas
    px[6, 5] = (*color("amber"), 255)
    return im


def sombra(w_sub, prop=False):
    """Sombra al pie de un edificio (o de un objeto, más fina) de w_sub subceldas: elipse aplastada
    en escalones (pixel art), blanca; el juego le da color y alfa (buildings.json `shadow`)."""
    rx = w_sub * SUB / 2 + (0 if prop else 1)
    ry = 1.5 if prop else 3
    w, h = int(math.ceil(rx * 2)), int(math.ceil(ry * 2))
    on = np.zeros((h, w), bool)
    for y in range(h):
        for x in range(w):
            on[y, x] = ((x + 0.5 - rx) / rx) ** 2 + ((y + 0.5 - ry) / ry) ** 2 <= 1
    return _img(on)


# ---------------------------------------------------------------- objetos de buildings.json
def props():
    with open(os.path.join(ROOT, "data", "buildings.json"), encoding="utf-8") as f:
        data = json.load(f)
    out = []
    for p in data["props"]:
        rows = p["pixels"]
        im = Image.new("RGBA", (len(rows[0]), len(rows)), (0, 0, 0, 0))
        for y, row in enumerate(rows):
            for x, ch in enumerate(row):
                if ch != ".":
                    c = p["colors"][ch].lstrip("#")
                    im.putpixel((x, y), tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) + (255,))
        out.append((p["id"], im))
    return out


def _img(on):
    h, w = on.shape
    im = np.zeros((h, w, 4), dtype=np.uint8)
    im[on] = (255, 255, 255, 255)
    return Image.fromarray(im, "RGBA")


