"""Edificios de los altos blancos (art/manuales/altos-blancos/, hoja numerada 1-8). Cada uno se dibuja
una vez en coordenadas de diseño y se pinta a dos escalas: k=1 (pequeño) y k=3 (detalle).
Regla de la especie: altos, finos y simétricos; mármol blanco, oro pálido, cristal de hielo lila.
Los anillos de Átomo y Espacial flotan (con hueco); la ciudad galáctica flota sobre su sombra."""
import math
from PIL import Image
from hd_lib import H, mix, tri, ell, ramp

MARBLE = ["#ffffff", "#f2f0f7", "#dedaea", "#c0b9d2", "#978fae"]
GOLD = ["#fff2b4", "#f2d474", "#d4ac44", "#a47c2a"]
ICE = ["#f4f6ff", "#d0d8ff", "#a8aef4", "#7e7cd6", "#524ea0"]
GLOW = "#e6f6ff"
HIDE = ["#faf2e2", "#e8dcc2", "#ccbc9c", "#a49274", "#7a6a50"]
DARK = "#2a2438"


def fine(h):
    return h.k >= 3


def shade(cols, x, x0, x1):
    return ramp(cols, max(0.0, min(0.999, (x - x0) / max(0.01, x1 - x0))))


def oblique(h, x, y, w, hh, d, front, side, top):
    k = h.k
    X, Y, W, HH, D = round(x * k), round(y * k), round(w * k), round(hh * k), round(d * k)
    h.box(X, Y, X + W - 1, Y + HH - 1, front)
    for i in range(D):
        h.box(X + W + i, Y - i - 1, X + W + i, Y + HH - 2 - i, side)
    for j in range(1, D + 1):
        h.box(X + j, Y - j, X + W - 1 + j, Y - j, top)
    return X, Y, W, HH, D


def arch(h, x, y, w, hh, col, frame=None):
    """Hueco con arco (ventana o puerta), en diseño; (x, y) arriba a la izquierda."""
    r = w / 2
    if frame:
        h.fill(lambda px, py: (x - 0.35 <= px <= x + w + 0.35 and y + r <= py <= y + hh) or
               ((px - x - r) ** 2 + (py - y - r) ** 2 <= (r + 0.35) ** 2 and py < y + r), frame)
    h.fill(lambda px, py: (x <= px <= x + w and y + r <= py <= y + hh) or
           ((px - x - r) ** 2 + (py - y - r) ** 2 <= r * r and py < y + r), col)


def ring(h, cx, cy, rx, ry, hole, part, th=0.7):
    """Anillo plano que flota: `part` = "back" (mitad de atrás), "front" o "all". Tiene grosor."""
    irx, iry = rx - hole, max(0.2, ry - hole * ry / rx)

    def side_ok(y):
        return part == "all" or (part == "back" and y < cy) or (part == "front" and y >= cy)

    def band(x, y, oy=0.0):
        return ((x - cx) / rx) ** 2 + ((y - cy - oy) / ry) ** 2 <= 1 and not ((x - cx) / irx) ** 2 + ((y - cy - oy) / iry) ** 2 <= 1
    # canto (debajo), luego la cara de arriba
    h.fill(lambda x, y: side_ok(y) and band(x, y, th) and not band(x, y), lambda x, y: GOLD[3] if fine(h) else GOLD[2])
    h.fill(lambda x, y: side_ok(y) and band(x, y),
           lambda x, y: GOLD[0] if (y / h.k) < cy - ry * 0.3 and (x / h.k) < cx else GOLD[1] if (x / h.k) < cx + rx * 0.4 else GOLD[2])
    if fine(h):   # brillo lila en el borde interior
        h.fill(lambda x, y: side_ok(y) and band(x, y) and ((x - cx) / (irx + 0.45)) ** 2 + ((y - cy) / (iry + 0.3)) ** 2 <= 1, ICE[1])


# ---------------------------------------------------------------- 1 · Tribus: tienda alta
def tienda(k=1):
    h = H(18, 32, k)
    cx = 9

    def body(x, y):
        if not 3 <= y <= 30:
            return False
        t = (y - 3) / 27
        return abs(x - cx) <= 2 + 6.5 * t

    h.fill(body, lambda x, y: shade(HIDE, x / k, cx - 8.5, cx + 8.5))
    # costuras de las pieles
    for s in (-0.5, 0.5):
        for i in range(60):
            t = i / 59
            y = 3 + 27 * t
            x = cx + s * (2 + 6.5 * t) * 0.9
            h.rect(x - 0.15, y, x + 0.15, y, HIDE[3] if fine(h) else HIDE[2])
    # palos que asoman arriba
    for dx in (-1.4, 0, 1.4):
        h.fill(lambda x, y, dx=dx: abs(x - (cx + dx * (1 + (3 - y) * 0.25))) <= 0.35 and 0.3 <= y <= 3.2, HIDE[4])
    # solapa abierta (la puerta)
    h.fill(tri(cx + 1.5, 13, cx - 1.5, 30, cx + 5.5, 30), DARK)
    h.fill(tri(cx + 1.5, 13, cx + 5.5, 30, cx + 7.4, 29), HIDE[2])   # la solapa doblada
    h.outline()
    return h


# ---------------------------------------------------------------- 2 · Metales: torre almenada
def torre_almenada(k=1):
    h = H(20, 42, k)
    # el techo, visto desde arriba detrás de las almenas, va oscuro para que se lean los huecos
    X, Y, W, HH, D = oblique(h, 2, 7, 11, 33, 3, MARBLE[1], MARBLE[3], MARBLE[4])
    h.box(X + W - round(1.5 * k), Y, X + W - 1, Y + HH - 1, MARBLE[2])
    # tres almenas anchas, con huecos que no tape el contorno grueso
    for i, mx in enumerate((2, 6.4, 10.8)):
        h.rect(mx, 1.6, mx + 2.1, 7, MARBLE[1] if i < 2 else MARBLE[2])
        if fine(h):
            h.rect(mx, 1.6, mx + 2.1, 1.9, MARBLE[0])
    for j in range(D):
        h.box(X + W + j, Y - j - 1 - round(3.2 * k), X + W + j, Y - j - 1, MARBLE[3])
    # estrías del lateral
    if fine(h):
        for j in range(1, D, 3):
            h.box(X + W + j, Y + 3 * k - j, X + W + j, Y + HH - 2 - j, MARBLE[4])
    else:
        h.box(X + W + 1, Y + 3 - 1, X + W + 1, Y + HH - 3, MARBLE[4])
    # franjas de oro entre pisos
    for fy in (18.5, 29.5):
        h.rect(2, fy, 12.9, fy + 0.6, GOLD[1])
    # ventanas en arco y puerta
    for wy in (9.5, 21):
        arch(h, 3.8, wy, 2.2, 4.5, ICE[3], frame=GOLD[2])
        arch(h, 8.4, wy, 2.2, 4.5, ICE[3], frame=GOLD[2])
        if fine(h):
            h.rect(4.2, wy + 1.2, 4.6, wy + 3.5, ICE[1])
    arch(h, 5.2, 31.5, 4.4, 8.5, DARK, frame=GOLD[2])
    if fine(h):
        h.rect(7.3, 33, 7.5, 40, MARBLE[4])
        h.fill(ell(8.6, 36.5, 0.3, 0.3), GOLD[1])
    h.outline()
    return h


# ---------------------------------------------------------------- 3 · Industrial: torre de vapor
def torre_vapor(k=1):
    h = H(42, 46, k)
    # torre fina con cuadrícula
    X, Y, W, HH, D = oblique(h, 2, 10, 6, 34, 2, MARBLE[1], MARBLE[3], MARBLE[0])
    for gy in range(int(Y) + 3 * k, int(Y + HH), 4 * k):
        h.box(X, gy, X + W - 1, gy, MARBLE[3])
    h.box(X + W // 2, Y, X + W // 2, Y + HH - 1, MARBLE[3])
    h.rect(3, 38, 5, 43.9, DARK)
    # chimenea en escalón
    for (x0, y0, x1, y1) in ((4, 5, 5.4, 9.9), (4, 4, 7, 5.3), (5.6, 1, 7, 5)):
        h.rect(x0, y0, x1, y1, GOLD[2])
    # puente en arco
    h.fill(lambda x, y: 10 <= x <= 18 and 13 <= y <= 15.5 and not ((x - 14) / 4) ** 2 + ((y - 19) / 4.5) ** 2 <= 1, MARBLE[2])
    h.rect(10, 13, 18, 13.5, GOLD[1])
    # edificio del medio
    X2, Y2, W2, HH2, D2 = oblique(h, 18, 12, 9, 32, 2.5, MARBLE[1], MARBLE[3], MARBLE[0])
    for wy in (15, 22, 29):
        h.rect(20, wy, 24.8, wy + 3.4, GOLD[2])
        h.rect(20.5, wy + 0.5, 24.3, wy + 2.9, ICE[3] if wy != 22 else GLOW)
        h.rect(22.3, wy + 0.5, 22.6, wy + 2.9, GOLD[2]); h.rect(20.5, wy + 1.6, 24.3, wy + 1.9, GOLD[2])
    h.rect(21, 37, 24, 43.9, DARK)
    # tubo del techo al tanque
    for (x0, y0, x1, y1) in ((24, 6, 25.4, 11), (24, 5, 34.4, 6.4), (33, 5, 34.4, 30)):
        h.rect(x0, y0, x1, y1, GOLD[1])
        if fine(h):
            h.rect(x0, y0, x0 + 0.3, y1, GOLD[0])
    # tanque redondo con ventana
    h.fill(lambda x, y: 30 <= x <= 38 and 31 <= y <= 43.9, lambda x, y: shade(MARBLE, x / k, 30, 38.5))
    h.fill(ell(34, 31, 4, 1.1), MARBLE[0])
    h.fill(ell(34, 31, 1.6, 0.5), GOLD[2])
    h.rect(32, 35, 36, 39, GOLD[2]); h.rect(32.5, 35.5, 35.5, 38.5, ICE[2])
    for by in (33, 41.5):
        h.rect(30, by, 38, by + 0.5, GOLD[2])
    h.outline()
    return h


# ---------------------------------------------------------------- 4 · Electrónica: obelisco con franjas de luz
def obelisco(k=1):
    h = H(18, 46, k)
    X, Y, W, HH, D = oblique(h, 3, 5, 9, 39, 3, MARBLE[1], MARBLE[3], MARBLE[0])
    h.box(X + W - round(1.5 * k), Y, X + W - 1, Y + HH - 1, MARBLE[2])
    for fy in (11, 19, 27, 35):
        h.rect(3, fy, 11.9, fy + 1.2, ICE[2])
        h.rect(3, fy + 0.3, 11.9, fy + 0.8, GLOW)
        for j in range(D):
            h.box(X + W + j, round(fy * k) - j - 1, X + W + j, round((fy + 1.2) * k) - j - 1, ICE[3])
    h.rect(3, 5, 11.9, 5.6, GOLD[1])
    h.rect(6, 40, 9, 43.9, DARK)
    h.outline()
    return h


# ---------------------------------------------------------------- 5 · Átomo: aguja con anillos que flotan
def aguja_anillos(k=1):
    h = H(32, 52, k)
    cx = 16

    def hw(y):
        return 0.5 + 6.5 * max(0.0, (y - 1) / 49) ** 2.3

    rings = [(cx, 13, 7.5, 1.3, 2.6), (cx, 31, 11.5, 2.0, 4.0)]
    for r in rings:
        ring(h, *r, part="back")

    def spire(x, y):
        if not 1 <= y <= 50:
            return False
        if abs(x - cx) > hw(y):
            return False
        return not (y > 42 and abs(x - cx) < (y - 42) * 0.42)   # arco entre las patas
    h.fill(spire, lambda x, y: shade(MARBLE, x / k, cx - hw(y / k), cx + hw(y / k)))
    if fine(h):
        for y in range(3 * k, 50 * k, 5):
            for x in range(h.w):
                if h.has(x, y) and spire(x / k, y / k):
                    h.set(x, y, mix(h.get(x, y), MARBLE[4], 0.35))
    h.fill(ell(cx, 1.2, 0.6, 0.8), GLOW)
    for r in rings:
        ring(h, *r, part="front")
    h.outline()
    return h


# ---------------------------------------------------------------- 6 · Espacial: torre con anillos a los lados
def torre_anillos(k=1):
    h = H(40, 52, k)
    cx = 20

    def hw(y):
        return 1.6 + 2.2 * (y - 2) / 48

    h.fill(lambda x, y: 2 <= y <= 50 and abs(x - cx) <= hw(y), lambda x, y: shade(MARBLE, x / k, cx - hw(y / k), cx + hw(y / k)))
    h.rect(cx - 1.6, 1.4, cx + 1.6, 2.2, GOLD[1])
    # ventanas en ranura
    for y0, y1 in ((8, 22), (27, 40)):
        h.fill(lambda x, y, y0=y0, y1=y1: abs(x - cx + 0.6) <= 0.55 and y0 <= y <= y1, ICE[4])
        if fine(h):
            h.fill(lambda x, y, y0=y0, y1=y1: abs(x - cx + 0.6) <= 0.2 and y0 + 1 <= y <= y1 - 1, GLOW)
    h.rect(cx - 1.5, 45, cx + 1.5, 50, DARK)
    # anillos que flotan sueltos: tres grandes a la izquierda, tres que se achican a la derecha
    for cy in (9, 14.5, 20):
        ring(h, 8.5, cy, 6.5, 1.5, 2.2, "all")
    for cy, rx in ((31, 6), (35.5, 4.6), (39.5, 3.2)):
        ring(h, 32, cy, rx, 1.2, max(1.2, rx * 0.36), "all")
    h.outline()
    return h


# ---------------------------------------------------------------- 7 · Interestelar: esquirlas de cristal
def esquirlas(k=1):
    h = H(44, 44, k)
    shards = [(24, 2, 9.5), (13, 6, 8.5), (33, 9, 8.5), (6, 15, 7.5), (19, 18, 6.5), (39, 19, 6.5), (28, 22, 6)]
    base = 42

    for cx, top, bw in sorted(shards, key=lambda s: s[1]):
        def inside(x, y, cx=cx, top=top, bw=bw):
            if not top <= y <= base:
                return False
            t = (y - top) / (base - top)
            return abs(x - cx) <= 0.8 + (bw / 2 - 0.8) * t ** 0.8

        def col(x, y, cx=cx, top=top, bw=bw):
            xd, yd = x / k, y / k
            c = ICE[1] if xd < cx - 0.4 else ICE[2] if xd < cx + bw * 0.18 else ICE[3]
            if fine(h) and abs(xd - (cx - 0.4)) < 0.17:
                c = ICE[0]                                       # arista de luz
            return c
        h.fill(inside, col)
        # puerta en arco en la base de las más grandes
        if bw >= 8:
            arch(h, cx - 1.1, base - 4.5, 2.2, 4.5, DARK)
    if fine(h):
        for cx, top, bw in shards:
            h.fill(ell(cx, top + 0.6, 0.5, 0.5), GLOW)
    h.outline()
    return h


# ---------------------------------------------------------------- 8 · Galáctica: ciudad flotante bajo cúpula
def ciudad_flotante(k=1):
    W, Hd = 62, 48
    h = H(W, Hd, k)
    cx, plate_y = 31, 33

    # agujas con anillos dentro de la cúpula
    def mini_spire(sx, top, bw, rings_at):
        for ry in rings_at:
            ring(h, sx, ry, bw * 1.4, 0.55, bw * 0.55, "back", th=0.35)
        h.fill(lambda x, y: top <= y <= plate_y and abs(x - sx) <= 0.35 + (bw / 2) * ((y - top) / (plate_y - top)) ** 1.6,
               lambda x, y: MARBLE[1] if x / k < sx else MARBLE[3])
        for ry in rings_at:
            ring(h, sx, ry, bw * 1.4, 0.55, bw * 0.55, "front", th=0.35)

    mini_spire(14, 16, 4, (24,))
    mini_spire(20, 11, 4.5, (19, 26))
    mini_spire(27, 7, 5, (15, 24))
    mini_spire(35, 9, 5, (17,))
    mini_spire(42, 14, 4.5, (22,))
    mini_spire(48, 19, 3.5, ())
    # placa flotante con su canto y luces
    h.fill(ell(cx, plate_y + 1.6, 27, 3), lambda x, y: GOLD[2] if y / k < plate_y + 2 else GOLD[3])
    h.fill(ell(cx, plate_y, 27, 2.6), lambda x, y: MARBLE[1] if x / k < cx else MARBLE[2])
    if fine(h):
        for i in range(-24, 25, 4):
            h.fill(ell(cx + i, plate_y + 2.6 - abs(i) / 24 * 0.9, 0.45, 0.3), ICE[1])
    h.outline()
    city = h.image()

    out = Image.new("RGBA", city.size, (0, 0, 0, 0))
    pad = h.pad
    # sombra en el suelo, separada de la placa
    sh = Image.new("RGBA", city.size, (0, 0, 0, 0))
    scx, scy, srx, sry = cx * k + pad, 44.5 * k + pad, 21 * k, 2.2 * k
    for y in range(city.height):
        for x in range(city.width):
            if ((x + 0.5 - scx) / srx) ** 2 + ((y + 0.5 - scy) / sry) ** 2 <= 1:
                sh.putpixel((x, y), (30, 24, 40, 90))
    out.alpha_composite(sh)
    out.alpha_composite(city)
    # cúpula de cristal lila
    dome = Image.new("RGBA", city.size, (0, 0, 0, 0))
    dcx, dcy, drx, dry = cx * k + pad, plate_y * k + pad, 25.5 * k, 27 * k
    for y in range(city.height):
        for x in range(city.width):
            if y + 0.5 > dcy:
                continue
            v = ((x + 0.5 - dcx) / drx) ** 2 + ((y + 0.5 - dcy) / dry) ** 2
            if v <= 1:
                a, col = (48 if v < 0.85 else 90), (200, 200, 255)
                hv = ((x + 0.5 - dcx + 8 * k) / (drx * 0.72)) ** 2 + ((y + 0.5 - dcy + 9 * k) / (dry * 0.72)) ** 2
                if 0.86 <= hv <= 1.0 and x + 0.5 < dcx - 4 * k and y + 0.5 < dcy - 10 * k:
                    a, col = 170, (255, 255, 255)
                dome.putpixel((x, y), col + (a,))
            elif v <= 1.04 + 0.03 * (k > 1):
                dome.putpixel((x, y), (236, 236, 255, 225))
            elif v <= 1.08 + 0.06 * (k > 1):
                dome.putpixel((x, y), (42, 28, 30, 210))
    out.alpha_composite(dome)
    return out


# nombre de archivo, función; en orden de etapa.
EDIFICIOS = [
    ("tienda", tienda),                     # Tribus (1)
    ("torre-almenada", torre_almenada),     # Metales (2)
    ("torre-vapor", torre_vapor),           # Industrial (3)
    ("obelisco", obelisco),                 # Electrónica (4)
    ("aguja-anillos", aguja_anillos),       # Átomo (5)
    ("torre-anillos", torre_anillos),       # Espacial (6)
    ("esquirlas", esquirlas),               # Interestelar (7)
    ("ciudad-flotante", ciudad_flotante),   # Galáctica (8)
]
