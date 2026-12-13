"""Edificios en detalle: Industrial, Electrónica y Átomo."""
from hd_lib import H, K, hsh, mix, tri, ell, ramp, bricks, planks, window, glass_wall, rivets

BRICK = ["#d87a52", "#b85a3e", "#923f2e"]
MORTAR = "#5a3a30"
COPPER = ["#f6c088", "#e09a5a", "#c07840", "#9a5a2c", "#6e3c1c"]
BRASS = ["#fae29a", "#e6bc5a", "#c0923a", "#8a6626"]
IRON = ["#a2a6b0", "#80848e", "#62666f", "#45484f", "#2f3137"]
PLASTER = ["#f0e6cc", "#ddd0b2", "#c4b594", "#a89a7c"]
GLASS = ["#d6f2fc", "#8ccbe8", "#3f6f9a", "#5f9ec8"]
CONC = ["#eeece6", "#d8d5ce", "#bcb8b0", "#9a958d", "#76716a"]
LIT = "#ffe08a"


def oblique_box(h, x, y, w, hh, d, front, side, top):
    """Caja en perspectiva en píxeles finos: frente, lateral derecho que sube 1 px por columna, techo."""
    h.box(x, y, x + w - 1, y + hh - 1, front)
    for i in range(d):
        h.box(x + w + i, y - i - 1, x + w + i, y + hh - 2 - i, side)
    for k in range(1, d + 1):
        h.box(x + k, y - k, x + w - 1 + k, y - k, top)


def hpipe(h, x0, x1, y, th, cols, ring=6, flange=None):
    for x in range(x0, x1 + 1):
        for k in range(th):
            t = k / max(1, th - 1)
            c = cols[0] if t < 0.25 else cols[1] if t < 0.6 else cols[2] if t < 0.9 else cols[3]
            if ring and (x - x0) % ring == 0:
                c = cols[3] if k not in (0,) else cols[2]
            h.set(x, y + k, c)
    if flange:
        for fx in (x0, x1 - 1):
            h.box(fx, y - 1, fx + 1, y + th, flange)


def vpipe(h, x, y0, y1, th, cols, ring=6):
    for y in range(y0, y1 + 1):
        for k in range(th):
            t = k / max(1, th - 1)
            c = cols[0] if t < 0.25 else cols[1] if t < 0.6 else cols[2] if t < 0.9 else cols[3]
            if ring and (y - y0) % ring == 0:
                c = cols[3]
            h.set(x + k, y, c)


# ---------------------------------------------------------------- caldera
def caldera():
    h = H(36, 34)
    X, Y, W, HH, D = 14 * K, 10 * K, 9 * K, 23 * K, 7 * K
    oblique_box(h, X, Y, W, HH, D, BRICK[1], PLASTER[1], IRON[2])
    bricks(h, X, Y, X + W - 1, Y + HH - 1, BRICK, MORTAR, bw=5, bh=2)
    # sombra en la arista del frente
    h.box(X + W - 2, Y, X + W - 1, Y + HH - 1, lambda x, y: mix(h.get(x, y), "#000000", 0.2))
    # lateral de yeso con pilastras
    for i in range(D):
        for y in range(Y - i - 1, Y + HH - 1 - i):
            t = i / D
            c = PLASTER[1] if t < 0.7 else PLASTER[2]
            h.set(X + W + i, y, c)
    for i in (0, D - 1):
        for y in range(Y - i - 1, Y + HH - 1 - i):
            h.set(X + W + i, y, PLASTER[3])
    # ventanas del lateral (en perspectiva)
    for wy0 in (4 * K, 13 * K):
        for i in range(3, D - 3):
            for k in range(14):
                y = Y + wy0 - i - 1 + k
                if k in (0, 13) or i in (3, D - 4):
                    c = "#5a4a3a"
                elif k == 6:
                    c = "#5a4a3a"
                else:
                    c = GLASS[0] if (k + i) % 8 in (0, 1) else GLASS[2]
                h.set(X + W + i, y, c)
        for i in range(2, D - 2):
            h.set(X + W + i, Y + wy0 - i - 1 + 14, PLASTER[3])
    # techo de chapa con remaches
    for k in range(1, D + 1):
        y = Y - k
        for x in range(X + k, X + W + k):
            h.set(x, y, IRON[1] if (x - k) % 4 else IRON[2])
    h.box(X, Y - 1, X + W - 1, Y, IRON[3])
    # chimenea redonda de hierro
    cx0, cx1 = 25 * K + 1, 30 * K
    for x in range(cx0, cx1 + 1):
        t = (x - cx0) / (cx1 - cx0)
        h.box(x, 1 * K, x, 4 * K, ramp(IRON, 0.1 + t * 0.8))
    h.box(cx0 - 2, 1 * K - 2, cx1 + 2, 1 * K, IRON[1])
    h.box(cx0 - 2, 1 * K - 2, cx1 + 2, 1 * K - 2, IRON[0])
    h.box(cx0, 1 * K - 1, cx1, 1 * K, IRON[4])
    h.box(cx0, 3 * K, cx1, 3 * K, IRON[3])
    # tanque de cobre con remaches
    tx0, tx1, ty0, ty1 = 1 * K, 12 * K - 1, 16 * K, 33 * K - 1
    for y in range(ty0, ty1 + 1):
        for x in range(tx0, tx1 + 1):
            t = (x - tx0) / (tx1 - tx0)
            c = ramp(COPPER, 0.05 + t * 0.95)
            if (y - ty0) % 9 == 0:
                c = mix(c, "#000000", 0.25)
            h.set(x, y, c)
    for by in (ty0 + 12, ty1 - 6):
        h.box(tx0, by, tx1, by + 2, lambda x, y: ramp(BRASS, (x - tx0) / (tx1 - tx0 + 1)))
        rivets(h, tx0 + 2, tx1 - 2, by + 1, 4, BRASS[3])
    h.fill(ell(6.5, 16, 5.5, 2.2), lambda x, y: COPPER[0] if y < 16 * K else COPPER[1])
    h.fill(ell(6.5, 15.7, 3.5, 1.2), mix(COPPER[0], "#ffffff", 0.3))
    # ojo de buey en cruz
    h.fill(ell(5.5, 24.5, 2.6, 2.9), BRASS[2])
    h.fill(ell(5.5, 24.5, 2.0, 2.3), lambda x, y: "#ffe08a" if y < 24.5 * K else "#f2b84a")
    h.box(int(5.5 * K) - 1, 22 * K, int(5.5 * K), 27 * K, BRASS[3])
    h.box(4 * K, int(24.5 * K) - 1, 7 * K, int(24.5 * K), BRASS[3])
    # tubo de arriba, de hierro, con codo
    vpipe(h, 5 * K, 4 * K, 15 * K, 6, IRON)
    hpipe(h, 5 * K, X + 19, 4 * K + 1, 6, IRON, flange=IRON[4])
    h.fill(ell(6, 5.6, 1.3, 1.3), IRON[1])
    # tubo grande de latón abajo
    hpipe(h, 10 * K, X + 2, 23 * K, 12, BRASS, ring=4, flange=BRASS[3])
    h.outline()
    return h


# ---------------------------------------------------------------- taller
def taller():
    h = H(46, 36)
    y0, y1 = 14 * K, 35 * K - 1
    # lateral derecho
    for i in range(4 * K):
        h.box(41 * K + i, y0, 41 * K + i, y1 - i - 1, PLASTER[2] if i < 3 * K else PLASTER[3])
    # ala izquierda de yeso
    h.box(2 * K, y0, 14 * K - 1, y1, lambda x, y: PLASTER[0] if x < 12 * K else PLASTER[1])
    for r in range(3):
        for c in range(2):
            wx, wy = 4 * K + c * 12, y0 + 5 + r * 12
            window(h, wx, wy, wx + 8, wy + 9, "#5a4a3a", GLASS, lit=(r == 1 and c == 0), cross=True, sill=PLASTER[3])
    h.box(4 * K, 28 * K, 11 * K - 1, y1, "#4a3a30")
    planks(h, 4 * K + 2, 28 * K + 2, 11 * K - 3, y1, COPPER[2:], w=3)
    h.box(int(7.5 * K), 28 * K + 2, int(7.5 * K), y1, "#2f2420")
    # centro de hierro con tubos
    h.box(14 * K, y0, 29 * K - 1, y1, IRON[3])
    for x in range(14 * K, 29 * K, 6):
        h.box(x, y0, x, y1, IRON[4])
    for y in range(y0, y1, 8):
        rivets(h, 14 * K + 2, 29 * K - 2, y + 3, 6, IRON[2])
    vpipe(h, 20 * K, y0, y1, 6, IRON, ring=8)
    h.box(17 * K, 17 * K, 23 * K - 1, 20 * K - 1, lambda x, y: ramp(BRASS, (y - 17 * K) / (3 * K)))
    h.fill(ell(25, 18.5, 1.5, 1.5), BRASS[2])
    h.fill(ell(25, 18.5, 0.8, 0.8), "#c03a2a")  # rueda de la válvula
    hpipe(h, 15 * K, 29 * K - 1, 21 * K, 12, COPPER, ring=4)
    hpipe(h, 16 * K, 24 * K, 27 * K, 6, BRASS, ring=4)
    vpipe(h, 22 * K, 27 * K, 32 * K, 6, BRASS, ring=4)
    hpipe(h, 22 * K, 27 * K, 31 * K, 6, BRASS, ring=4, flange=BRASS[3])
    # ala derecha de ladrillo
    bricks(h, 29 * K, y0, 41 * K - 1, y1, BRICK, MORTAR, bw=5, bh=2)
    h.box(30 * K, y0 + 6, 39 * K + 2, y0 + 24, "#3a2a28")
    for y in range(y0 + 7, y0 + 24):
        for x in range(30 * K + 1, 39 * K + 2):
            fx, fy = (x - 30 * K - 1) % 5, (y - y0 - 7) % 6
            if fx == 4 or fy == 5:
                c = "#3a2a28"
            else:
                c = LIT if (x > 36 * K and y < y0 + 18) else GLASS[1] if (x + y) % 9 < 2 else GLASS[2]
            h.set(x, y, c)
    h.box(30 * K, 23 * K, 40 * K - 1, 25 * K + 2, BRASS[3])
    h.box(30 * K + 1, 23 * K + 1, 40 * K - 2, 25 * K + 1, BRASS[1])
    for x in range(31 * K, 39 * K, 3):  # letras del letrero
        h.box(x, 24 * K - 1, x + 1, 24 * K + 3, BRASS[3])
    h.box(32 * K, 27 * K, 38 * K - 1, y1, "#3a2a28")
    planks(h, 32 * K + 2, 27 * K + 2, 38 * K - 3, y1, COPPER[2:], w=3)
    # techo de pátina con losa plana y faldones
    pat = ["#a6c8c0", "#86aca4", "#6f928a", "#56706c", "#3f5553"]
    def roof(x, y):
        if not (3 <= y <= 13.6):
            return False
        t = (y - 3) / 10.6
        return 13 - 12 * t <= x <= 32 + 12 * t
    def roof_c(x, y):
        xd, yd = x / K, y / K
        if 13 <= xd <= 32 and yd <= 8:
            c = pat[0] if (x // 6) % 2 else pat[1]
            if (y - 3 * K) % 5 == 0:
                c = pat[2]
            return c
        side = 1 if xd < 22 else 3
        c = pat[side]
        if x % 6 == 0:
            c = pat[min(4, side + 1)]
        return c
    h.fill(roof, roof_c)
    h.box(13 * K, 3 * K, 33 * K - 1, 3 * K + 1, "#c6e0da")
    h.box(13 * K, 8 * K, 33 * K - 1, 8 * K, pat[3])
    h.box(1 * K, 13 * K, 45 * K - 1, 13 * K + 2, BRASS[2])
    h.box(1 * K, 13 * K, 45 * K - 1, 13 * K, BRASS[0])
    rivets(h, 1 * K + 2, 45 * K - 2, 13 * K + 1, 5, BRASS[3])
    for x in range(2 * K, 41 * K):
        for d in (1, 2, 3):
            if h.has(x, 14 * K + d - 1):
                h.set(x, 14 * K + d - 1, mix(h.get(x, 14 * K + d - 1), "#1a1418", 0.4 - 0.1 * d))
    h.outline()
    return h


# ---------------------------------------------------------------- edificio de vidrio
def vidrio():
    h = H(34, 26)
    X, Y, W, HH, D = 1 * K, 6 * K, 27 * K, 19 * K, 4 * K
    oblique_box(h, X, Y, W, HH, D, CONC[1], CONC[3], CONC[0])
    # techo: pretil y máquinas
    for k in range(1, D + 1):
        h.box(X + k, Y - k, X + W - 1 + k, Y - k, CONC[0] if k in (1, D) else CONC[2])
    for mx in (6 * K, 17 * K):
        h.box(mx, Y - 9, mx + 10, Y - 4, CONC[2]); h.box(mx, Y - 9, mx + 10, Y - 9, CONC[0])
        for x in range(mx + 1, mx + 10, 2):
            h.set(x, Y - 6, CONC[4])
    # muro cortina
    glass_wall(h, X + 4, Y + 4, X + W - 5, Y + 11 * K, 7, 5, CONC[4], GLASS, seed=3, lit_share=0.12)
    h.box(X, Y, X + W - 1, Y + 2, CONC[0])
    # zócalo con tres puertas de cristal y marquesina
    h.box(X + 1, Y + 12 * K + 2, X + W - 2, Y + HH - 1, CONC[1])
    h.box(X + 1, Y + 12 * K, X + W - 2, Y + 12 * K + 2, CONC[0])
    for dx in (3, 11, 20):
        x0 = X + dx * K
        h.box(x0, Y + 14 * K - 2, x0 + 4 * K - 1, Y + 14 * K - 1, CONC[4])
        h.box(x0, Y + 14 * K, x0 + 4 * K - 1, Y + HH - 1, "#4a5a6a")
        for x in range(x0 + 1, x0 + 4 * K - 1):
            for y in range(Y + 14 * K + 1, Y + HH):
                h.set(x, y, GLASS[0] if (x - y) % 9 in (0, 1) else GLASS[2])
        h.box(x0 + 2 * K, Y + 14 * K, x0 + 2 * K, Y + HH - 1, "#4a5a6a")
        h.set(x0 + 2 * K - 2, Y + 16 * K, "#e0e0e0"); h.set(x0 + 2 * K + 2, Y + 16 * K, "#e0e0e0")
    # lateral: franjas de cristal
    for i in range(D):
        for y in range(Y + 4 - i - 1, Y + 11 * K - i):
            if 2 <= i <= D - 3:
                h.set(X + W + i, y, GLASS[2] if (y - i) % 6 else CONC[4])
    h.outline()
    return h


# ---------------------------------------------------------------- torre de pisos con antenas
def torre():
    h = H(21, 40)
    X, Y, W, HH, D = 1 * K, 11 * K, 13 * K, 28 * K, 4 * K
    oblique_box(h, X, Y, W, HH, D, CONC[0], CONC[3], CONC[1])
    h.box(X + W - 4, Y, X + W - 1, Y + HH - 1, CONC[2])
    # pisos: franja de forjado
    for f in range(6):
        y = Y + 2 + f * 12
        h.box(X, y, X + W - 1, y, CONC[2])
    # ventanas 3 × 5 con alféizar; unas encendidas, otras con persiana
    lit = {(0, 1), (2, 3), (1, 4), (2, 0)}
    blind = {(1, 2), (0, 3)}
    for r in range(5):
        for c in range(3):
            wx, wy = X + 4 + c * 12, Y + 6 + r * 12
            window(h, wx, wy, wx + 7, wy + 6, CONC[4], GLASS, lit=(c, r) in lit, cross=False, sill=CONC[2])
            if (c, r) in blind:
                h.box(wx + 1, wy + 1, wx + 6, wy + 3, "#d8cfa8")
                for y in range(wy + 1, wy + 4):
                    h.set(wx + 1, y, "#b8ae88")
    # lateral con ventanas
    for r in range(5):
        for i in (3, 4, 5, 6, 7, 8):
            for k in range(6):
                h.set(X + W + i, Y + 6 + r * 12 - i - 1 + k, "#2a3e58" if k else GLASS[3])
    # puerta doble con marquesina
    h.box(X + 3 * K, Y + HH - 7 * K, X + 10 * K - 1, Y + HH - 7 * K + 2, CONC[4])
    h.box(X + 4 * K, Y + HH - 6 * K, X + 9 * K - 1, Y + HH - 1, "#4a5a6a")
    for x in range(X + 4 * K + 1, X + 9 * K - 1):
        for y in range(Y + HH - 6 * K + 1, Y + HH):
            h.set(x, y, GLASS[0] if (x - y) % 9 in (0, 1) else GLASS[2])
    h.box(X + int(6.5 * K), Y + HH - 6 * K, X + int(6.5 * K), Y + HH - 1, "#4a5a6a")
    # pretil
    h.box(X, Y - 1, X + W - 1, Y + 1, CONC[1])
    # antenas con travesaños y luz roja
    metal = ["#d6dae0", "#9a9fa8", "#6f747c"]
    for ax, top, bars in ((6 * K, 1, (6, 12, 18, 24)), (12 * K, 9, (14, 20, 26))):
        h.box(ax, top, ax + 1, Y - 3, metal[1])
        h.box(ax, top, ax, Y - 3, metal[0])
        for b in bars:
            h.box(ax - 3, b, ax + 4, b, metal[1])
            h.set(ax - 3, b + 1, metal[2]); h.set(ax + 4, b + 1, metal[2])
        h.box(ax - 1, Y - 4, ax + 2, Y - 2, metal[2])
        h.box(ax, top - 1, ax + 1, top, "#ff5a4a")
        h.set(ax, top - 1, "#ffb0a0")
    h.outline()
    return h
