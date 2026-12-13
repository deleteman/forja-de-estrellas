"""Lienzo para edificios en detalle: la forma se describe en coordenadas de diseño (las de los
sprites pequeños) y se pinta a K veces la resolución; las texturas trabajan en píxeles finos."""
import math
from PIL import Image

K = 3
OUTLINE = (42, 28, 30)


def hexc(s):
    if isinstance(s, tuple):
        return s[:3]
    s = s.lstrip("#")
    return tuple(int(s[i: i + 2], 16) for i in (0, 2, 4))


def hsh(x, y, seed=0):
    n = (x * 374761393 + y * 668265263 + seed * 2147483647) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def mix(a, b, t):
    a, b = hexc(a), hexc(b)
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


class H:
    def __init__(self, wd, hd, k=K):
        self.k = k
        self.w, self.h = wd * k, hd * k
        self.p = {}
        self.pad = 0   # margen añadido por el contorno grueso (desplaza todo lo pintado después)

    # --- píxeles finos
    def set(self, x, y, c):
        x, y = int(x), int(y)
        if 0 <= x < self.w and 0 <= y < self.h:
            self.p[(x, y)] = hexc(c) if not isinstance(c, tuple) else c[:3]

    def get(self, x, y):
        return self.p.get((int(x), int(y)))

    def has(self, x, y):
        return (int(x), int(y)) in self.p

    def box(self, x0, y0, x1, y1, c):
        """Rectángulo en píxeles finos, inclusivo."""
        for y in range(int(y0), int(y1) + 1):
            for x in range(int(x0), int(x1) + 1):
                self.set(x, y, c(x, y) if callable(c) else c)

    def line(self, x0, y0, x1, y1, c):
        n = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(int(n) + 1):
            self.set(round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n), c)

    # --- coordenadas de diseño
    def rect(self, x0, y0, x1, y1, c):
        """Rectángulo en diseño (inclusivo, como en los sprites pequeños)."""
        k = self.k
        self.box(round(x0 * k), round(y0 * k), round((x1 + 1) * k) - 1, round((y1 + 1) * k) - 1, c)

    def fill(self, inside, c):
        for y in range(self.h):
            for x in range(self.w):
                if inside((x + 0.5) / self.k, (y + 0.5) / self.k):
                    self.set(x, y, c(x, y) if callable(c) else c)

    def region(self, inside):
        k = self.k
        return [(x, y) for y in range(self.h) for x in range(self.w) if inside((x + 0.5) / k, (y + 0.5) / k)]

    def outline(self, col=OUTLINE, width=None):
        """Contorno exterior: 1 px en pequeño, 3 px a ×3 (grueso, como WorldBox). Si es de más de
        1 px, el lienzo crece `width` por cada lado para que el borde no se corte."""
        width = width or (3 if self.k >= 3 else 1)
        if width > 1:
            self.p = {(x + width, y + width): c for (x, y), c in self.p.items()}
            self.w += 2 * width
            self.h += 2 * width
            self.pad += width
        for _ in range(width):
            add = [(x, y) for y in range(self.h) for x in range(self.w)
                   if (x, y) not in self.p and any((x + dx, y + dy) in self.p for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
            for xy in add:
                self.p[xy] = col

    def inner_shadow_below(self, pts_top, col, depth=1):
        """Sombra de depth px justo debajo de los píxeles dados (alero, cornisa)."""
        for x, y in pts_top:
            for d in range(1, depth + 1):
                if self.has(x, y + d):
                    self.set(x, y + d, mix(self.get(x, y + d), col, 0.55))

    def image(self):
        im = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        for (x, y), c in self.p.items():
            im.putpixel((x, y), c + (255,))
        return im


def tri(ax, ay, bx, by, cx, cy):
    def f(x, y):
        d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by)
        d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy)
        d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay)
        return not ((d1 < 0 or d2 < 0 or d3 < 0) and (d1 > 0 or d2 > 0 or d3 > 0))
    return f


def ell(cx, cy, rx, ry):
    return lambda x, y: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1


def ramp(cols, t):
    t = max(0.0, min(0.999, t))
    return cols[int(t * len(cols))]


# ---------------------------------------------------------------- texturas (píxeles finos)
def bricks(h, x0, y0, x1, y1, cols, mortar, bw=6, bh=3, seed=1):
    """Ladrillos de bw × bh con junta de 1 px, filas alternas desplazadas, tono por ladrillo."""
    for y in range(y0, y1 + 1):
        row = (y - y0) // (bh + 1)
        for x in range(x0, x1 + 1):
            fy = (y - y0) % (bh + 1)
            off = (bw + 1) // 2 if row % 2 else 0
            fx = (x - x0 + off) % (bw + 1)
            if fy == bh or fx == bw:
                c = mortar
            else:
                bi = (x - x0 + off) // (bw + 1)
                t = hsh(bi, row, seed)
                base = cols[1] if t < 0.6 else cols[0] if t < 0.8 else cols[2]
                if fy == 0:
                    base = mix(base, "#ffffff", 0.15)
                elif fy == bh - 1:
                    base = mix(base, "#000000", 0.12)
                c = base
            h.set(x, y, c)


def stones(h, pts_set, x0, y0, x1, y1, cols, mortar, seed=3):
    """Piedras irregulares: filas de alto 4-5, anchos variados, luz arriba a la izquierda."""
    y = y0
    row = 0
    while y <= y1:
        rh = 4 + (1 if hsh(row, 0, seed) > 0.5 else 0)
        x = x0 - int(hsh(row, 1, seed) * 5)
        k = 0
        while x <= x1:
            sw = 5 + int(hsh(row, k + 2, seed) * 6)
            tone = cols[int(hsh(row, k + 9, seed) * (len(cols) - 1))]
            for yy in range(y, min(y + rh, y1 + 1)):
                for xx in range(x, min(x + sw, x1 + 1)):
                    if xx < x0 or (xx, yy) not in pts_set:
                        continue
                    if yy == y + rh - 1 or xx == x + sw - 1:
                        c = mortar
                    elif yy == y or xx == x:
                        c = mix(tone, "#ffffff", 0.3)
                    elif yy == y + rh - 2 or xx == x + sw - 2:
                        c = mix(tone, "#000000", 0.15)
                    else:
                        c = tone
                    h.set(xx, yy, c)
            x += sw
            k += 1
        y += rh
        row += 1


def planks(h, x0, y0, x1, y1, cols, w=3, seed=5, vertical=True):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            i = ((x - x0) // w) if vertical else ((y - y0) // w)
            f = ((x - x0) % w) if vertical else ((y - y0) % w)
            c = cols[1] if hsh(i, 0, seed) < 0.6 else cols[0]
            if f == w - 1:
                c = cols[2]
            h.set(x, y, c)


def window(h, x0, y0, x1, y1, frame, glass, lit=False, cross=True, sill=None):
    """Ventana con marco, cristal con reflejo y cruz."""
    h.box(x0, y0, x1, y1, frame)
    gx0, gy0, gx1, gy1 = x0 + 1, y0 + 1, x1 - 1, y1 - 1
    for y in range(gy0, gy1 + 1):
        for x in range(gx0, gx1 + 1):
            if lit:
                c = "#ffe08a" if (y - gy0) < (gy1 - gy0) * 0.6 else "#f2b84a"
            else:
                d = (x - gx0) - (y - gy0)
                c = glass[0] if d in (1, 2) else glass[1] if y - gy0 < 2 else glass[2]
            h.set(x, y, c)
    if cross:
        mx, my = (gx0 + gx1) // 2, (gy0 + gy1) // 2
        h.box(mx, gy0, mx, gy1, frame)
        h.box(gx0, my, gx1, my, frame)
    if sill:
        h.box(x0 - 1, y1 + 1, x1 + 1, y1 + 1, sill)


def glass_wall(h, x0, y0, x1, y1, pw, ph, frame, cols, seed=7, lit_share=0.0):
    """Muro cortina: cristales pw × ph con montantes de 1 px y reflejos diagonales."""
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            fx, fy = (x - x0) % (pw + 1), (y - y0) % (ph + 1)
            if fx == pw or fy == ph:
                c = frame
            else:
                pi, pj = (x - x0) // (pw + 1), (y - y0) // (ph + 1)
                if hsh(pi, pj, seed) < lit_share:
                    c = "#ffe08a" if fy < ph - 1 else "#f2b84a"
                else:
                    band = ((x - x0) + (y - y0) * 1) % 23
                    c = cols[0] if band in (0, 1, 2) else cols[0] if band == 6 else cols[1]
                    if fy == 0:
                        c = cols[3]
                    elif (x - x0) > (x1 - x0) * 0.72:
                        c = mix(c, cols[2], 0.6)
            h.set(x, y, c)


def rivets(h, x0, x1, y, step, col):
    for x in range(x0, x1 + 1, step):
        if h.has(x, y):
            h.set(x, y, col)
