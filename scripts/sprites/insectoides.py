"""Edificios insectoides (art/manuales/insectoides/, una hoja numerada). Cada uno se dibuja una vez
en coordenadas de diseño y se pinta a dos escalas: k=1 (pequeño) y k=3 (detalle, con texturas).
Regla de la especie: colmena, hexágonos y curvas; resina y quitina; nada de ángulos rectos.
Industrial no tiene dibujo: colmena fábrica (montículo de celdas, chimeneas en aguja y capullos
colgados), sacada de la propuesta y del estilo de la hoja."""
import math
from PIL import Image
from hd_lib import H, hsh, mix, tri, ell, ramp

CHITIN = ["#eef6c4", "#d0e294", "#acc872", "#88a656", "#607a3a"]
RESIN = ["#ffeaa8", "#f6cc66", "#dca444", "#b47e2c", "#7c561c"]
MUD = ["#e6c294", "#cca274", "#ac8256", "#88643e", "#5e4428"]
GLASS = ["#e0ffd4", "#9ce686", "#56aa58", "#2e6e3c"]
LIME = "#d0ff70"
CYAN = ["#d8ffff", "#60f4ff", "#20b8d8"]
WORM = ["#f2c0c8", "#d898a8", "#b07284", "#7e4e60"]
DARK = "#1e2a1a"
SQ3 = math.sqrt(3)


def fine(h):
    return h.k >= 3


def hex_in(cx, cy, r, sy=1.0):
    """Hexágono con puntas a izquierda y derecha (lados planos arriba y abajo)."""
    s = r * SQ3 / 2 * sy

    def f(x, y):
        dy = abs(y - cy)
        return dy <= s and abs(x - cx) <= r - dy / (SQ3 * sy)
    return f


def lit(h, x, y, base, seed=1):
    return base


def stroke(h, pts, c, w=1):
    """Polilínea en diseño, de w píxeles finos de grosor."""
    k = h.k
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        n = int(max(abs(bx - ax), abs(by - ay)) * k * 2) + 1
        for s in range(n + 1):
            t = s / n
            x, y = (ax + (bx - ax) * t) * k, (ay + (by - ay) * t) * k
            h.box(x - w // 2, y - w // 2, x + (w - 1) // 2, y + (w - 1) // 2, c)


# ---------------------------------------------------------------- 1 · Tribus: termitero
def termitero(k=1):
    h = H(24, 32, k)
    cx, top, bot = 11.5, 1.5, 30

    def hw(y):
        t = min(1.0, max(0.0, (y - top) / (bot - top)))
        return 1.2 + 9.8 * t ** 0.9 + (hsh(int(y * 2), 0, 3) - 0.5) * 1.1

    def inside(x, y):
        return top <= y <= bot and abs(x - cx) <= hw(y)

    def col(x, y):
        xd, yd = x / k, y / k
        t = (xd - (cx - hw(yd))) / max(0.1, 2 * hw(yd))
        c = ramp(MUD, 0.05 + t * 0.9)
        return lit(h, x, y, c, 11)
    h.fill(inside, col)
    # agujeros con borde claro
    holes = [(9, 9), (13, 12), (8, 16), (14.5, 18), (10.5, 22), (6, 24.5), (16.5, 25), (12, 27.5), (11.5, 5.5)]
    for hx, hy in holes:
        h.fill(ell(hx, hy - 0.2, 0.95, 0.75), MUD[0])
        h.fill(ell(hx, hy, 0.75, 0.6), DARK)
    # punta con su boca de ventilación
    h.fill(ell(cx, top + 0.6, 1.4, 0.8), MUD[3])
    h.fill(ell(cx, top + 0.5, 0.7, 0.35), DARK)
    h.outline()
    return h


# ---------------------------------------------------------------- 2 · Metales: panal
def panal(k=1):
    h = H(32, 26, k)
    r = 3.3
    dx, dy = 1.5 * r, SQ3 * r
    # (columna, fila) del panal: columnas impares bajan media celda
    cells = [(1, 0), (0, 1), (1, 1), (2, 1), (3, 0.5), (0, 2), (1, 2), (2, 2), (1, 3), (2, 3)]
    cells = [(0.5, 0.0), (0, 1), (1, 0.5), (2, 1), (3, 0.5), (0, 2), (1, 1.5), (2, 2), (1, 2.5), (2, 3)]
    centers = [(5 + c * dx, 5 + rr * dy * 0.98) for c, rr in cells]
    depth = 0.9
    # cuerpos (lado en sombra abajo a la derecha)
    for i, (cx, cy) in enumerate(centers):
        h.fill(hex_in(cx + depth, cy + depth, r), RESIN[3])
    for i, (cx, cy) in enumerate(sorted(centers, key=lambda c: c[1])):
        h.fill(hex_in(cx, cy, r), lambda x, y, cx=cx: lit(h, x, y, RESIN[1] if x / k < cx else RESIN[2], 21))
        h.fill(lambda x, y, cx=cx, cy=cy: hex_in(cx, cy, r)(x, y) and not hex_in(cx, cy, r - 0.55)(x, y),
               lambda x, y, cx=cx, cy=cy: RESIN[0] if y / k < cy - 0.4 or x / k < cx - 1.2 else RESIN[3])
        # entrada: ranura «≈»
        glow = (i % 3 != 1)
        h.fill(ell(cx, cy + 0.3, 1.3, 0.55), DARK)
        if glow:
            h.fill(ell(cx, cy + 0.35, 0.9, 0.3), LIME if fine(h) else GLASS[1])
        if fine(h):
            h.fill(ell(cx, cy - 1.0, 1.0, 0.22), RESIN[3])
    h.outline()
    return h


# ---------------------------------------------------------------- Industrial: colmena fábrica
def colmena(k=1):
    h = H(40, 32, k)
    # montículo ancho de celdas
    def mound(x, y):
        return ((x - 17) / 14) ** 2 + ((y - 30) / 16) ** 2 <= 1 and y <= 30.5

    def mound_c(x, y):
        xd, yd = x / k, y / k
        c = ramp(MUD, 0.08 + (xd - 3) / 28 * 0.85)
        if fine(h):
            # textura de celdas hexagonales
            r = 1.4
            col = round(xd / (1.5 * r))
            cyo = (r * SQ3 / 2) if col % 2 else 0
            row = round((yd - cyo) / (SQ3 * r))
            cx, cy = col * 1.5 * r, row * SQ3 * r + cyo
            if not hex_in(cx, cy, r - 0.22)(xd, yd):
                c = mix(c, "#000000", 0.22)
        return c
    h.fill(mound, mound_c)
    # dos chimeneas en aguja
    for cx, top, base in ((11, 5, 17), (20, 2, 15)):
        h.fill(tri(cx, top, cx - 2.6, base, cx + 2.6, base), lambda x, y, cx=cx: lit(h, x, y, MUD[1] if x / k < cx else MUD[3], 7))
        h.fill(ell(cx, top + 0.4, 0.9, 0.45), DARK)
        if fine(h):
            for yy in (top + 3, top + 6, top + 9):
                h.fill(lambda x, y, yy=yy, cx=cx, top=top, base=base: abs(y - yy) < 0.18 and tri(cx, top, cx - 2.6, base, cx + 2.6, base)(x, y), MUD[4])
    # puertas en arco con luz
    for dxx in (9, 22):
        h.fill(lambda x, y, d=dxx: ((x - d) / 1.8) ** 2 + ((y - 28) / 3.2) ** 2 <= 1 and y <= 30.5, DARK)
        h.fill(lambda x, y, d=dxx: ((x - d) / 1.1) ** 2 + ((y - 28.6) / 2.2) ** 2 <= 1 and y <= 30.5, RESIN[2] if fine(h) else RESIN[3])
    # brazo como una rama, con dos capullos colgados
    stroke(h, [(27, 22), (29, 14), (33, 9), (38, 8)], RESIN[4], w=max(1, 2 * k // 1 if k > 1 else 1))
    stroke(h, [(27.3, 22), (29.3, 14), (33.3, 9.3), (38, 8.6)], RESIN[3], w=max(1, k))
    for cx, cy, top in ((31, 16.5, 11.6), (36.5, 14, 8.6)):
        stroke(h, [(cx, top), (cx, cy - 3.6)], "#d8d0b8", w=1)
        def cocoon(x, y, cx=cx, cy=cy):
            return ((x - cx) / 2.1) ** 2 + ((y - cy) / 3.8) ** 2 <= 1
        def cocoon_c(x, y, cx=cx, cy=cy):
            c = "#f4eedc" if x / k < cx - 0.5 else "#ddd4bc" if x / k < cx + 0.8 else "#b8ae94"
            if fine(h) and (y + x // 2) % 4 == 0:
                c = mix(c, "#8a8068", 0.4)   # hilo de seda enrollado
            return c
        h.fill(cocoon, cocoon_c)
        h.fill(ell(cx + 0.5, cy + 1.2, 0.6, 0.9), GLASS[1] if fine(h) else GLASS[2])
    # tubos de resina del capullo al montículo
    stroke(h, [(31, 20.3), (30, 24), (28, 25.5)], RESIN[2], w=max(1, k))
    stroke(h, [(36.5, 18), (36.5, 27), (30, 28.5)], RESIN[2], w=max(1, k))
    h.outline()
    return h


# ---------------------------------------------------------------- 3 · Electrónica: prismas hexagonales
def prisma(h, cx, r, top, bot, ry, seed, bands=False):
    k = h.k

    def f(x):
        d = abs(x - cx)
        return 1.0 if d <= r / 2 else max(0.0, (r - d) / (r / 2))

    def body(x, y):
        return abs(x - cx) <= r and top + ry * f(x) <= y <= bot + ry * f(x)

    def face_c(x, y):
        xd, yd = x / k, y / k
        face = 0 if xd < cx - r / 2 else 1 if xd <= cx + r / 2 else 2
        base = [CHITIN[1], CHITIN[2], CHITIN[3]][face]
        rel = yd - top - ry * f(xd)
        # ventanas en cuadrícula, una columna por cara lateral y dos en la del frente
        if rel > 1.2 and yd < bot + ry * f(xd) - 1.6:
            row = int((rel - 1.2) / 2.6)
            fy = (rel - 1.2) - row * 2.6
            if face == 1:
                fx = (xd - (cx - r / 2)) / (r / 2)
                cell = fx % 1.0
                colid = int(fx)
            else:
                fx = (xd - (cx - r if face == 0 else cx + r / 2)) / (r / 2)
                cell, colid = fx, 0
            if 0.5 < fy < 2.1 and 0.2 < cell < 0.8:
                on = hsh(row, colid + face * 3, seed) < 0.28
                g = LIME if on else (GLASS[1] if face == 0 else GLASS[2] if face == 1 else GLASS[3])
                if bands and face == 1 and row % 2:
                    g = GLASS[3]
                return g
        return lit(h, x, y, base, 31)
    h.fill(body, face_c)
    # aristas verticales
    for ex in (cx - r / 2, cx + r / 2):
        h.fill(lambda x, y, ex=ex: abs(x - ex) < 0.5 / k + 0.01 and body(x, y), CHITIN[4])
    # tapa hexagonal
    h.fill(hex_in(cx, top, r, sy=ry / (r * SQ3 / 2)), lambda x, y: CHITIN[0] if x / k < cx else CHITIN[1])
    h.fill(hex_in(cx, top, r * 0.6, sy=ry / (r * SQ3 / 2)), RESIN[1] if fine(h) else CHITIN[1])


def prismas(k=1):
    h = H(32, 42, k)
    prisma(h, 9, 6, 4, 38, 1.6, 1)
    prisma(h, 23, 6.5, 22, 38, 1.7, 2, bands=True)
    h.outline()
    return h


# ---------------------------------------------------------------- 4 · Átomo: huevo sobre patas
def huevo(k=1):
    h = H(34, 34, k)
    cx = 17
    # patas articuladas (detrás), cuatro: dos a cada lado
    for s in (-1, 1):
        for off, sh in ((0, CHITIN[4]), (1.6, CHITIN[3])):
            hip = (cx + s * (5.5 - off * 0.5), 22.5 - off)
            knee = (cx + s * (12.5 - off * 1.5), 13 + off)
            foot = (cx + s * (13.5 - off * 2.5), 31.5)
            stroke(h, [hip, knee, foot], sh, w=max(1, k + 1))
            stroke(h, [(foot[0], foot[1]), (foot[0] + s * 1.2, foot[1] + 0.4)], sh, w=max(1, k))
            h.fill(ell(knee[0], knee[1], 0.7, 0.7), RESIN[3])
    # huevo
    def egg(x, y):
        yy = (y - 14.5) / 11.5
        rx = 6.8 * (1 - 0.18 * yy) if yy < 0 else 6.8
        return abs(yy) <= 1 and abs(x - cx) <= rx * math.sqrt(max(0, 1 - yy * yy)) * (1 if yy < 0 else 1)

    def egg_c(x, y):
        xd, yd = x / k, y / k
        d = ((xd - cx + 2.4) ** 2 + (yd - 9.5) ** 2) ** 0.5
        c = CHITIN[0] if d < 2.2 else CHITIN[1] if d < 5.5 else CHITIN[2] if d < 8.5 else CHITIN[3]
        return lit(h, x, y, c, 41)
    h.fill(egg, egg_c)
    # motas
    for mx, my in ((19.5, 14), (21, 16.5), (18.5, 17.5), (14, 19)):
        h.fill(ell(mx, my, 0.45, 0.4), CHITIN[3])
    # juntura en zigzag
    zz = [(10.6, 11.5), (12, 10), (13.5, 12), (15, 10), (16.5, 12), (18, 10), (19.5, 12), (21, 10), (22.5, 12), (23.4, 11)]
    stroke(h, zz, CHITIN[4], w=max(1, k // 2 + 1))
    # dos ranuras que brillan arriba
    for sx in (14.8, 18.6):
        h.fill(lambda x, y, sx=sx: abs(x - sx) <= 0.55 and 4.5 <= y <= 8, DARK)
        h.fill(lambda x, y, sx=sx: abs(x - sx) <= 0.25 and 5 <= y <= 7.6, LIME)
    # aro y copa de la base
    h.fill(lambda x, y: abs(x - cx) <= 7.4 and 21.6 <= y <= 23.4, lambda x, y: RESIN[1] if x / k < cx else RESIN[3])
    h.fill(lambda x, y: 23.4 < y <= 26.8 and abs(x - cx) <= 6 - (y - 23.4) * 0.7, lambda x, y: CHITIN[3] if x / k < cx else CHITIN[4])
    h.outline()
    return h


# ---------------------------------------------------------------- 5 · Espacial: nave huevo sobre gusanos
def nave(k=1):
    h = H(44, 26, k)
    cy = 13.2

    def hull(x, y):
        # huevo tumbado: punta a la izquierda, redondo a la derecha
        u = (x - 4) / 34
        if not 0 <= u <= 1:
            return False
        # elipse que se afina hacia la punta: el lado gordo, a la derecha
        half = 8.5 * math.sqrt(max(0.0, 1 - (2 * u - 1) ** 2)) * (0.62 + 0.38 * u)
        return abs(y - cy) <= half

    def hull_c(x, y):
        xd, yd = x / k, y / k
        d = yd - cy
        c = CHITIN[0] if d < -4.5 and xd < 30 else CHITIN[1] if d < 0 else CHITIN[2] if d < 4.5 else CHITIN[3]
        return lit(h, x, y, c, 51)
    # gusanos de abajo (detrás de la nave)
    def worm(pts, thick):
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            n = int(max(abs(bx - ax), abs(by - ay)) * k * 3) + 1
            for s in range(n + 1):
                t = s / n
                px, py = ax + (bx - ax) * t, ay + (by - ay) * t
                ring = int((px + py) * 1.4) % 2 == 0
                h.fill(ell(px, py, thick, thick), WORM[1] if ring else WORM[2])
    worm([(3, 22), (8, 21.5), (14, 22.5), (19, 21.3)], 1.3)
    worm([(26, 22.5), (31, 21), (36, 22.3), (40, 20.5), (41.5, 17.5)], 1.3)
    h.fill(hull, hull_c)
    # dos franjas verticales cian brillante
    for sx in (16, 29):
        h.fill(lambda x, y, sx=sx: hull(x, y) and abs(x - sx - (y - cy) * 0.08) <= 1.3,
               lambda x, y, sx=sx: CYAN[0] if abs(x / k - sx) < 0.4 else CYAN[1] if y / k < cy + 3 else CYAN[2])
    # escotilla con un gusano que sale y baja al suelo
    h.fill(ell(23, cy + 1.5, 1.6, 2.4), CHITIN[4])
    h.fill(ell(23, cy + 1.6, 1.1, 1.9), DARK)
    worm([(23, cy + 2.4), (23.4, 18), (22.5, 21), (24, 22.5)], 1.0)
    h.fill(ell(23, cy + 1.2, 0.8, 0.8), WORM[0])
    # punta con una luz
    h.fill(ell(5.2, cy, 0.7, 0.7), CYAN[1])
    h.outline()
    return h


# ---------------------------------------------------------------- 6 · Interestelar: tallo con esfera
def tallo(k=1):
    h = H(34, 50, k)
    trunk = ["#8a7a48", "#6a5c34", "#4e4224", "#36301a"]

    def strand(pts, w, cols):
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            n = int(max(abs(bx - ax), abs(by - ay)) * k * 3) + 1
            for s in range(n + 1):
                t = s / n
                px, py = ax + (bx - ax) * t, ay + (by - ay) * t
                h.fill(ell(px, py, w, w * 0.8), lambda x, y, px=px: cols[0] if x / k < px - w * 0.3 else cols[1] if x / k < px + w * 0.3 else cols[2])
    # raíces
    for pts in ([(16, 46), (11, 47.5), (5, 48)], [(17, 46), (22, 47.6), (29, 48)], [(16.5, 46.5), (14, 48.5)], [(17.5, 46.5), (19.5, 48.6)]):
        strand(pts, 0.6, trunk)
    # dos hebras retorcidas
    a = [(16 + 1.6 * math.sin(i * 0.55), 46 - i * 2.2) for i in range(17)]
    b = [(17 - 1.6 * math.sin(i * 0.55 + 0.4), 46 - i * 2.2) for i in range(17)]
    a += [(19, 9.5), (21.5, 7.5)]
    b += [(20, 9.8), (22, 8.2)]
    strand(a, 1.1, trunk)
    strand(b, 1.0, [trunk[1], trunk[2], trunk[3]])
    # ramas laterales finas
    strand([(15.5, 22), (11, 20.5), (7, 21), (4, 19.5)], 0.45, trunk)
    strand([(17.5, 19), (22, 17.5), (26, 18.5), (29, 17)], 0.45, trunk)
    # esfera de facetas (ojo compuesto)
    scx, scy, sr = 22.5, 5.5, 5
    def sphere_c(x, y):
        xd, yd = x / k, y / k
        d = ((xd - scx + 1.6) ** 2 + (yd - scy + 1.6) ** 2) ** 0.5
        c = GLASS[0] if d < 1.5 else GLASS[1] if d < 3.5 else GLASS[2] if d < 5.6 else GLASS[3]
        # rejilla curvada
        u = (xd - scx) / sr
        v = (yd - scy) / sr
        lat = math.asin(max(-1, min(1, v)))
        lon = math.asin(max(-1, min(1, u / max(0.2, math.cos(lat)))))
        if fine(h):
            if abs((lat * 6 / math.pi) % 1 - 0.5) > 0.42 or abs((lon * 6 / math.pi) % 1 - 0.5) > 0.42:
                c = RESIN[3]
        return c
    h.fill(ell(scx, scy, sr, sr), sphere_c)
    if fine(h):
        h.fill(ell(scx - 1.5, scy - 1.2, 0.7, 0.6), LIME)
    h.outline()
    return h


# ---------------------------------------------------------------- 7 · Galáctica: cúpula geodésica
def geodesica(k=1):
    h = H(64, 36, k)
    cx, base, rx, ry = 32, 32, 30, 28
    seeds = []
    for ring, (n, lat) in enumerate(((1, 0.95), (5, 0.74), (8, 0.5), (11, 0.27), (14, 0.06))):
        for i in range(n):
            ang = (i + 0.5 * (ring % 2)) / n * math.pi
            r = math.cos(math.asin(lat))
            seeds.append((cx - math.cos(ang) * rx * r, base - ry * lat))

    def dome(x, y):
        return y <= base and ((x - cx) / rx) ** 2 + ((y - base) / ry) ** 2 <= 1

    def nearest(xd, yd):
        best, second = 1e9, 1e9
        bi = 0
        for i, (sx, sy) in enumerate(seeds):
            d = (xd - sx) ** 2 + ((yd - sy) * 1.3) ** 2
            if d < best:
                second, best, bi = best, d, i
            elif d < second:
                second = d
        return bi, math.sqrt(second) - math.sqrt(best)

    def facet_c(x, y):
        xd, yd = x / k, y / k
        i, gap = nearest(xd, yd)
        if gap < (0.55 if fine(h) else 0.9):
            return RESIN[2] if xd < cx + 6 else RESIN[3]
        sx, sy = seeds[i]
        light = -((sx - cx) / rx * 0.7 + (sy - base + ry * 0.6) / ry * 0.6)
        g = GLASS[0] if light > 0.55 else GLASS[1] if light > 0.1 else GLASS[2] if light > -0.35 else GLASS[3]
        if hsh(i, 0, 61) < 0.18:
            g = LIME if fine(h) else GLASS[1]
        return g
    h.fill(dome, facet_c)
    # zócalo de resina
    h.fill(lambda x, y: abs(x - cx) <= rx + 1.5 and base - 0.5 <= y <= base + 2.5, lambda x, y: RESIN[1] if y / k < base + 1 else RESIN[3])
    for dxx in (-14, 0, 14):
        h.fill(lambda x, y, d=dxx: ((x - cx - d) / 1.6) ** 2 + ((y - base) / 2.4) ** 2 <= 1 and y <= base + 2.5, DARK)
        h.fill(lambda x, y, d=dxx: ((x - cx - d) / 1.0) ** 2 + ((y - base - 0.4) / 1.6) ** 2 <= 1 and y <= base + 2.5, LIME if fine(h) else GLASS[1])
    h.outline()
    return h


# nombre de archivo, función; en orden de etapa.
EDIFICIOS = [
    ("termitero", termitero),   # Tribus (1)
    ("panal", panal),           # Metales (2)
    ("colmena", colmena),       # Industrial (sin dibujo: propuesta)
    ("prismas", prismas),       # Electrónica (3)
    ("huevo", huevo),           # Átomo (4)
    ("nave", nave),             # Espacial (5)
    ("tallo", tallo),           # Interestelar (6)
    ("geodesica", geodesica),   # Galáctica (7)
]
