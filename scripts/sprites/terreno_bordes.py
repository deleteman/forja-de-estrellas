"""Bordes a 48 px (formato de art/terrain/edges.png: fila = pareja, columna = máscara N1 E2 S4 O8;
el blanco es «lo otro» que entra en la casilla, más cuatro columnas de esquina de dentro) con orillas curvas en vez del dentado a
cuadros, su orilla (una línea de 1-2 texeles justo fuera del blanco, para el canto mojado o la
arena clara) y las olas del agua en tres fotogramas.

La orilla de un lado sale de una curva que vale lo mismo en las dos esquinas (`depth`), así dos
casillas vecinas que tienen el agua del mismo lado empalman. Donde se juntan dos lados la esquina
se redondea (mínimo suave de las dos distancias)."""
import math

import numpy as np
from PIL import Image

from terreno_lib import LUZ, SOMBRA, T, Mask, Rnd, scatter

N, E, S, O = 1, 2, 4, 8


def _curve(base, amp, waves, phase):
    """Profundidad del borde a lo largo de un lado (t de 0 a 1): igual en las dos puntas."""
    def depth(t):
        bump = sum(a * math.sin(math.pi * t * w + p) for a, w, p in zip(amp, waves, phase))
        return base + math.sin(math.pi * t) * bump
    return depth


def _zigzag(base, amp, n):
    """Profundidad en tramos rectos (hielo: orilla de placas)."""
    pts = [0] + [amp * (1 if i % 2 else -0.6) for i in range(1, n)] + [0]

    def depth(t):
        f = t * n
        i = min(int(f), n - 1)
        u = f - i
        return base + pts[i] * (1 - u) + pts[i + 1] * u
    return depth


def _scallop(base, amp, n):
    """Profundidad en festón (bosque): n bultos redondos, como copas que asoman sobre el pasto."""
    def depth(t):
        return base + amp * abs(math.sin(math.pi * t * n))
    return depth


# Una fila por pareja: (nombre, profundidad de cada lado, suavidad de la esquina). La espuma usa la
# costa de la fila «agua» (va encima, en la misma casilla de tierra).
PAREJAS = [
    ("agua", _curve(13, (3.5, 1.5), (2, 5), (0.0, 1.0)), 3.0),
    ("hielo", _zigzag(12, 4, 5), 1.5),
    ("arena", _curve(11, (4.0, 2.0), (3, 7), (0.6, 0.0)), 3.5),
    ("espuma", None, 0),
    ("pueblo", _curve(9, (3.0, 2.0), (4, 9), (1.2, 0.4)), 2.5),
    # Al final, para no mover las filas que ya lee el juego.
    ("bosque", _scallop(6, 6, 4), 2.0),
]


def _field(mask, depth, soft):
    """Para cada texel, cuánto está dentro de «lo otro»: > 0 dentro, < 0 fuera."""
    ys, xs = np.mgrid[0:T, 0:T] + 0.5
    terms = []
    for side in (N, E, S, O):
        if not mask & side:
            continue
        if side == N:
            d, t = ys, xs / T
        elif side == S:
            d, t = T - ys, 1 - xs / T
        elif side == E:
            d, t = T - xs, ys / T
        else:
            d, t = xs, 1 - ys / T
        dep = np.vectorize(depth)(t)
        terms.append(np.exp(-(d - dep) / soft))
    if not terms:
        return np.full((T, T), -99.0)
    return soft * np.log(np.sum(terms, axis=0))


# Columnas 16-19: esquinas de dentro, para la casilla que tiene «lo otro» solo en una diagonal
# (sus dos vecinas de ese lado no lo tienen): un cuarto de disco del radio del borde en esa esquina,
# que empalma con las franjas de las dos vecinas. Orden: NE, SE, SO, NO.
ESQUINAS = [(T, 0), (T, T), (0, T), (0, 0)]
COLUMNAS = 16 + len(ESQUINAS)


def _corner(col, base):
    ys, xs = np.mgrid[0:T, 0:T] + 0.5
    cx, cy = ESQUINAS[col - 16]
    return base - np.hypot(xs - cx, ys - cy)


def _coast(row, mask):
    name, depth, soft = PAREJAS[row]
    if mask >= 16:
        return _corner(mask, depth(0))
    return _field(mask, depth, soft)


def edge(row, mask):
    """(blanco, orilla) de una columna (máscara 0..15 o esquina 16..19) de una fila."""
    if PAREJAS[row][0] == "espuma":
        return foam(mask)
    f = _coast(row, mask)
    white = f > 0
    rim = (f <= 0) & (f > -2.2)
    return _img(white), _img(rim)


def foam(mask):
    """Espuma: en la casilla de tierra, sobre el agua que entra (fila «agua»), pegada a la costa
    curva: una franja de 2 texeles con huecos y, más afuera, rayas sueltas. Sus «orilla» son los
    huecos, por si el juego quiere la espuma en dos tonos."""
    f = _coast(0, mask)
    ys, xs = np.mgrid[0:T, 0:T]
    along = (xs + ys) % 15
    band = (f > 0) & (f <= 2.2)
    gaps = band & (along < 2)
    outer = (f > 4.5) & (f <= 5.6) & ((xs * 3 + ys * 5) % 19 < 8)
    return _img((band & ~gaps) | outer), _img(gaps)


def _img(on):
    im = np.zeros((T, T, 4), dtype=np.uint8)
    im[on] = (255, 255, 255, 255)
    return Image.fromarray(im, "RGBA")


# ---------------------------------------------------------------- agua
FOTOGRAMAS = 3


def water(frame):
    """Un fotograma de olas: crestas cortas en arco (luz) con su seno debajo (sombra). Da la vuelta
    por los bordes; las crestas se corren y cambian de forma de un fotograma al siguiente."""
    m = Mask(wrap=True)
    rnd = Rnd("agua", 0)
    lift = (0, 1, 2)[frame]      # la cresta sube y vuelve a aplanarse
    for x, y in scatter(rnd, 7, 15, margin=0):
        L = rnd.randint(8, 12)
        x += frame                # y se corre un texel por fotograma
        for i in range(L):
            h = round(math.sin(i / (L - 1) * math.pi) * lift)
            m.set(x + i, y - h, LUZ)
            if lift and 1 < i < L - 2:
                m.set(x + i, y - h - 1, LUZ) if h == lift else None
            m.set(x + i, y + 1, SOMBRA)
            if 1 < i < L - 2:
                m.set(x + i, y + 2, SOMBRA)
    return m
