"""Edificios reptilianos (art/manuales/reptilianos/). Cada uno se dibuja una vez en coordenadas de
diseño y se pinta a dos escalas: k=1 (pequeño) y k=3 (detalle, con texturas).
Regla de la especie: bajos, anchos y medio enterrados; ventanas en ranura como sus pupilas;
escamas, crestas y calor (lava, piedra que guarda el sol)."""
import math
from hd_lib import H, hsh, mix, tri, ell, ramp

ADOBE = ["#f4d29c", "#e2b478", "#c8945a", "#a87440", "#80562e"]
BASALT = ["#7a7276", "#5e575e", "#48424a", "#343036", "#242026"]
SCALE = ["#a8cc64", "#88b04c", "#6a903c", "#4c6e2c", "#34501e"]
AMBER = ["#fff0b8", "#ffc860", "#f09838", "#c06a24", "#7a3a14"]
LAVA = ["#fff4b0", "#ffc040", "#ff7a20", "#d03a10", "#801c0c"]
BONE = ["#fff6e0", "#f0dcb4", "#dcc08e", "#bc9e6e", "#8e7450"]
SLIT = "#2a1a10"


def fine(h):
    return h.k >= 3


def shade_x(cols, x, x0, x1):
    return ramp(cols, (x - x0) / max(1, x1 - x0))


def oblique(h, x, y, w, hh, d, front, side, top):
    """Caja en coordenadas de diseño: frente, lateral derecho (sube 1 por columna) y techo."""
    k = h.k
    X, Y, W, HH, D = round(x * k), round(y * k), round(w * k), round(hh * k), round(d * k)
    h.box(X, Y, X + W - 1, Y + HH - 1, front)
    for i in range(D):
        h.box(X + W + i, Y - i - 1, X + W + i, Y + HH - 2 - i, side)
    for j in range(1, D + 1):
        h.box(X + j, Y - j, X + W - 1 + j, Y - j, top)
    return X, Y, W, HH, D


def scales(h, pts, cols, seed=1):
    """Escamas en filas desplazadas: cada escama con luz arriba y borde oscuro abajo."""
    for (x, y) in pts:
        row = y // 3
        off = 2 if row % 2 else 0
        fx, fy = (x + off) % 4, y % 3
        t = hsh((x + off) // 4, row, seed)
        c = cols[1] if t < 0.5 else cols[2] if t < 0.85 else cols[0]
        if fy == 2 or fx == 3:
            c = cols[3]
        elif fy == 0 and fx in (1, 2):
            c = mix(c, "#ffffff", 0.2)
        h.set(x, y, c)


def adobe_tex(h, x, y, base):
    """Adobe: tono base con hiladas suaves y motas."""
    c = base
    if fine(h):
        if y % 6 == 5:
            c = mix(c, "#000000", 0.1)
    return c


def slit(h, x, y, w, hh, glow=True):
    """Ventana en ranura (diseño): oscura, con brillo ámbar en el centro."""
    k = h.k
    X0, Y0, X1, Y1 = round(x * k), round(y * k), round((x + w) * k) - 1, round((y + hh) * k) - 1
    h.box(X0, Y0, X1, Y1, SLIT)
    if glow:
        if fine(h):
            h.box(X0 + 1, Y0 + 1, X1 - 1, Y1 - 1, AMBER[2])
            h.box((X0 + X1) // 2, Y0 + 1, (X0 + X1) // 2, Y1 - 1, AMBER[1])
        else:
            h.box(X0, Y0 + (Y1 - Y0) // 2, X1, Y1, AMBER[2])


def eye(h, cx, cy, rx, ry):
    """Ojo de reptil: ámbar con pupila vertical en ranura."""
    h.fill(ell(cx, cy, rx + 0.4, ry + 0.4), SLIT)
    h.fill(ell(cx, cy, rx, ry), lambda x, y: AMBER[1] if y < cy * h.k else AMBER[2])
    if fine(h):
        h.fill(ell(cx - rx * 0.35, cy - ry * 0.4, rx * 0.3, ry * 0.25), AMBER[0])
    h.fill(ell(cx, cy, max(0.35, rx * 0.22), ry * 0.9), SLIT)


# ---------------------------------------------------------------- Tribus: madriguera
def madriguera(k=1):
    h = H(30, 20, k)
    lumps = [(6, 12, 5.5, 4.5), (11, 8.5, 6, 5.5), (17.5, 7.5, 6, 5), (23, 10, 5.5, 4.8), (26, 13.5, 3.8, 3.5), (15, 14, 13.8, 4.6)]

    def inside(x, y):
        return any(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 for cx, cy, rx, ry in lumps) and y <= 17.5

    def col(x, y):
        xd, yd = x / k, y / k
        best = min(lumps[:-1], key=lambda l: ((xd - l[0]) / l[2]) ** 2 + ((yd - l[1]) / l[3]) ** 2)
        dx, dy = (xd - best[0]) / best[2], (yd - best[1]) / best[3]
        light = -(dx * 0.7 + dy * 0.9)
        top = yd < 11
        cols = SCALE if top else ADOBE
        c = cols[1] if light > 0.25 else cols[2] if light > -0.35 else cols[3]
        return c

    h.fill(inside, col)
    # rizos de musgo (como en el dibujo)
    if fine(h):
        for cx, cy, rx, ry in lumps[:-1]:
            for a in range(30, 150, 4):
                t = math.radians(a)
                x = (cx - rx * 0.45 + math.cos(t) * rx * 0.35) * k
                y = (cy - ry * 0.1 - math.sin(t) * ry * 0.35) * k
                if h.has(x, y):
                    h.set(x, y, SCALE[4] if cy < 11 else ADOBE[4])
    # entrada redonda
    h.fill(ell(13.5, 13.2, 3.6, 3.8), lambda x, y: BASALT[1] if x < 13.5 * k else BASALT[2])
    h.fill(ell(13.7, 13.6, 2.7, 3.0), BASALT[4])
    if fine(h):
        h.fill(ell(13.9, 14.4, 1.6, 1.8), "#140e10")
        for a in range(200, 340, 12):   # piedras del borde
            t = math.radians(a)
            x, y = (13.5 + math.cos(t) * 3.4) * k, (13.2 - math.sin(t) * 3.6) * k
            h.box(x - 1, y - 1, x + 1, y + 1, BASALT[0])
    # piedra plana para tomar el sol
    sx = oblique(h, 10.5, 17.5, 7, 1.5, 1.5, BASALT[1], BASALT[2], BASALT[0])
    if fine(h):
        X, Y, W, HH, D = sx
        for j in range(1, D + 1):
            for x in range(X + j, X + W + j):
                if hsh(x, j, 3) > 0.8:
                    h.set(x, Y - j, mix(BASALT[0], LAVA[2], 0.25))
    h.outline()
    return h


# ---------------------------------------------------------------- Metales: casa en escalones
def escalones(k=1):
    h = H(36, 24, k)
    tiers = [(1, 15, 28, 6, 5), (4, 11, 21, 4, 4), (7, 7.5, 14, 3.5, 3)]
    for i, (x, y, w, hh, d) in enumerate(tiers):
        X, Y, W, HH, D = oblique(h, x, y, w, hh, d, ADOBE[1], ADOBE[3], SCALE[1])
        h.box(X, Y, X + W - 1, Y + HH - 1, lambda xx, yy: adobe_tex(h, xx, yy, ADOBE[1] if xx < X + W * 0.8 else ADOBE[2]))
        for j in range(D):
            for yy in range(Y - j - 1, Y + HH - 1 - j):
                h.set(X + W + j, yy, adobe_tex(h, X + W + j, yy, ADOBE[3]))
        top = [(X + j + xx, Y - j) for j in range(1, D + 1) for xx in range(W)]
        if fine(h):
            scales(h, top, SCALE, seed=i)
        # cornisa clara
        h.box(X, Y, X + W - 1, Y + max(0, k // 2), ADOBE[0])
        # ranuras
        n = max(2, int(w // 4))
        for s in range(n):
            sx = x + 1.5 + s * (w - 3) / max(1, n - 1) - 0.5
            if i == 0 and abs(sx + 0.5 - (x + w / 2)) < 3:
                continue
            slit(h, sx, y + 1, 1, hh - 2.2, glow=(s % 2 == 0))
    # entrada que sobresale en el piso de abajo
    X, Y, W, HH, D = oblique(h, 12.5, 16, 6, 5, 1.5, ADOBE[0], ADOBE[2], SCALE[2])
    h.box(X + round(1.5 * k), Y + round(1.5 * k), X + W - 1 - round(1.5 * k), Y + HH - 1, SLIT)
    if fine(h):
        h.box(X + round(1.5 * k) + 2, Y + HH - 4, X + W - 3 - round(1.5 * k), Y + HH - 1, AMBER[3])
    # dos chimeneas redondas de basalto
    for cx in (10.5, 18.5):
        h.fill(lambda x, y, cx=cx: cx - 1.6 <= x <= cx + 1.6 and 1.8 <= y <= 5.2,
               lambda x, y, cx=cx: shade_x(BASALT, x / k, cx - 1.6, cx + 1.6))
        h.fill(ell(cx, 1.8, 1.7, 0.7), BASALT[0])
        h.fill(ell(cx, 1.9, 1.1, 0.4), LAVA[3] if fine(h) else BASALT[4])
        if fine(h):
            h.box(round((cx - 1.6) * k), round(3.6 * k), round((cx + 1.6) * k), round(3.6 * k), BASALT[3])
    h.outline()
    return h


# ---------------------------------------------------------------- Industrial: forja sobre la lava
def forja(k=1):
    h = H(40, 26, k)
    # losa de basalto en perspectiva
    def top_face(x, y):
        return 9 <= y <= 18 and (1 + (18 - y) * 1.2) <= x <= (27 + (18 - y) * 1.2)
    h.fill(top_face, lambda x, y: BASALT[1] if hsh(x // 3, y // 3, 5) > 0.3 or not fine(h) else BASALT[2])
    h.rect(1, 18.5, 27, 20.5, lambda x, y: adobe_tex(h, x, y, BASALT[2]))
    for i in range(round(10.8 * k)):
        x0 = round(28 * k) + i
        h.box(x0, round(18.5 * k) - i, x0, round(20.5 * k) - i, BASALT[3])
    # grieta de lava en zigzag
    path = [(3, 17.5), (8, 15.5), (11, 16.2), (15, 13.5), (19, 14), (23, 11.5), (28, 11.8), (33, 9.6)]
    for (ax, ay), (bx, by) in zip(path, path[1:]):
        n = int(max(abs(bx - ax), abs(by - ay)) * k * 2) + 1
        for s in range(n + 1):
            t = s / n
            x, y = (ax + (bx - ax) * t) * k, (ay + (by - ay) * t) * k
            wdt = (1.1 if fine(h) else 0.6) * k
            for dy in range(-int(wdt) - 1, int(wdt) + 2):
                yy = y + dy
                if not h.has(x, yy):
                    continue
                dist = abs(dy) / max(1, wdt)
                c = LAVA[0] if dist < 0.3 else LAVA[1] if dist < 0.7 else LAVA[2] if dist < 1.1 else LAVA[3]
                h.set(x, yy, c)
    # brillo de la lava sobre la losa
    if fine(h):
        for (x, y), c in list(h.p.items()):
            if c in [tuple(int(v[i:i + 2], 16) for i in (1, 3, 5)) for v in LAVA[:3]]:
                for dx, dy in ((0, -3), (0, 3), (2, -2), (-2, 2)):
                    q = (x + dx, y + dy)
                    if q in h.p and h.p[q] in [tuple(int(v[i:i + 2], 16) for i in (1, 3, 5)) for v in BASALT[1:3]]:
                        h.p[q] = mix(h.p[q], LAVA[3], 0.35)
    # dos escotillas hundidas con fuego dentro
    for hx, hy in ((7, 16.6), (27, 10.6)):
        X0, Y0 = round(hx * k), round(hy * k)
        W, HH = round(6 * k), round(2.4 * k)
        for j in range(HH):
            sx = X0 + round(j * 1.2)
            h.box(sx, Y0 - j, sx + W, Y0 - j, BASALT[4])
        if fine(h):
            for j in range(2, HH - 1):
                sx = X0 + round(j * 1.2)
                h.box(sx + 3, Y0 - j, sx + W - 3, Y0 - j, LAVA[2] if j > HH // 2 else LAVA[3])
            for j in range(HH):
                sx = X0 + round(j * 1.2)
                h.set(sx, Y0 - j, BASALT[0]); h.set(sx + W, Y0 - j, BASALT[0])
            h.box(X0, Y0, X0 + W, Y0, BASALT[0])
    # tubo en U invertida, con anillos
    tube = ["#e6c08a", "#c89a5a", "#a07438", "#6e4c22"]
    th = 2.2

    def tube_col(x, y, horizontal):
        u = ((y / k) if horizontal else (x / k))
        f = (u - math.floor(u / th) * th) / th
        c = ramp(tube, f)
        if fine(h) and (((x if horizontal else y) // 4) % 3 == 0):
            c = tube[3]
        return c
    h.fill(lambda x, y: 5.5 <= x <= 5.5 + th and 4 <= y <= 15.5, lambda x, y: ramp(tube, ((x / k) - 5.5) / th) if not (fine(h) and (y // 4) % 3 == 0) else tube[3])
    h.fill(lambda x, y: 20.5 <= x <= 20.5 + th and 4 <= y <= 14.2, lambda x, y: ramp(tube, ((x / k) - 20.5) / th) if not (fine(h) and (y // 4) % 3 == 0) else tube[3])
    h.fill(lambda x, y: 5.5 <= x <= 20.5 + th and 2.8 <= y <= 2.8 + th, lambda x, y: ramp(tube, ((y / k) - 2.8) / th) if not (fine(h) and (x // 4) % 3 == 0) else tube[3])
    for cx in (5.5 + th / 2, 20.5 + th / 2):    # codos
        h.fill(ell(cx, 3.9, th * 0.75, th * 0.7), tube[1])
    for fx, fy in ((5.5, 15), (20.5, 13.6)):    # bridas
        h.rect(fx - 0.4, fy, fx + th + 0.2, fy + 0.4, tube[3])
    h.outline()
    return h


# ---------------------------------------------------------------- Electrónica: búnker con paneles
def bunker(k=1):
    h = H(36, 20, k)
    cx, rx = 18, 16.5
    top_y, bot_y, ry = 8, 15, 3.6

    def wall(x, y):
        dx = (x - cx) / rx
        if abs(dx) > 1:
            return False
        yy = ry * math.sqrt(1 - dx * dx)
        return top_y <= y <= bot_y + yy

    h.fill(wall, lambda x, y: adobe_tex(h, x, y, shade_x(ADOBE, x / k, cx - rx, cx + rx * 1.1)))
    if fine(h):
        for x in range(h.w):
            for y in range(h.h):
                if h.has(x, y) and (y - round(top_y * k)) % 7 == 0 and y > top_y * k + 2:
                    h.set(x, y, mix(h.get(x, y), "#000000", 0.12))
    h.fill(ell(cx, top_y, rx, ry), lambda x, y: SCALE[1] if x < cx * k else SCALE[2])
    if fine(h):
        scales(h, h.region(ell(cx, top_y, rx - 0.5, ry - 0.4)), SCALE, seed=4)
    h.fill(lambda x, y: ell(cx, top_y, rx, ry)(x, y) and not ell(cx, top_y, rx - 0.7, ry - 0.5)(x, y) and y > top_y, ADOBE[0])
    # ranuras largas en el frente
    for sx, sw in ((4.5, 8), (14.5, 7), (24, 7)):
        slit(h, sx, 11.3, sw, 1.4)
    # dos paneles solares inclinados (su cresta)
    panel = ["#7a9cd0", "#3a5482", "#22304e", "#c8d6ee"]
    for px, flip in ((6.5, 1), (22, -1)):
        def inside(x, y, px=px, flip=flip):
            u = (x - px)
            v = (y - 2)
            sk = 0.55 * flip
            return 0 <= v <= 5.2 and 0 <= u - (5.2 - v) * sk * (1 if flip > 0 else -1) * 0 - (v * -sk) <= 8
        def pc(x, y, px=px):
            xd, yd = x / k, y / k
            c = panel[1]
            if fine(h):
                if (x % 4 == 0) or (y % 4 == 0):
                    c = panel[2]
                elif (x + y) % 13 in (0, 1):
                    c = panel[0]
            return c
        h.fill(inside, pc)
        # patas
        lx = px + (3 if flip > 0 else 5)
        h.rect(lx, 7, lx + 0.4, top_y - 0.2, BASALT[2])
        h.rect(lx + 2.5, 7, lx + 2.9, top_y - 0.2, BASALT[2])
    h.outline()
    return h


# ---------------------------------------------------------------- Átomo: reactor en pirámide
def reactor(k=1):
    h = H(36, 32, k)
    tiers = [(1, 22, 28, 8, 5), (5, 17, 20, 5, 4), (8.5, 13, 14, 4, 3)]
    for i, (x, y, w, hh, d) in enumerate(tiers):
        X, Y, W, HH, D = oblique(h, x, y, w, hh, d, BASALT[1], BASALT[3], ADOBE[2])
        h.box(X, Y, X + W - 1, Y + HH - 1, lambda xx, yy: BASALT[1] if xx < X + W * 0.8 else BASALT[2])
        if fine(h):
            for yy in range(Y, Y + HH, 6):
                h.box(X, yy, X + W - 1, yy, BASALT[3])
            top = [(X + j + xx, Y - j) for j in range(1, D + 1) for xx in range(W)]
            for (xx, yy) in top:
                h.set(xx, yy, adobe_tex(h, xx, yy, ADOBE[2] if (xx // 6 + yy // 3) % 2 else ADOBE[1]))
        h.box(X, Y, X + W - 1, Y + max(0, k // 2), ADOBE[0])
    # ventanas en ranura del piso de abajo, y laterales
    for s in range(5):
        slit(h, 3.5 + s * 5.2, 23.8, 1.6, 4.2, glow=s in (0, 2, 3))
    for s in range(2):
        X0 = round((30 + s * 2) * h.k)
        Y0 = round((22.5 - s * 2) * h.k)
        h.box(X0, Y0, X0 + max(0, h.k - 1), Y0 + round(3 * h.k), SLIT)
        if fine(h):
            h.box(X0 + 1, Y0 + 2, X0 + 1, Y0 + round(3 * h.k) - 2, AMBER[2])
    # remate triangular con dos ojos
    h.fill(tri(15.5, 2, 9.5, 13.2, 21.5, 13.2), lambda x, y: BASALT[0] if x < 14.5 * k else BASALT[1] if x < 17 * k else BASALT[2])
    if fine(h):
        for y in range(round(5 * k), round(13 * k), 5):
            for x in range(h.w):
                if h.has(x, y) and tri(15.5, 2, 9.5, 13.2, 21.5, 13.2)(x / k, y / k):
                    h.set(x, y, mix(h.get(x, y), "#000000", 0.18))
    eye(h, 13.6, 9.3, 1.4, 1.7)
    eye(h, 17.4, 9.3, 1.4, 1.7)
    h.rect(10, 12.6, 21, 13.2, LAVA[2] if fine(h) else LAVA[3])
    h.outline()
    return h


# ---------------------------------------------------------------- Interestelar: torre vértebra
def vertebras(k=1):
    h = H(28, 50, k)
    cx = 13.5
    segs = [(2, 6.5, 8.2), (9.5, 6, 6.8), (16.5, 6, 6.6), (23.5, 6, 6.4), (30.5, 6, 6.6), (37.5, 6, 7.4), (44, 5.5, 8.6)]
    for i, (y0, hh, hw) in enumerate(segs):
        # apófisis laterales (púas en diagonal), alternadas
        if 0 < i < len(segs) - 1:
            for s in (-1, 1):
                if (i + (s > 0)) % 2 == 0:
                    continue
                ax = cx + s * (hw - 0.5)
                h.fill(tri(ax, y0 + hh * 0.35, ax + s * 4.2, y0 + hh * 0.05 + (1.5 if i % 2 else -0.5), ax, y0 + hh * 0.75),
                       BONE[2] if s < 0 else BONE[3])

        def body(x, y, y0=y0, hh=hh, hw=hw):
            if not (y0 <= y <= y0 + hh):
                return False
            t = (y - y0) / hh
            waist = hw - 1.4 * math.sin(math.pi * t)
            return abs(x - cx) <= waist
        h.fill(body, lambda x, y, hw=hw: ramp(BONE, 0.05 + ((x / k) - (cx - hw)) / (2 * hw) * 0.9))
        # disco oscuro entre vértebras
        if i < len(segs) - 1:
            h.fill(ell(cx, y0 + hh + 0.4, hw - 1.6, 0.9), SCALE[3] if fine(h) else SCALE[4])
            if fine(h):
                h.fill(ell(cx - 1, y0 + hh + 0.2, hw - 3.5, 0.35), SCALE[2])
        # ventanas
        if i == 0:
            slit(h, cx - 3, y0 + 2, 1.6, 2.5)
            slit(h, cx + 1.4, y0 + 2, 1.6, 2.5)
        elif i == len(segs) - 1:
            slit(h, cx - 3, y0 + 1.6, 6, 1.8)
        else:
            for wx in ((cx - 1,) if i % 2 else (cx - 3, cx + 1.4)):
                slit(h, wx, y0 + 1.8, 1.6, 2.6, glow=(i + int(wx)) % 3 != 0)
    # orejas de la vértebra de arriba
    for s in (-1, 1):
        h.fill(ell(cx + s * 7.2, 2.2, 2, 1.6), BONE[1] if s < 0 else BONE[3])
    h.outline()
    return h


# ---------------------------------------------------------------- Galáctica: cráter bajo cúpula
def crater(k=1):
    """Un cráter con terrazas: en sus paredes, ventanales enormes; el fondo en sombra con un brillo
    de lava; una cúpula de cristal lo tapa entero, apoyada en el borde de roca."""
    from PIL import Image
    W, Hd = 72, 34
    h = H(W, Hd, k)
    cx = 36
    rim_cy, rim_rx, rim_ry = 20.5, 34.5, 10.5
    levels = [(30, 8.5, 20), (24, 6.9, 22.2), (18, 5.3, 24.4), (12, 3.7, 26.6)]  # rx, ry, cy

    def inside_e(x, y, rx, ry, cy):
        return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1

    def top_arc(x, rx, ry, cy):
        d = (x - cx) / rx
        return cy - ry * math.sqrt(max(0.0, 1 - d * d)) if abs(d) <= 1 else None

    # cara frontal del borde (roca) y borde de arriba
    h.fill(lambda x, y: inside_e(x, y - 2.2, rim_rx, rim_ry, rim_cy) and y > rim_cy,
           lambda x, y: BASALT[3] if (y / k) > rim_cy + rim_ry * 0.6 else BASALT[2])
    h.fill(lambda x, y: inside_e(x, y, rim_rx, rim_ry, rim_cy),
           lambda x, y: BASALT[0] if (y / k) < rim_cy - 3 and (x / k) < cx else BASALT[1] if (y / k) < rim_cy + 4 else BASALT[2])
    if fine(h):
        for (x, y) in h.region(lambda x, y: inside_e(x, y, rim_rx, rim_ry, rim_cy)):
            pass

    # terrazas: pared lejana con ventanales, cornisa verde
    def terrace(x, y):
        xd, yd = x / k, y / k
        for i in range(len(levels) - 1):
            rx, ry, cy = levels[i]
            rx2, ry2, cy2 = levels[i + 1]
            if inside_e(xd, yd, rx, ry, cy) and not inside_e(xd, yd, rx2, ry2, cy2):
                t0 = top_arc(xd, rx, ry, cy)
                t1 = top_arc(xd, rx2, ry2, cy2)
                if t1 is not None and t0 is not None and yd < cy2:
                    # pared que mira al jugador
                    v = (yd - t0) / max(0.01, (t1 - t0))
                    side = abs(xd - cx) / rx
                    base = ADOBE[1] if side < 0.55 else ADOBE[2] if side < 0.8 else ADOBE[3]
                    if xd > cx + rx * 0.45:
                        base = ADOBE[3]
                    if v < 0.12:
                        return ADOBE[0]                     # cornisa
                    u = (xd - cx + 40) % 4.6
                    if 0.22 < v < 0.9 and 0.8 < u < 3.8 and side < 0.9:
                        # ventanal: marco oscuro, cristal ámbar con reja
                        if u < 1.15 or u > 3.45 or (fine(h) and (v < 0.3 or v > 0.84)):
                            return SLIT
                        if fine(h) and ((x % 4 == 0) or (y % 5 == 0)):
                            return AMBER[3]
                        return AMBER[1] if v < 0.55 else AMBER[2]
                    return adobe_tex(h, x, y, base)
                # flancos: la pared sigue curvándose, más en sombra, con la cornisa de la terraza
                d_out = 1 - math.sqrt(((xd - cx) / rx) ** 2 + ((yd - cy) / ry) ** 2)
                if d_out < 0.035:
                    return ADOBE[0]
                return adobe_tex(h, x, y, ADOBE[3] if xd > cx else ADOBE[2])
        return None

    for (x, y) in h.region(lambda x, y: inside_e(x, y, *levels[0])):
        c = terrace(x, y)
        if c is not None:
            h.set(x, y, c)
    # fondo: sombra con brillo de lava
    def pit(x, y):
        xd, yd = x / k, y / k
        rx, ry, cy = levels[-1]
        d = ((xd - cx) / rx) ** 2 + ((yd - cy - 0.8) / ry) ** 2
        if d < 0.12:
            return LAVA[1] if fine(h) else LAVA[2]
        if d < 0.3:
            return LAVA[3]
        if d < 0.55:
            return mix(BASALT[4], LAVA[4], 0.5)
        return BASALT[4]
    h.fill(lambda x, y: inside_e(x, y, *levels[-1]), pit)
    # grietas del borde con brillo
    if fine(h):
        cracks = [[(6, 18), (9, 20), (8, 23)], [(64, 17), (62, 21), (65, 24)], [(24, 28.5), (28, 27.6), (31, 29.5)], [(44, 29), (48, 28), (50, 29.6)]]
        for cr in cracks:
            for (ax, ay), (bx, by) in zip(cr, cr[1:]):
                n = int(max(abs(bx - ax), abs(by - ay)) * k) + 1
                for s in range(n + 1):
                    t = s / n
                    x, y = (ax + (bx - ax) * t) * k, (ay + (by - ay) * t) * k
                    if h.has(x, y):
                        h.set(x, y, BASALT[4])
                        if h.has(x, y + 1):
                            h.set(x, y + 1, mix(BASALT[2], LAVA[3], 0.45))
    h.outline()
    im = h.image()

    # cúpula de cristal apoyada en el borde
    dome = Image.new("RGBA", im.size, (0, 0, 0, 0))
    drx, dry, dh = 33.5 * k, 9.8 * k, 18 * k
    dcx, dcy = cx * k + h.pad, rim_cy * k + h.pad
    for y in range(im.height):
        for x in range(im.width):
            dx = (x + 0.5 - dcx) / drx
            if abs(dx) > 1:
                continue
            s = math.sqrt(1 - dx * dx)
            top = dcy - dh * s
            base_low = dcy + dry * s
            if top <= y + 0.5 <= base_low:
                edge = (y + 0.5 - top) < max(1, k * 0.6) or abs(dx) > 0.985
                a, col = (215, (232, 248, 255)) if edge else (44, (159, 224, 255))
                if not edge and y + 0.5 < dcy:
                    # nervios (meridianos) y brillo arriba a la izquierda
                    if any(abs(dx - m) < 0.012 * (3 / max(1, k)) for m in (-0.6, -0.3, 0.0, 0.3, 0.6)):
                        a, col = 100, (220, 244, 255)
                    hv = ((x + 0.5 - dcx + 10 * k) / (drx * 0.7)) ** 2 + ((y + 0.5 - (dcy - dh) - 4 * k) / (dh * 0.7)) ** 2
                    if 0.86 <= hv <= 1.0 and x + 0.5 < dcx - 4 * k and y + 0.5 < dcy - 7 * k:
                        a, col = 170, (255, 255, 255)
                dome.putpixel((x, y), col + (a,))
            elif top - max(1, k * 0.5) <= y + 0.5 < top:
                dome.putpixel((x, y), (42, 28, 30, 210))
    im.alpha_composite(dome)
    return im


# nombre de archivo, función; en orden de etapa. Espacial: falta el dibujo.
EDIFICIOS = [
    ("madriguera", madriguera),   # Tribus
    ("escalones", escalones),     # Metales
    ("forja", forja),             # Industrial
    ("bunker", bunker),           # Electrónica
    ("reactor", reactor),         # Átomo
    ("vertebras", vertebras),     # Interestelar
    ("crater", crater),           # Galáctica
]
