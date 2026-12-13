"""Edificios en detalle: Tribus y Metales."""
from hd_lib import H, K, hsh, mix, tri, ell, ramp, stones, planks, window

GLASS_W = ["#cfe8f5", "#6f9fc8", "#3a4f74"]


# ---------------------------------------------------------------- choza
def choza():
    h = H(24, 24)
    mud = ["#e0aa78", "#c99566", "#b47a4c", "#9a6440", "#7e4e32"]
    # pared redonda de barro
    wall_in = lambda x, y: 4 <= x <= 21 and 14 <= y <= 22 + (1 - ((x - 12.5) / 9) ** 2) * 1.2
    def wall(x, y):
        t = (x / K - 4) / 17.5
        c = ramp(mud, t * 0.95)
        if y % 5 == 0 and hsh(x // 4, y, 13) > 0.5:
            c = mix(c, "#000000", 0.08)
        return c
    h.fill(wall_in, wall)
    # zócalo de piedras
    for x in range(4 * K, 22 * K):
        yb = max(y for y in range(h.h) if h.has(x, y)) if any(h.has(x, y) for y in range(h.h)) else None
        if yb:
            for d in range(3):
                h.set(x, yb - d, mix(h.get(x, yb - d), "#6a5a50", 0.35 + 0.2 * (hsh(x // 3, d, 4) > 0.5)))
    # puerta doble de tablas
    wood = ["#a8693a", "#8a5530", "#5e3518"]
    h.box(10 * K - 1, 16 * K - 1, 15 * K, 23 * K + 2, "#5a3a24")
    planks(h, 10 * K, 16 * K + 1, 15 * K - 1, 23 * K + 2, wood, w=3)
    h.box(int(12.5 * K), 16 * K + 1, int(12.5 * K), 23 * K + 2, "#3a2414")
    h.box(10 * K, 16 * K, 15 * K - 1, 16 * K + 1, "#6a4428")
    for x in (12 * K, 13 * K + 1):
        h.set(x, 20 * K, "#f2c86a"); h.set(x, 20 * K + 1, "#c89a3a")
    # ventanas con postigos
    for wx in (5, 16):
        window(h, wx * K, 17 * K - 1, (wx + 3) * K - 1, 19 * K + 1, "#5a3a24", GLASS_W, lit=(wx == 5), cross=True)
    # techo cónico de paja
    straw = ["#f6d886", "#ecc664", "#dcac48", "#c08c36", "#9a6c28", "#7a5220"]
    roof_in = tri(12.5, 3.5, 0.2, 14.6, 24.8, 14.6)
    def thatch(x, y):
        xd, yd = x / K, y / K
        t = (xd - 1) / 23
        c = ramp(straw, 0.05 + t * 0.85)
        layer = (y - 4) % 6
        if layer == 5 or (layer == 4 and hsh(x, y // 6, 21) > 0.55):
            c = mix(c, "#5a3a14", 0.45)
        return c
    h.fill(roof_in, thatch)
    # puntas del alero que suben y fleco de paja
    for xd, yd in ((0, 12.6), (0.6, 13.4), (23.6, 12.6), (23, 13.4)):
        h.rect(xd, yd, xd + 0.6, yd + 0.6, straw[2] if xd < 12 else straw[4])
    for x in range(1, 24 * K + 2):
        if any(h.has(x, y) for y in range(13 * K, 15 * K)):
            d = 1 + int(hsh(x, 0, 31) * 3)
            for k in range(d):
                y = 14 * K + 2 + k
                h.set(x, y, mix(ramp(straw, x / (24 * K)), "#5a3a14", 0.25 + 0.1 * k))
    # nervios del techo
    for ex in (3, 8, 17, 22):
        for i in range(60):
            t = i / 59
            x = (12.5 + (ex - 12.5) * t) * K
            y = (4.5 + (14.2 - 4.5) * t) * K
            if h.has(x, y):
                h.set(x, y, mix(h.get(x, y), "#4a2e10", 0.5))
    # sombra del alero sobre la pared
    for x in range(4 * K, 22 * K):
        for d in range(1, 4):
            y = 15 * K + 1 + d
            if h.has(x, y):
                h.set(x, y, mix(h.get(x, y), "#3a2414", 0.45 - 0.1 * d))
    # agujero del humo
    h.box(int(11.5 * K), 3 * K - 2, int(13.5 * K), 3 * K + 2, "#5a4a40")
    h.box(int(11.5 * K), 3 * K - 2, int(13.5 * K), 3 * K - 1, "#2e241e")
    h.outline()
    return h


# ---------------------------------------------------------------- casa de piedra
def casa():
    h = H(24, 24)
    stone = ["#d8d6d0", "#c6c2ba", "#b2ada4", "#9e9990"]
    wall_in = lambda x, y: 3 <= x <= 21 and 8.5 <= y <= 23
    pts = set(h.region(wall_in))
    stones(h, pts, 3 * K, int(8.5 * K), 21 * K - 1, 23 * K - 1, stone, "#6e6a64")
    # lado derecho en sombra
    for (x, y) in pts:
        if x >= 18 * K:
            h.set(x, y, mix(h.get(x, y), "#3a3640", 0.28))
    # puerta con arco de piedra
    door_in = lambda x, y: (9.5 <= x <= 14.5 and 15.5 <= y <= 23) or ((x - 12) ** 2 + (y - 15.5) ** 2 <= 6.25 and y < 15.5)
    frame_in = lambda x, y: (9 <= x <= 15 and 15.5 <= y <= 23) or ((x - 12) ** 2 + (y - 15.5) ** 2 <= 9.5 and y < 15.5)
    h.fill(frame_in, lambda x, y: "#e8e6e0" if hsh(x // 4, y // 3, 2) > 0.4 else "#cfcbc4")
    wood = ["#a8693a", "#8a5530", "#5e3518"]
    for (x, y) in h.region(door_in):
        i = (x - int(9.5 * K)) // 3
        c = wood[1] if hsh(i, 0, 5) < 0.6 else wood[0]
        if (x - int(9.5 * K)) % 3 == 2:
            c = wood[2]
        h.set(x, y, c)
    h.box(12 * K, 13 * K, 12 * K, 23 * K, "#3a2414")
    for yy in (17 * K, 21 * K):   # bisagras de hierro
        h.box(int(9.5 * K), yy, 11 * K, yy + 1, "#3a3a42")
        h.box(13 * K + 1, yy, int(14.5 * K), yy + 1, "#3a3a42")
    h.set(12 * K - 2, 19 * K, "#f2c86a"); h.set(12 * K + 2, 19 * K, "#f2c86a")
    # ventanita
    window(h, 4 * K + 2, 15 * K, 7 * K + 1, 18 * K, "#5e3518", GLASS_W, lit=True, cross=True, sill="#e8e6e0")
    window(h, 17 * K - 1, 15 * K, 20 * K - 2, 18 * K, "#5e3518", GLASS_W, cross=True, sill="#b2ada4")
    # techo de tejas rojas: caja central y alas
    red = ["#f08a68", "#e0694a", "#c94e36", "#a83b2a", "#842c20", "#5e1e16"]
    def wings(x, y):
        if 8.5 <= x <= 15.5:
            return 0.5 <= y <= 8.5
        d = (8.5 - x) if x < 8.5 else (x - 15.5)
        return 0.5 <= x <= 23.5 and 1 + d * 0.5 <= y <= 8.5 + 4.5 * (d / 8) ** 0.7
    def tiles(x, y):
        xd = x / K
        side = 0 if xd < 8.5 else 1 if xd <= 15.5 else 2
        base = [1, 0, 3][side]
        row = y // 4
        off = 2 if row % 2 else 0
        fx = (x + off) % 4
        fy = y % 4
        c = red[base]
        if fy == 3:
            c = red[base + 2]
        elif fx == 0:
            c = red[base + 1]
        elif fy == 0 and side != 2:
            c = mix(c, "#ffffff", 0.18)
        if side == 1 and xd > 13.5:
            c = mix(c, red[4], 0.5)
        return c
    h.fill(wings, tiles)
    # cumbrera y aristas de la caja central
    h.box(int(8.5 * K), 1 * K, int(15.5 * K), 1 * K + 1, red[0])
    h.box(int(8.5 * K), 1 * K, int(8.5 * K), int(8.5 * K), red[4])
    h.box(int(15.5 * K), 1 * K, int(15.5 * K), int(8.5 * K), red[5])
    # borde inferior del techo y su sombra
    roof_pts = set(h.region(wings))
    for x in range(0, h.w):
        col = [y for (xx, y) in roof_pts if xx == x]
        if not col:
            continue
        yb = max(col)
        h.set(x, yb, red[5])
        for d in (1, 2):
            if h.has(x, yb + d):
                h.set(x, yb + d, mix(h.get(x, yb + d), "#2a2028", 0.5 - 0.2 * d))
    h.outline()
    return h


# ---------------------------------------------------------------- salón
def salon():
    h = H(34, 26)
    plaster = ["#fbf1d8", "#f0e2c0", "#e2cfa6", "#c9b28a"]
    wood = ["#b8794a", "#8e5a30", "#62391e"]
    # muro de yeso con esquinas de piedra
    def wallc(x, y):
        xd = x / K
        c = plaster[0] if xd < 10 else plaster[1] if xd < 25 else plaster[2]
        return c
    h.rect(3, 14, 30, 24, wallc)
    for qx in (3, 30):
        for k in range(5):
            y0 = 14 * K + k * 6
            w = 5 if k % 2 == 0 else 3
            x0 = qx * K if qx == 3 else 31 * K - w
            h.box(x0, y0, x0 + w - 1, y0 + 4, "#d6d0c4" if qx == 3 else "#b2aca0")
    # ventanas en arco con alféizar
    for wx in (6, 25):
        x0, x1 = wx * K, (wx + 3) * K - 1
        h.fill(lambda x, y, wx=wx: (wx - 0.3 <= x <= wx + 3.3 and 16.5 <= y <= 20.3) or ((x - wx - 1.5) ** 2 + (y - 16.5) ** 2 <= 3.6 and y < 16.5), "#7a5a3a")
        h.fill(lambda x, y, wx=wx: (wx + 0.1 <= x <= wx + 2.9 and 16.5 <= y <= 20) or ((x - wx - 1.5) ** 2 + (y - 16.5) ** 2 <= 2.0 and y < 16.5),
               lambda x, y: "#ffe08a" if wx == 6 and y > 17 * K else "#cfe8f5" if (x - y) % 7 in (0, 1) else "#3a4f74")
        h.box(x0 + 4, int(15.2 * K), x0 + 4, 20 * K, "#7a5a3a")
        h.box(x0, 18 * K, x1, 18 * K, "#7a5a3a")
        h.box(x0 - 1, 21 * K, x1 + 1, 21 * K + 1, plaster[3])
    # puerta doble con paneles y dintel
    h.rect(12, 16, 21, 17, lambda x, y: wood[0] if y < 16 * K + 2 else wood[1])
    h.box(12 * K, 17 * K + 2, 22 * K - 1, 17 * K + 2, wood[2])
    h.rect(14, 18, 19, 24, wood[1])
    for px0 in (14 * K + 1, 17 * K + 1):
        for py0 in (18 * K + 1, 21 * K + 1):
            h.box(px0, py0, px0 + 4, py0 + 6, wood[0])
            h.box(px0 + 1, py0 + 1, px0 + 3, py0 + 5, wood[1])
    h.box(17 * K - 1, 18 * K, 17 * K, 25 * K - 1, wood[2])
    h.set(17 * K - 3, 21 * K, "#f2c86a"); h.set(17 * K + 2, 21 * K, "#f2c86a")
    h.rect(13, 18, 13, 24, plaster[3]); h.rect(20, 18, 20, 24, plaster[3])
    # porche: barandas con balaustres
    for x0, x1 in ((2, 11), (22, 31)):
        X0, X1 = x0 * K, (x1 + 1) * K - 1
        h.box(X0, 20 * K, X1, 20 * K + 1, wood[0])
        h.box(X0, 20 * K + 2, X1, 20 * K + 2, wood[2])
        h.box(X0, 25 * K - 2, X1, 25 * K - 1, wood[1])
        for x in range(X0 + 1, X1, 3):
            h.box(x, 20 * K + 3, x, 25 * K - 3, wood[1])
            h.set(x, 22 * K, wood[0])
        for x in (X0, X1 - 1):
            h.box(x, 19 * K, x + 1, 25 * K - 1, wood[2])
    # techo de pizarra a cuatro aguas
    slate = ["#a6c0dc", "#86a4c6", "#6a88ae", "#52709a", "#3e5880", "#2e4362"]
    def roof(x, y):
        if not (2 <= y <= 12.8):
            return False
        t = (y - 2) / 10.8
        return 11 - 10.6 * t <= x <= 23 + 10.6 * t
    def slate_c(x, y):
        xd, yd = x / K, y / K
        t = (yd - 2) / 10.8
        left, right = 11 - 10.6 * t, 23 + 10.6 * t
        side = 0 if xd < 11 else 2 if xd > 23 else 1
        base = [1, 2, 4][side]
        row = y // 3
        off = 2 if row % 2 else 0
        c = slate[base]
        if y % 3 == 2:
            c = slate[min(5, base + 1)]
        elif (x + off) % 4 == 0:
            c = slate[min(5, base + 1)]
        elif hsh(x // 4, row, 51) > 0.8:
            c = slate[max(0, base - 1)]
        return c
    h.fill(roof, slate_c)
    h.box(11 * K, 2 * K, 24 * K - 1, 2 * K + 1, slate[0])  # cumbrera
    # frontón con ventana en arco
    h.fill(tri(17, 4.6, 6.5, 13.2, 27.5, 13.2), lambda x, y: plaster[0] if x < 17 * K else plaster[1])
    h.fill(lambda x, y: (x - 17) ** 2 + (y - 13) ** 2 <= 15 and y <= 12.9, "#c9b28a")
    h.fill(lambda x, y: (x - 17) ** 2 + (y - 13) ** 2 <= 9 and y <= 12.9,
           lambda x, y: "#cfe8f5" if (x - y) % 7 in (0, 1) else "#3a4f74")
    for a in (-1, 0, 1):
        for r in range(9):
            h.set(17 * K + 1 + a * r, 13 * K - r, "#c9b28a") if a else h.box(17 * K + 1, 10 * K, 17 * K + 1, 13 * K - 1, "#c9b28a")
    # molduras del frontón
    for i in range(120):
        t = i / 119
        for (ax, bx) in ((17, 6.5), (17, 27.5)):
            x = (ax + (bx - ax) * t) * K
            y = (4.6 + (13.2 - 4.6) * t) * K
            h.set(x, y, "#fffaf0")
    # cornisa con dentículos y sombra
    h.box(1 * K, 13 * K, 33 * K - 1, 13 * K + 1, wood[0])
    h.box(1 * K, 13 * K + 2, 33 * K - 1, 13 * K + 2, wood[2])
    for x in range(1 * K + 1, 33 * K - 1, 3):
        h.set(x, 13 * K + 1, wood[1])
    for x in range(3 * K, 31 * K):
        for d in (1, 2):
            y = 14 * K + d - 1
            if h.has(x, y):
                h.set(x, y, mix(h.get(x, y), "#5a4a3a", 0.35 - 0.12 * d))
    # chimenea de barril
    bar = ["#c08050", "#9a6036", "#764422", "#552e16"]
    for x in range(25 * K, 29 * K):
        t = (x - 25 * K) / (4 * K)
        for y in range(1 * K, 7 * K):
            c = ramp(bar, t)
            if (x - 25 * K) % 3 == 2:
                c = mix(c, "#000000", 0.2)
            h.set(x, y, c)
    for by in (2 * K, 5 * K + 1):
        h.box(25 * K, by, 29 * K - 1, by + 1, "#8f8a84")
        h.box(25 * K, by, 29 * K - 1, by, "#b8b4ae")
    h.fill(ell(27, 1.2, 2.1, 0.7), "#3a2a22")
    h.box(25 * K, 1 * K - 2, 29 * K - 1, 1 * K - 2, bar[0])
    h.outline()
    return h
