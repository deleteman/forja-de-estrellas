"""Edificios en detalle: Espacial, Interestelar y Galáctica."""
from PIL import Image
from hd_lib import H, K, hsh, mix, tri, ell, ramp, glass_wall, OUTLINE
from hd_b import oblique_box, CONC, GLASS

HULL = ["#ffffff", "#eef1f6", "#d6dde6", "#b6c0cc", "#94a0ae", "#737f8e"]
ACCENT = ["#d8ccff", "#b8a4ff", "#8a6ae8"]


def glass_door(h, x0, y0, x1, y1, frame="#4a5a6a"):
    h.box(x0, y0, x1, y1, frame)
    for x in range(x0 + 1, x1):
        for y in range(y0 + 1, y1 + 1):
            h.set(x, y, GLASS[0] if (x - y) % 9 in (0, 1) else GLASS[2])
    h.box((x0 + x1) // 2, y0, (x0 + x1) // 2, y1, frame)


# ---------------------------------------------------------------- torres gemelas con puente
def gemelas():
    h = H(38, 42)
    D = 3 * K
    for tx in (1, 24):
        X, Y, W, HH = tx * K, 7 * K, 10 * K, 34 * K
        oblique_box(h, X, Y, W, HH, D, CONC[1], CONC[3], CONC[0])
        glass_wall(h, X + 2, Y + 2, X + W - 3, Y + 23 * K, 5, 4, CONC[3], GLASS, seed=tx, lit_share=0.1)
        h.box(X, Y, X + W - 1, Y + 1, CONC[0])
        # vestíbulo
        h.box(X + 1, Y + 24 * K, X + W - 2, Y + HH - 1, CONC[1])
        h.box(X + 1, Y + 24 * K, X + W - 2, Y + 24 * K + 1, CONC[0])
        h.box(X + 2 * K, Y + 26 * K, X + 8 * K - 1, Y + 26 * K + 2, CONC[4])
        glass_door(h, X + 3 * K, Y + 27 * K, X + 7 * K - 1, Y + HH - 1)
        # lateral con franjas
        for i in range(D):
            for y in range(Y + 2 - i - 1, Y + 23 * K - i):
                if 2 <= i <= D - 3:
                    h.set(X + W + i, y, "#2a3e58" if (y + i) % 5 else CONC[4])
        # sala de máquinas en el techo
        h.box(X + 3 * K, Y - 6, X + 7 * K, Y - 2, CONC[2])
        h.box(X + 3 * K, Y - 6, X + 7 * K, Y - 6, CONC[0])
    # puente de cristal
    bx0, bx1, by = 14 * K, 24 * K - 1, 13 * K
    h.box(bx0, by, bx1, by + 1, CONC[0])
    glass_wall(h, bx0, by + 2, bx1, by + 10, 4, 3, CONC[3], GLASS, seed=9)
    h.box(bx0, by + 11, bx1, by + 13, CONC[2])
    h.box(bx0, by + 13, bx1, by + 13, CONC[4])
    for x in (bx0 + 6, bx1 - 6):   # tirantes
        h.line(x, by + 14, x - 4, by + 24, CONC[3])
    h.outline()
    return h


# ---------------------------------------------------------------- aguja con disco
def aguja():
    h = H(32, 52)
    cx, top, bot = 15.5, 18, 50.8

    def hw(y):
        return 2.6 + 10.5 * max(0, (y - top) / (bot - top)) ** 2.4

    def tower(x, y):
        xd, yd = x / K, y / K
        t = (xd - (cx - hw(yd))) / (2 * hw(yd))
        c = ramp(HULL[1:], t)
        if (y - top * K) % 12 == 0:
            c = mix(c, HULL[5], 0.5)
        return c
    h.fill(lambda x, y: top <= y <= bot and abs(x - cx) <= hw(y), tower)
    # aristas que bajan
    for y in range(top * K, int(bot * K)):
        yd = y / K
        for s in (-1, 1):
            x = (cx + s * hw(yd) * 0.45) * K
            h.set(x, y, mix(h.get(x, y) or HULL[2], HULL[4], 0.5))
    # ventanas en columna
    for y0, y1 in ((21, 23.5), (26, 30.5), (33, 37.5), (40, 42.5)):
        Y0, Y1 = int(y0 * K), int(y1 * K)
        h.box(14 * K - 1, Y0 - 1, 17 * K, Y1 + 1, HULL[4])
        for y in range(Y0, Y1 + 1):
            for x in range(14 * K, 17 * K):
                h.set(x, y, GLASS[0] if (x - y) % 7 in (0, 1) else GLASS[2])
        h.box(int(15.5 * K), Y0, int(15.5 * K), Y1, HULL[4])
    glass_door(h, 12 * K, 44 * K, 19 * K, int(bot * K) - 1)
    h.box(11 * K, 44 * K - 3, 20 * K, 44 * K - 1, ACCENT[2])
    # disco: cara de arriba, borde con luces, panza
    h.fill(ell(cx, 16.8, 14.6, 2.6), lambda x, y: HULL[4] if y > 17 * K else HULL[3])
    for x in range(1 * K, 31 * K):
        for y in range(16 * K - 1, 17 * K + 2):
            if h.has(x, y):
                h.set(x, y, HULL[3] if y < 17 * K else HULL[4])
    h.fill(ell(cx, 15, 15, 3.2), lambda x, y: HULL[0] if y < 14 * K and x < 14 * K else HULL[1] if y < 15 * K else HULL[2])
    h.fill(ell(cx, 15, 11, 2.2), lambda x, y: mix(HULL[1], HULL[3], 0.3) if (x // 5) % 2 else HULL[1])
    for lx in range(2 * K, 30 * K, 6):
        if h.has(lx, 17 * K):
            h.box(lx, 17 * K, lx + 1, 17 * K + 1, ACCENT[1])
            h.set(lx, 17 * K, ACCENT[0])
    # cono con paneles
    def cone(x, y):
        xd = x / K
        c = HULL[0] if xd < cx - 2 else HULL[1] if xd < cx + 1.5 else HULL[3]
        if y % 9 == 0:
            c = mix(c, HULL[4], 0.5)
        return c
    h.fill(tri(cx, 0.4, cx - 6.5, 15, cx + 6.5, 15), cone)
    h.box(10 * K, 14 * K, 21 * K, 14 * K + 1, HULL[3])
    h.box(int(cx * K) - 1, 0, int(cx * K), 2, ACCENT[1])
    h.outline()
    return h


# ---------------------------------------------------------------- cilindro con esfera
def cilindro():
    h = H(26, 50)
    x0, x1, ytop, ybot = 4, 20, 20, 48.8

    def body(x, y):
        t = (x / K - x0) / (x1 - x0)
        c = ramp(HULL[1:], t)
        if (y - ytop * K) % 10 == 0:
            c = mix(c, HULL[5], 0.45)
        return c
    h.fill(lambda x, y: x0 <= x <= x1 and ytop <= y <= ybot + 0.8 * (1 - ((x - 12) / 8.5) ** 2), body)
    h.fill(ell(12, 20, 8.2, 2.2), lambda x, y: HULL[0] if y < 20 * K else HULL[2])
    h.fill(ell(12, 19.8, 3.4, 1.2), HULL[4])
    # franjas de ventanas con montantes
    for wy in (24, 31):
        Y0, Y1 = wy * K, (wy + 4) * K - 1
        h.box(6 * K - 1, Y0 - 1, 18 * K, Y1 + 1, HULL[4])
        for y in range(Y0, Y1 + 1):
            for x in range(6 * K, 18 * K):
                c = GLASS[0] if (x - y) % 11 in (0, 1, 2) else GLASS[2]
                if (x - 6 * K) % 9 == 8:
                    c = HULL[4]
                h.set(x, y, c)
    # franja violeta y muescas
    h.box(x0 * K, 36 * K, (x1 + 1) * K - 1, 36 * K + 2, ACCENT[2])
    h.box(x0 * K, 36 * K, (x1 + 1) * K - 1, 36 * K, ACCENT[1])
    for nx in (x0 * K, (x1 - 1) * K):
        h.box(nx, 37 * K + 2, nx + 2 * K + 2, 40 * K, "#4a5260")
        h.box(nx, 37 * K + 2, nx + 2 * K + 2, 37 * K + 3, HULL[5])
    glass_door(h, 8 * K, 42 * K, 16 * K, int(ybot * K) - 1, frame=HULL[4])
    # cuello y esfera
    h.box(10 * K, 13 * K, 14 * K - 1, 20 * K - 1, lambda x, y: HULL[2] if x < 12 * K else HULL[4])
    for y in range(13 * K, 20 * K, 4):
        h.box(10 * K, y, 14 * K - 1, y, HULL[5])

    def sphere(x, y):
        xd, yd = x / K, y / K
        d = ((xd - 10.2) ** 2 + (yd - 6.3) ** 2) ** 0.5
        c = HULL[0] if d < 2 else HULL[1] if d < 3.4 else HULL[2] if d < 5 else HULL[3] if d < 6.6 else HULL[4]
        if abs(yd - 8.5) < 0.18 or abs(xd - 12) < 0.18:
            c = mix(c, HULL[5], 0.5)
        return c
    h.fill(ell(12, 8.5, 5.6, 5.6), sphere)
    for px, py in ((14.5, 7), (9, 10.5)):
        h.box(int(px * K), int(py * K), int(px * K) + 1, int(py * K) + 1, ACCENT[1])
    h.outline()
    # antenas (sin contorno, finas)
    dark, light = "#4a5260", "#8a93a2"
    for (ax0, ay0, ax1, ay1, bars) in ((8, 4.5, 3.5, 0.3, (0.35, 0.7)), (16, 4.5, 20.5, 0.3, (0.35, 0.7)), (17.5, 10, 23, 13.2, (0.4, 0.75))):
        X0, Y0, X1, Y1 = ax0 * K, ay0 * K, ax1 * K, ay1 * K
        h.line(X0, Y0, X1, Y1, dark)
        h.line(X0 + 1, Y0, X1 + 1, Y1, light)
        dx, dy = X1 - X0, Y1 - Y0
        L = (dx * dx + dy * dy) ** 0.5
        px, py = -dy / L, dx / L
        for t in bars:
            bx, by = X0 + dx * t, Y0 + dy * t
            h.line(bx - px * 3, by - py * 3, bx + px * 3, by + py * 3, dark)
        h.box(X1 - 1, Y1 - 1, X1 + 1, Y1 + 1, ACCENT[1])
        h.set(X1 - 1, Y1 - 1, ACCENT[0])
    return h


# ---------------------------------------------------------------- ciudad bajo cúpula
class Composite:
    """La cúpula mezcla capas con transparencia: devuelve la imagen directamente."""
    def __init__(self, im):
        self.im = im

    def image(self):
        return self.im


def cupula():
    W, Hd = 66, 38
    base_y = 30
    inner = H(W, Hd)

    def tower(x, y, w, hh, seed):
        X, Y, Wp, HHp = x * K, y * K, w * K, hh * K
        oblique_box(inner, X, Y, Wp, HHp, 2 * K, CONC[1], CONC[3], CONC[0])
        glass_wall(inner, X + 2, Y + 2, X + Wp - 3, Y + HHp - 4, 3, 3, CONC[3], GLASS, seed=seed, lit_share=0.15)
        for i in range(2 * K):
            for yy in range(Y + 2 - i - 1, Y + HHp - 4 - i):
                if 1 <= i <= 2 * K - 2:
                    inner.set(X + Wp + i, yy, "#2a3e58" if (yy + i) % 4 else CONC[4])

    tower(9, 22, 5, 8, 1)
    tower(15, 14, 9, 16, 2)
    tower(26, 17, 4, 13, 3)
    tower(47, 15, 8, 15, 4)
    # torre de la esfera
    inner.box(int(34.5 * K), 13 * K, int(36.5 * K), base_y * K, lambda x, y: CONC[1] if x < 35 * K + 2 else CONC[3])
    inner.box(34 * K, 18 * K, 37 * K, 18 * K + 1, CONC[2])

    def ball(x, y):
        xd, yd = x / K, y / K
        d = ((xd - 34.3) ** 2 + (yd - 8.8) ** 2) ** 0.5
        c = GLASS[0] if d < 1.2 else GLASS[3] if d < 2.6 else GLASS[2]
        if abs((yd - 10) - 0.25 * (xd - 35.5)) < 0.25:
            c = "#e8f6ff"
        return c
    inner.fill(ell(35.5, 10, 3.7, 3.7), ball)
    # aguja triangular con su núcleo oscuro
    inner.fill(tri(40.5, 11, 37.5, base_y, 43.8, base_y), lambda x, y: CONC[0] if x < 40.5 * K else CONC[3])
    inner.fill(tri(40.7, 21, 38.8, base_y, 42.6, base_y), "#3b4652")
    # plaza y parque
    inner.fill(ell(33, base_y + 1, 28, 3.2), lambda x, y: CONC[0] if y < (base_y + 1) * K else CONC[2])
    for x in range(5 * K, 61 * K, 7):
        for y in range(base_y * K - 2, (base_y + 3) * K):
            if inner.has(x, y) and ((x // 4) + (y // 3)) % 2:
                inner.set(x, y, CONC[1])
    inner.fill(ell(35, base_y + 0.6, 9, 2), "#7ccf62")
    inner.fill(ell(35, base_y + 0.6, 2, 0.7), "#8ad0f0")  # estanque

    def tree(cx, cy, r=1.8):
        inner.box(int(cx * K), int((cy + 0.8) * K), int(cx * K) + 1, int((cy + 2) * K), "#6a4428")
        inner.fill(ell(cx + 0.2, cy, r, r * 0.95), "#2f8a3e")
        inner.fill(ell(cx - 0.3, cy - 0.5, r * 0.55, r * 0.5), "#5cbf55")
    for tx, ty in ((19, 31), (22.5, 31.5), (27, 31.2), (44, 31.3), (55, 30.8), (58.5, 31.2)):
        tree(tx, ty)
    inner.outline()

    ring = H(W, Hd)
    ring.fill(ell(33, base_y + 2, 32, 5), lambda x, y: CONC[1] if y < (base_y + 3) * K else CONC[3] if y < (base_y + 5) * K else CONC[4])
    for x in range(2 * K, 64 * K, 9):
        y = (base_y + 4) * K
        if ring.has(x, y):
            ring.box(x, y, x + 2, y + 1, ACCENT[1])
    ring.outline()
    im = ring.image()
    im.alpha_composite(inner.image())
    # cúpula de cristal con nervios y brillo
    dome = Image.new("RGBA", im.size, (0, 0, 0, 0))
    cx, cy, rx, ry = 33 * K + ring.pad, (base_y + 1) * K + ring.pad, 31.5 * K, 29 * K
    for y in range(im.height):
        for x in range(im.width):
            if y + 0.5 > cy:
                continue
            v = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2
            if v <= 1:
                a = 46 if v < 0.84 else 86
                col = (159, 224, 255)
                # nervios: meridianos y paralelos
                ang = (x + 0.5 - cx) / (rx * max(0.05, (1 - ((y + 0.5 - cy) / ry) ** 2) ** 0.5))
                if any(abs(ang - m) < 0.012 for m in (-0.66, -0.33, 0, 0.33, 0.66)) or any(abs((cy - y) / ry - p) < 0.008 for p in (0.35, 0.65, 0.88)):
                    col, a = (220, 244, 255), 110
                hv = ((x + 0.5 - cx + 9 * K) / (rx * 0.75)) ** 2 + ((y + 0.5 - cy + 9 * K) / (ry * 0.75)) ** 2
                if 0.88 <= hv <= 1.0 and x < cx - 6 and y < cy - 12 * K:
                    col, a = (255, 255, 255), 175
                dome.putpixel((x, y), col + (a,))
            elif v <= 1.03:
                dome.putpixel((x, y), (232, 248, 255, 225))
            elif v <= 1.06:
                dome.putpixel((x, y), OUTLINE + (200,))
    im.alpha_composite(dome)
    return Composite(im)
