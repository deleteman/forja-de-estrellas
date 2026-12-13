"""Lo común de las hojas del terreno a 48 px (scripts/sprites/terreno.py).

Una máscara (`Mask`) es una casilla de 48 × 48 con un valor por texel: 0 = nada (se ve el color del
bioma), 1 = sombra, 2 = luz. Se guarda como dos imágenes en blanco (sombra y luz) que el juego tiñe
con el color del bioma oscurecido y aclarado. Todo lo que se pinta da la vuelta por los bordes
(`wrap`); lo que cruza el borde es igual en todas las variantes (`Rnd`, `scatter`), así cualquier
variante empalma con cualquier otra. Nada de ruido por texel: solo formas (manchas,
líneas, anillos, losas) con su lado de luz arriba a la izquierda y su sombra abajo a la derecha.
"""
import json
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "art", "terreno")
T = 48       # texeles por casilla (la densidad de art/edificios/)
SUB = 6      # texeles por subcelda del plano de los pueblos (48 / settlement.sub)
OUTLINE = (42, 28, 30)

NADA, SOMBRA, LUZ = 0, 1, 2

# Cuánto se oscurece y aclara el color del bioma en las vistas (el juego lo decidirá en tileset.json).
DARK = 0.72
LIGHT = 0.30


# ---------------------------------------------------------------- paleta
def _load(name):
    with open(os.path.join(ROOT, "data", name), encoding="utf-8") as f:
        return json.load(f)


PALETTE = _load("palette.json")


def hexc(s):
    if isinstance(s, tuple):
        return s[:3]
    s = s.lstrip("#")
    return tuple(int(s[i: i + 2], 16) for i in (0, 2, 4))


def color(name):
    """Un color de la paleta por su nombre («green») o por su rol («biome.grass»)."""
    if name in PALETTE["roles"]:
        name = PALETTE["roles"][name]
    return hexc(PALETTE["colors"][name])


def shade(c, k):
    return tuple(max(0, min(255, round(v * k))) for v in hexc(c))


def lighten(c, t):
    return tuple(round(v + (255 - v) * t) for v in hexc(c))


def tones(base):
    """Los tres tonos de un color de bioma en las vistas: base, sombra, luz."""
    b = hexc(base)
    return b, shade(b, DARK), lighten(b, LIGHT)


# ---------------------------------------------------------------- máscara
class Mask:
    def __init__(self, w=T, h=T, wrap=False):
        self.w, self.h = w, h
        self.a = np.zeros((h, w), dtype=np.uint8)
        self.wrap = wrap

    def set(self, x, y, v):
        x, y = int(math.floor(x)), int(math.floor(y))
        if self.wrap:
            x %= self.w
            y %= self.h
        elif not (0 <= x < self.w and 0 <= y < self.h):
            return
        self.a[y, x] = v

    def get(self, x, y):
        x, y = int(x), int(y)
        if self.wrap:
            return self.a[y % self.h, x % self.w]
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.a[y, x]
        return NADA

    def fill(self, inside, v, box=None):
        """Pinta v donde inside(x, y) (centro del texel). box = (x0, y0, x1, y1) en coordenadas que
        pueden salirse: con wrap dan la vuelta."""
        x0, y0, x1, y1 = box or (0, 0, self.w - 1, self.h - 1)
        for y in range(int(y0), int(y1) + 1):
            for x in range(int(x0), int(x1) + 1):
                if inside(x + 0.5, y + 0.5):
                    self.set(x, y, v(x, y) if callable(v) else v)

    def line(self, x0, y0, x1, y1, v, width=1):
        n = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(int(round(n)) + 1):
            x = x0 + (x1 - x0) * i / n
            y = y0 + (y1 - y0) * i / n
            for d in range(width):
                if abs(x1 - x0) >= abs(y1 - y0):
                    self.set(round(x), round(y) + d, v)
                else:
                    self.set(round(x) + d, round(y), v)

    def poly(self, pts, v):
        for a, b in zip(pts, pts[1:]):
            self.line(a[0], a[1], b[0], b[1], v)

    def ellipse(self, cx, cy, rx, ry, v):
        self.fill(lambda x, y: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, v,
                  (cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1))

    def lit_ellipse(self, cx, cy, rx, ry, body=NADA, rim=1.0):
        """Bulto (piedra, mata redonda): sombra abajo a la derecha, luz arriba a la izquierda."""
        def tone(x, y):
            dx, dy = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
            if dx + dy > 0.55:
                return SOMBRA
            if dx + dy < -0.75:
                return LUZ
            return body
        self.fill(lambda x, y: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, tone,
                  (cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1))

    def bowl(self, cx, cy, r, rim=True):
        """Cráter o hoyo: dentro, la pared de arriba a la izquierda en sombra y la de abajo a la
        derecha con luz; fuera, un labio claro arriba a la izquierda (si `rim`)."""
        def tone(x, y):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            d = math.hypot(dx, dy)
            if d > r:
                if rim and d <= r + 1.6 and dx + dy < 0:
                    return LUZ
                if rim and d <= r + 1.2 and dx + dy > r * 0.6:
                    return SOMBRA
                return None
            if dx + dy < -r * 0.15:
                return SOMBRA
            if dx + dy > r * 0.55 and d > r * 0.45:
                return LUZ
            return None
        R = r + 2
        for y in range(int(cy - R), int(cy + R) + 1):
            for x in range(int(cx - R), int(cx + R) + 1):
                t = tone(x, y)
                if t is not None:
                    self.set(x, y, t)

    def blob(self, cx, cy, r, v, rnd, lumps=5, squash=1.0):
        """Mancha redonda de borde ondulado (zona plana)."""
        ph = [rnd.random() * math.tau for _ in range(3)]
        amp = [0.18, 0.1, 0.06]

        def inside(x, y):
            dx, dy = x - cx, (y - cy) / squash
            a = math.atan2(dy, dx)
            rr = r * (1 + sum(amp[i] * math.sin(a * (i + 2) + ph[i]) for i in range(3)))
            return dx * dx + dy * dy <= rr * rr
        R = r * 1.4
        self.fill(inside, v, (cx - R, cy - R * squash, cx + R, cy + R * squash))

    def images(self):
        """Las dos máscaras en blanco: (sombra, luz)."""
        out = []
        for v in (SOMBRA, LUZ):
            im = np.zeros((self.h, self.w, 4), dtype=np.uint8)
            on = self.a == v
            im[on] = (255, 255, 255, 255)
            out.append(Image.fromarray(im, "RGBA"))
        return out

    def paint(self, base, dark=None, light=None):
        """La máscara teñida, para las vistas."""
        b, d, l = tones(base)
        d = dark or d
        l = light or l
        im = np.zeros((self.h, self.w, 4), dtype=np.uint8)
        im[...] = (*b, 255)
        im[self.a == SOMBRA] = (*d, 255)
        im[self.a == LUZ] = (*l, 255)
        return Image.fromarray(im, "RGBA")


def lone_share(m):
    """Parte de texeles marcados que no tocan (ni en diagonal) ningún otro texel marcado: motas
    sueltas, ruido por texel. Debe ser casi nada; una punta clara pegada a su tallo es forma."""
    a = m.a
    lone = 0
    on = 0
    for y in range(m.h):
        for x in range(m.w):
            if a[y, x] == NADA:
                continue
            on += 1
            if all(a[(y + dy) % m.h, (x + dx) % m.w] == NADA
                   for dx in (-1, 0, 1) for dy in (-1, 0, 1) if dx or dy):
                lone += 1
    return lone / max(on, 1)


# ---------------------------------------------------------------- formas que se repiten
class Rnd(random.Random):
    """Azar de una variante de un bioma. `scatter` reparte las formas: las de cerca del borde salen
    de la semilla del bioma (iguales en todas las variantes: cruzan el borde y empalman con
    cualquier vecina) y las de dentro, de la de la variante. Antes de cada punto se vuelve a sembrar
    con el punto, así lo que se dibuja en él (tamaño, giro) tampoco cambia entre variantes."""

    def __init__(self, key, variant):
        super().__init__(f"{key}|{variant}")
        self.key = key
        self.calls = 0
        self.edge = False   # el punto de ahora está cerca del borde


def _wrapdist(a, b, w, h):
    dx = min(abs(a[0] - b[0]), w - abs(a[0] - b[0]))
    dy = min(abs(a[1] - b[1]), h - abs(a[1] - b[1]))
    return math.hypot(dx, dy)


def scatter(rnd, n, minDist, w=T, h=T, tries=400, margin=6):
    """n puntos repartidos con distancia mínima (con la vuelta). Los que quedan a menos de `margin`
    del borde salen iguales en todas las variantes (ver Rnd); los de dentro cambian."""
    pts = []
    if isinstance(rnd, Rnd):
        rnd.calls += 1
        edge = random.Random(f"{rnd.key}|borde|{rnd.calls}")
        for _ in range(tries):
            if len(pts) >= n:
                break
            p = (edge.uniform(0, w), edge.uniform(0, h))
            if all(_wrapdist(p, q, w, h) >= minDist for q in pts):
                pts.append(p)
        pts = [p for p in pts if min(p[0], p[1], w - p[0], h - p[1]) < margin]
    fixed = len(pts)
    for _ in range(tries):
        if len(pts) >= n:
            break
        p = (rnd.uniform(margin, w - margin), rnd.uniform(margin, h - margin))
        if all(_wrapdist(p, q, w, h) >= minDist for q in pts):
            pts.append(p)
    if not isinstance(rnd, Rnd):
        return pts

    def each():
        for k, (x, y) in enumerate(pts):
            rnd.edge = k < fixed
            call = rnd.calls
            rnd.seed(f"{rnd.key}|{call}|{x:.3f}|{y:.3f}")
            yield x, y
        rnd.edge = False
    return each()


def tuft(m, x, y, tall=3):
    """Mata de hierba: tres briznas oscuras en abanico con la punta del medio clara."""
    x, y = int(x), int(y)
    for i in range(tall):
        m.set(x, y - i, SOMBRA)
    m.set(x, y - tall, LUZ)
    m.set(x - 1, y, SOMBRA)
    m.set(x - 2, y - 1, SOMBRA)
    m.set(x + 1, y, SOMBRA)
    m.set(x + 2, y - 1, SOMBRA)


def pebble(m, x, y, w=3, h=2):
    """Piedrecita: cuerpo claro arriba, sombra debajo."""
    x, y = int(x), int(y)
    for i in range(w):
        m.set(x + i, y, LUZ)
        m.set(x + i, y + h - 1, SOMBRA) if h > 1 else None
    for j in range(1, h - 1):
        for i in range(w):
            m.set(x + i, y + j, NADA)
    m.set(x + w, y + h - 1, SOMBRA)


def crack(m, rnd, x, y, steps, v=SOMBRA, light=True, angle=None, wiggle=0.7, step=2.5):
    """Grieta: una línea que se tuerce, con un borde claro arriba a la izquierda."""
    a = rnd.uniform(0, math.tau) if angle is None else angle
    pts = [(x, y)]
    for _ in range(steps):
        a += rnd.uniform(-wiggle, wiggle)
        nx, ny = x + math.cos(a) * step, y + math.sin(a) * step
        inside = 4 <= nx < m.w - 4 and 4 <= ny < m.h - 4
        if not inside and not getattr(rnd, "edge", False):
            a += math.pi * 0.6  # una de dentro no llega al borde: se tuerce hacia dentro
            continue
        x, y = nx, ny
        pts.append((x, y))
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if light:
            m.line(x0 - 1, y0 - 1, x1 - 1, y1 - 1, LUZ)
        m.line(x0, y0, x1, y1, v)
    return pts


def wave(m, x, y, length, v=LUZ, under=SOMBRA, amp=1.0):
    """Onda (arena, nieve): una línea curva de luz con su sombra debajo."""
    for i in range(int(length)):
        yy = y + amp * math.sin(i / length * math.pi * 2)
        m.set(x + i, yy, v)
        if under is not None:
            m.set(x + i, yy + 1, under)


def strip(ims, gap=4, bg=(24, 20, 37, 255)):
    W = sum(i.width for i in ims) + gap * (len(ims) + 1)
    H = max(i.height for i in ims) + gap * 2
    out = Image.new("RGBA", (W, H), bg)
    x = gap
    for i in ims:
        out.alpha_composite(i, (x, gap))
        x += i.width + gap
    return out


def up(im, k):
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


def label(im, text, fg=(232, 232, 232, 255)):
    """Pone un nombre encima de una imagen (solo para las vistas)."""
    out = Image.new("RGBA", (im.width, im.height + 12), (24, 20, 37, 255))
    out.alpha_composite(im, (0, 12))
    ImageDraw.Draw(out).text((2, 0), text, fill=fg)
    return out


def grid(ims, cols, gap=6, bg=(24, 20, 37, 255)):
    rows = [ims[i: i + cols] for i in range(0, len(ims), cols)]
    cw = max(i.width for i in ims)
    ch = max(i.height for i in ims)
    out = Image.new("RGBA", (cols * (cw + gap) + gap, len(rows) * (ch + gap) + gap), bg)
    for r, row in enumerate(rows):
        for c, im in enumerate(row):
            out.alpha_composite(im, (gap + c * (cw + gap), gap + r * (ch + gap)))
    return out


def rng(*key):
    return random.Random("|".join(str(k) for k in key))


def mask_of(fn, key, variant):
    """La máscara de una variante: da la vuelta por los bordes y usa el azar de Rnd."""
    m = Mask(wrap=True)
    fn(m, Rnd(key, variant))
    return m


def sheet(cells, cols, cw, ch):
    """Hoja sin márgenes: celdas de cw × ch en filas de `cols`."""
    rows = (len(cells) + cols - 1) // cols
    out = Image.new("RGBA", (cols * cw, rows * ch), (0, 0, 0, 0))
    for i, im in enumerate(cells):
        if im is not None:
            out.alpha_composite(im, ((i % cols) * cw, (i // cols) * ch))
    return out


def save(im, *parts):
    path = os.path.join(OUT, *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path)
    return path
