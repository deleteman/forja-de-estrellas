"""Edificios de los grises (art/manuales/grises/, hoja numerada 1-8). Cada uno se dibuja una vez en
coordenadas de diseño y se pinta a dos escalas: k=1 (pequeño) y k=3 (detalle).
Regla de la especie: pequeños, redondos y lisos; piedra y barro gris al principio, luego acero frío,
cristal negro violeta y luz cian. El haz del platillo y las columnas de la ciudad son luz
semitransparente; las escotillas de la ciudad están encendidas."""
import math
from PIL import Image
from hd_lib import H, mix, ell, ramp

STONE = ["#dad8d2", "#bcb9b2", "#9d9992", "#7d7972", "#5b5752"]
CLAY = ["#e6e2da", "#cdc8bd", "#b0aa9e", "#908a7e", "#6c665a"]
STEEL = ["#eef2f6", "#cfd6de", "#aab4c0", "#86909e", "#626a78"]
GLASS = ["#c4b4ec", "#6a5a8a", "#3e3058", "#24182e"]
CYAN = ["#e6ffff", "#86f6f6", "#34cad2", "#1a8a98"]
DARK = "#16121c"


def fine(h):
    return h.k >= 3


def sphere_shade(cols, x, y, cx, cy, r):
    """Tono de una esfera con luz arriba a la izquierda (coordenadas de diseño)."""
    d = math.hypot(x - (cx - r * 0.35), y - (cy - r * 0.35)) / (r * 1.35)
    return ramp(cols, d)


def window(h, cx, cy, r, lit=False):
    h.fill(ell(cx, cy, r + 0.35, r + 0.35), STEEL[3])
    h.fill(ell(cx, cy, r, r), lambda x, y: (CYAN[1] if lit else GLASS[2]) if (y / h.k) > cy - r * 0.2 else (CYAN[0] if lit else GLASS[1]))
    if fine(h) and not lit:
        h.fill(ell(cx - r * 0.35, cy - r * 0.35, r * 0.3, r * 0.3), GLASS[0])


def door(h, cx, base, w, hh, glow=True):
    r = w / 2
    h.fill(lambda x, y: (abs(x - cx) <= r and base - hh + r <= y <= base) or
           ((x - cx) ** 2 + (y - (base - hh + r)) ** 2 <= r * r and y < base - hh + r), DARK)
    if glow and fine(h):
        h.fill(lambda x, y: abs(x - cx) <= r * 0.55 and base - 0.8 <= y <= base, CYAN[3])


def light_layer(size, pixels_alpha):
    """Capa de luz semitransparente: lista de ((x, y), (r, g, b, a))."""
    im = Image.new("RGBA", size, (0, 0, 0, 0))
    for (x, y), c in pixels_alpha:
        if 0 <= x < size[0] and 0 <= y < size[1]:
            im.putpixel((x, y), c)
    return im


# ---------------------------------------------------------------- 1 · Tribus: cueva entre rocas
def cueva(k=1):
    h = H(28, 22, k)
    rocks = [(7, 14, 6, 6), (15, 9, 7, 6.5), (22, 13, 5.5, 6.5), (11, 18, 7, 3.5), (21, 18.5, 5.5, 3), (5, 18.5, 4, 3)]
    for cx, cy, rx, ry in sorted(rocks, key=lambda r: r[1]):
        h.fill(lambda x, y, cx=cx, cy=cy, rx=rx, ry=ry: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 and y <= 20.5,
               lambda x, y, cx=cx, cy=cy, rx=rx: sphere_shade(STONE, x / k, y / k, cx, cy, rx))
        if fine(h):   # grieta entre rocas: borde oscuro abajo de cada una
            h.fill(lambda x, y, cx=cx, cy=cy, rx=rx, ry=ry: 0.86 <= ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 and y > cy and y <= 20.5, STONE[4])
    # boca de la cueva
    mouth = [(10.5, 20.5), (11, 14), (13, 10.5), (15.5, 11.5), (16.5, 15), (16.8, 20.5)]

    def in_poly(x, y):
        inside = False
        for (ax, ay), (bx, by) in zip(mouth, mouth[1:] + mouth[:1]):
            if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
                inside = not inside
        return inside
    h.fill(in_poly, lambda x, y: DARK if (x / k) > 12.2 else "#2a2630")
    h.outline()
    return h


# ---------------------------------------------------------------- 2 · Metales: cúpulas de barro
def burbujas(k=1):
    h = H(39, 19, k)
    domes = [(16.5, 5.8, 8.2), (7.5, 6.5, 9.5), (31.5, 5.5, 8.6)]   # cx, rx, ry (la de atrás primero); la tercera, suelta
    base = 17.5
    for cx, rx, ry in domes:
        h.fill(lambda x, y, cx=cx, rx=rx, ry=ry: y <= base and ((x - cx) / rx) ** 2 + ((y - base) / ry) ** 2 <= 1,
               lambda x, y, cx=cx, rx=rx, ry=ry: sphere_shade(CLAY, x / k, y / k, cx, base - ry * 0.5, max(rx, ry)))
        if fine(h):
            h.fill(lambda x, y, cx=cx, rx=rx: abs(y - base + 0.4) < 0.35 and abs(x - cx) <= rx, CLAY[3])
    for cx, cy, r, lit in ((4.8, 12, 1.1, False), (9.8, 10.2, 1.0, True), (17, 11.2, 1.0, False),
                           (20.2, 14.2, 0.8, False), (29.6, 11.6, 1.0, True), (34.2, 14.2, 0.8, False)):
        window(h, cx, cy, r, lit=lit)
    door(h, 7.5, base, 2.6, 3)
    door(h, 18.5, base, 2.2, 2.6)
    door(h, 32.5, base, 2.2, 2.6)
    h.outline()
    return h


# ---------------------------------------------------------------- 3 · Industrial: tanques unidos por tubos
def tanques(k=1):
    h = H(42, 18, k)
    tanks = [(7, 10, 8.5), (21, 7.5, 7), (34.5, 8.5, 7)]   # cx, ancho, alto
    base = 16.5
    # tubos entre los tanques (detrás)
    for x0, x1 in ((11.5, 17.5), (24.5, 30.5)):
        h.fill(lambda x, y, x0=x0, x1=x1: x0 <= x <= x1 and 9.6 <= y <= 11.2,
               lambda x, y: STEEL[1] if (y / k) < 10.2 else STEEL[2] if (y / k) < 10.8 else STEEL[3])
        if fine(h):
            for rx_ in (x0 + 1.5, (x0 + x1) / 2, x1 - 1.5):
                h.rect(rx_, 9.4, rx_ + 0.5, 11.4, STEEL[3])
    for cx, w, hh in tanks:
        top = base - hh
        h.fill(lambda x, y, cx=cx, w=w, top=top: abs(x - cx) <= w / 2 and top <= y <= base,
               lambda x, y, cx=cx, w=w: ramp(STEEL, 0.05 + ((x / k) - (cx - w / 2)) / w * 0.9))
        h.fill(ell(cx, top, w / 2, 1.1), STEEL[0])
        h.fill(ell(cx, top, w / 2 - 1.2, 0.55), STEEL[2])
        if fine(h):
            h.fill(lambda x, y, cx=cx, w=w: abs(x - cx) <= w / 2 and abs(y - base + 2) < 0.2, STEEL[3])
        door(h, cx - 0.5, base, 2.2, 3.2)
        window(h, cx - w / 2 + 1.6, top + 2.6, 0.75)
        window(h, cx + w / 2 - 1.6, top + 2.6, 0.75, lit=(cx == 21))
    h.outline()
    return h


# ---------------------------------------------------------------- 4 · Electrónica: casa bulbo sobre tallo
def bulbo(k=1):
    h = H(26, 36, k)
    cx, cy, r = 13, 11, 7.5
    # raíces que se abren en la base
    for pts in ([(12, 29), (10, 32), (7, 34)], [(13, 29), (13, 34)], [(14, 29), (16, 32), (19.5, 34)], [(12.5, 30), (9.5, 34.2)]):
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            n = int(max(abs(bx - ax), abs(by - ay)) * k * 3) + 1
            for s in range(n + 1):
                t = s / n
                px, py = ax + (bx - ax) * t, ay + (by - ay) * t
                h.fill(ell(px, py, 0.6, 0.5), STEEL[3] if px > cx else STEEL[2])
    # tallo con dos ranuras
    h.fill(lambda x, y: 17 <= y <= 30 and abs(x - cx) <= 1.6 + max(0, y - 27) * 0.35,
           lambda x, y: STEEL[1] if (x / k) < cx - 0.4 else STEEL[2] if (x / k) < cx + 0.8 else STEEL[3])
    if fine(h):
        h.fill(lambda x, y: abs(x - cx - 0.2) <= 0.18 and 19 <= y <= 27, CYAN[2])
    # dos cúpulas pequeñas arriba
    for dx in (-4.2, 4.2):
        h.fill(lambda x, y, dx=dx: ((x - cx - dx) / 2.4) ** 2 + ((y - 4.6) / 2.2) ** 2 <= 1 and y <= 5.2,
               lambda x, y, dx=dx: sphere_shade(STEEL, x / k, y / k, cx + dx, 4, 2.4))
        h.fill(ell(cx + dx, 4.4, 1.0, 0.8), GLASS[1])
    # el bulbo
    h.fill(ell(cx, cy, r, r * 0.95), lambda x, y: sphere_shade(STEEL, x / k, y / k, cx, cy, r))
    if fine(h):
        h.fill(lambda x, y: abs(y - cy - 3.2) < 0.2 and ell(cx, cy, r, r * 0.95)(x, y), STEEL[3])
    # estructura central redonda
    h.fill(ell(cx + 0.5, cy + 0.8, 3.0, 2.9), STEEL[4])
    h.fill(ell(cx + 0.5, cy + 0.8, 2.4, 2.3), lambda x, y: STEEL[1] if (x / k) < cx + 0.2 else STEEL[2])
    h.fill(ell(cx + 0.5, cy + 0.8, 1.2, 1.15), CYAN[2])
    h.fill(ell(cx + 0.2, cy + 0.5, 0.55, 0.5), CYAN[0])
    # ventanita a la izquierda
    window(h, cx - 4.4, cy + 0.6, 1.0)
    h.outline()
    return h


# ---------------------------------------------------------------- 5 · Átomo: cúpula enterrada con ojos
def cupula_ojos(k=1):
    h = H(32, 15, k)
    cx, base = 16, 12

    def eye(ex, ey, ang):
        ca, sa = math.cos(ang), math.sin(ang)

        def f(x, y):
            u = (x - ex) * ca + (y - ey) * sa
            v = -(x - ex) * sa + (y - ey) * ca
            return (u / 2.6) ** 2 + (v / 1.35) ** 2 <= 1
        return f
    h.fill(lambda x, y: y <= base and ((x - cx) / 8) ** 2 + ((y - base) / 8.5) ** 2 <= 1,
           lambda x, y: sphere_shade(STEEL, x / k, y / k, cx, base - 4, 8))
    for ex, ang in ((12.4, 0.45), (19.6, -0.45)):
        f = eye(ex, 6.6, ang)
        h.fill(lambda x, y, f=f: f(x, y), GLASS[3])
        if fine(h):
            h.fill(ell(ex - 0.9, 6.1, 0.7, 0.35), GLASS[0])
    # montículo de tierra alrededor
    def mound(x, y):
        top = 10.4 + 0.9 * math.sin(x * 1.3) * (abs(x - cx) < 9) - (2.2 if abs(x - cx) > 7.5 else 0) * 0
        edge = abs(x - cx) <= 14.5 - (y - 10) * 0.0
        return y >= top and y <= 14 and abs(x - cx) <= 15 - (14 - y) * 1.3 and edge
    h.fill(mound, lambda x, y: CLAY[3] if (y / k) > 12.5 else CLAY[2] if (x / k) < cx else CLAY[3])
    h.outline()
    return h


# ---------------------------------------------------------------- 6 · Espacial: platillo posado sobre patas
def platillo(h, cx, cy, rx, ry, dome_rx, dome_ry, lights=True):
    k = h.k
    # cúpula de arriba
    h.fill(lambda x, y: y <= cy - ry * 0.3 and ((x - cx) / dome_rx) ** 2 + ((y - cy + ry * 0.3) / dome_ry) ** 2 <= 1,
           lambda x, y: sphere_shade(GLASS[:3] + [GLASS[3]], x / k, y / k, cx, cy - dome_ry * 0.6, dome_rx) if fine(h) else GLASS[1])
    if fine(h):
        h.fill(ell(cx - dome_rx * 0.4, cy - ry * 0.3 - dome_ry * 0.55, dome_rx * 0.25, dome_ry * 0.18), GLASS[0])
    # disco: canto oscuro abajo, cara de arriba clara
    h.fill(ell(cx, cy + ry * 0.35, rx, ry), STEEL[3])
    h.fill(ell(cx, cy, rx, ry * 0.85), lambda x, y: STEEL[0] if (y / k) < cy - ry * 0.2 and (x / k) < cx else STEEL[1] if (x / k) < cx + rx * 0.4 else STEEL[2])
    if lights:
        for i in range(-3, 4):
            lx = cx + i * rx / 4.3
            ly = cy + ry * 0.55 * math.sqrt(max(0, 1 - ((lx - cx) / rx) ** 2))
            h.fill(ell(lx, ly + 0.2, 0.5, 0.35), CYAN[1])


def platillo_patas(k=1):
    h = H(36, 22, k)
    cx, cy = 18, 9.5
    # patas con pies redondos (detrás del disco)
    for (ax, ay, bx, by) in ((12, 11, 7, 18.5), (18, 11.5, 18, 19), (24, 11, 29, 18.5)):
        n = int(max(abs(bx - ax), abs(by - ay)) * k * 3) + 1
        for s in range(n + 1):
            t = s / n
            h.fill(ell(ax + (bx - ax) * t, ay + (by - ay) * t, 0.45, 0.45), STEEL[3])
        h.fill(ell(bx, by + 0.3, 1.2, 0.7), STEEL[2])
    platillo(h, cx, cy, 15.5, 2.8, 5.5, 4.5)
    h.outline()
    return h


# ---------------------------------------------------------------- 7 · Interestelar: platillo que flota con su haz
def platillo_haz(k=1):
    h = H(36, 32, k)
    cx, cy = 18, 6.5
    platillo(h, cx, cy, 15.5, 2.8, 5.5, 4.5)
    h.outline()
    saucer = h.image()
    pad = h.pad
    W, Ht = saucer.size
    px = []
    y0, y1 = (cy + 2.2) * k + pad, 30.5 * k + pad
    for y in range(int(y0), int(y1)):
        t = (y - y0) / (y1 - y0)
        half = (3.6 + 6.5 * t) * k
        for x in range(int(cx * k + pad - half), int(cx * k + pad + half) + 1):
            edge = abs(x - (cx * k + pad)) / half
            a = int(70 + 40 * (1 - t)) if edge < 0.85 else 130
            c = (134, 246, 246) if edge < 0.85 else (230, 255, 255)
            px.append(((x, y), c + (a,)))
    # charco de luz en el suelo
    for y in range(int(29 * k + pad), int(32 * k + pad)):
        for x in range(W):
            if ((x + 0.5 - (cx * k + pad)) / (10.5 * k)) ** 2 + ((y + 0.5 - (30.5 * k + pad)) / (1.4 * k)) ** 2 <= 1:
                px.append(((x, y), (180, 255, 255, 120)))
    out = light_layer((W, Ht), px)
    out.alpha_composite(saucer)
    return out


# ---------------------------------------------------------------- 8 · Galáctica: ciudad bajo tierra
def escotillas(k=1):
    h = H(46, 34, k)
    slabs = [(3, 29, 18, 3.5), (24, 28, 18, 3.5)]   # x, y del borde de delante, ancho, fondo
    windows = []
    for sx, sy, sw, sd in slabs:
        skew = 1.6

        def slab(x, y, sx=sx, sy=sy, sw=sw, sd=sd):
            if not sy - sd <= y <= sy:
                return False
            off = (sy - y) * skew
            return sx + off <= x <= sx + sw + off
        h.fill(slab, lambda x, y, sy=sy: STEEL[2] if (y / k) > sy - 0.6 else STEEL[1])
        h.fill(lambda x, y, sx=sx, sy=sy, sw=sw: sy < y <= sy + 0.9 and sx <= x <= sx + sw, STEEL[3])  # canto
        for i in range(3):
            wx = sx + 2.2 + i * (sw - 3) / 3 + 0.5
            wy = sy - sd / 2
            off = (sy - wy) * skew
            x0 = wx + off
            h.fill(lambda x, y, x0=x0, wy=wy: abs(y - wy) <= 1.0 and x0 <= x - (sy - y) * skew + (sy - wy) * skew <= x0 + 3.2,
                   lambda x, y: CYAN[1] if fine(h) and ((x // 3) % 4 == 0) else CYAN[0] if fine(h) else CYAN[1])
            windows.append((x0 + 1.6, wy))
    h.outline()
    base = h.image()
    pad = h.pad
    W, Ht = base.size
    px = []
    for wx, wy in windows:
        X = wx * k + pad
        for y in range(int(1 * k + pad), int((wy - 0.8) * k + pad)):
            t = (y - (1 * k + pad)) / max(1, (wy - 1.8) * k)
            half = max(1, int(0.9 * k))
            for x in range(int(X - half), int(X + half) + 1):
                a = int(25 + 105 * t)
                edge = abs(x - X) >= half
                px.append(((x, y), ((230, 255, 255) if edge else (134, 246, 246)) + (a,)))
    out = light_layer((W, Ht), px)
    out.alpha_composite(base)
    return out


# nombre de archivo, función; en orden de etapa.
EDIFICIOS = [
    ("cueva", cueva),                   # Tribus (1)
    ("burbujas", burbujas),             # Metales (2)
    ("tanques", tanques),               # Industrial (3)
    ("bulbo", bulbo),                   # Electrónica (4)
    ("cupula-ojos", cupula_ojos),       # Átomo (5)
    ("platillo-patas", platillo_patas), # Espacial (6)
    ("platillo-haz", platillo_haz),     # Interestelar (7)
    ("escotillas", escotillas),         # Galáctica (8)
]
