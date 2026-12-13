import sys
from PIL import Image


OUTLINE = (42, 28, 30)


def hexc(s):
    s = s.lstrip("#")
    return tuple(int(s[i : i + 2], 16) for i in (0, 2, 4))


class Spr:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.p = {}

    def set(self, x, y, c):
        x, y = int(x), int(y)
        if 0 <= x < self.w and 0 <= y < self.h:
            self.p[(x, y)] = hexc(c) if isinstance(c, str) else c

    def rect(self, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.set(x, y, c(x, y) if callable(c) else c)

    def fill(self, inside, c):
        for y in range(self.h):
            for x in range(self.w):
                if inside(x + 0.5, y + 0.5):
                    self.set(x, y, c(x, y) if callable(c) else c)

    def outline(self, col=OUTLINE, width=1):
        if width > 1:
            # el lienzo crece para que el borde grueso no se corte
            self.p = {(x + width - 1, y + width - 1): c for (x, y), c in self.p.items()}
            self.w += 2 * (width - 1)
            self.h += 2 * (width - 1)
            for _ in range(width - 1):
                self.outline(col)
        add = []
        for y in range(self.h):
            for x in range(self.w):
                if (x, y) in self.p:
                    continue
                if any((x + dx, y + dy) in self.p for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    add.append((x, y))
        for x, y in add:
            self.p[(x, y)] = col

    def image(self):
        im = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        for (x, y), c in self.p.items():
            im.putpixel((x, y), c + (255,))
        return im


def tri_inside(ax, ay, bx, by, cx, cy):
    def f(x, y):
        d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by)
        d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy)
        d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay)
        neg = d1 < 0 or d2 < 0 or d3 < 0
        pos = d1 > 0 or d2 > 0 or d3 > 0
        return not (neg and pos)

    return f


# ---------------------------------------------------------------- choza (tribus)
def choza():
    s = Spr(24, 24)
    straw = ["#f2cf6b", "#dca844", "#b67f2e", "#8a5a22"]
    mud = ["#d39a68", "#b47a4c", "#8e5a37"]
    # pared redonda
    def wall(x, y):
        t = (x - 4) / 15
        c = mud[0] if t < 0.3 else mud[1] if t < 0.75 else mud[2]
        return c

    s.fill(lambda x, y: 4 <= x <= 20 and 14 <= y <= 21 + (1 - ((x - 12) / 8.5) ** 2) * 1.2, wall)
    # puerta doble
    s.rect(10, 17, 14, 22, "#7a4524")
    s.rect(10, 17, 10, 22, "#9a5e31")
    s.rect(12, 17, 12, 22, "#4e2a16")
    s.set(11, 20, "#e8c060"); s.set(13, 20, "#e8c060")
    s.rect(9, 16, 15, 16, "#5a3a24")
    # ventanas
    for wx in (5, 17):
        s.rect(wx, 17, wx + 2, 18, "#3a2b3d")
        s.set(wx, 17, "#ffd76a")
    # techo cónico con alero curvado
    apex = (12, 5)
    s.fill(tri_inside(12, 4.5, 0.5, 14, 23.5, 14), lambda x, y: straw[0] if x < 9 else straw[1] if x < 16 else straw[2])
    # puntas del alero que suben
    for x, y in ((0, 12), (1, 13), (23, 12), (22, 13)):
        s.set(x, y, straw[1] if x < 12 else straw[2])
    # nervios del techo
    for ex in (3, 8, 16, 21):
        for i in range(0, 20):
            t = i / 19
            x = apex[0] + (ex - apex[0]) * t
            y = apex[1] + (13 - apex[1]) * t
            if y > 6:
                s.set(round(x), round(y), straw[3] if x > 12 else straw[2])
    # aros de paja
    for y, w in ((9, 0), (12, 0)):
        for x in range(s.w):
            if (x, y) in s.p and s.p[(x, y)] in (hexc(straw[0]), hexc(straw[1]), hexc(straw[2])):
                if (x + y) % 3 == 0:
                    s.set(x, y, straw[3] if x > 12 else straw[2])
    # borde del alero
    s.rect(1, 14, 22, 14, straw[3])
    s.rect(2, 14, 8, 14, straw[2])
    # chimenea y humo
    s.rect(11, 3, 12, 4, "#6a5a50")
    s.rect(11, 3, 12, 3, "#3a2a22")
    s.outline()
    return s


# ---------------------------------------------------------------- casa de piedra (metales)
def casa():
    s = Spr(24, 24)
    stone = ["#d6d4cf", "#aeaaa3", "#8a857e", "#5f5a55"]
    # muro de piedra
    s.rect(3, 9, 20, 22, stone[1])
    rows = [(10, 12), (13, 15), (16, 18), (19, 22)]
    for i, (y0, y1) in enumerate(rows):
        joints = [3, 8, 13, 18, 21] if i % 2 == 0 else [3, 6, 11, 16, 21]
        for j in range(len(joints) - 1):
            x0, x1 = joints[j], joints[j + 1] - 1
            s.rect(x0, y0, x1, y1, stone[1])
            s.rect(x0, y0, x1, y0, stone[0])
            s.rect(x0, y0, x0, y1, stone[0])
            s.rect(x1, y0 + 1, x1, y1, stone[2])
        s.rect(3, y1 + 1 if y1 < 22 else 22, 20, y1 + 1 if y1 < 22 else 22, stone[3]) if y1 < 22 else None
    s.rect(18, 9, 20, 22, lambda x, y: stone[2] if s.p.get((x, y)) in (hexc(stone[0]), hexc(stone[1])) else stone[3])
    # puerta doble con marco
    s.rect(9, 14, 14, 22, stone[0])
    s.rect(10, 15, 13, 22, "#7a4524")
    s.rect(10, 15, 10, 22, "#9a5e31")
    s.rect(11, 15, 12, 22, "#6a3a1e")
    s.rect(12, 15, 12, 22, "#4e2a16")
    s.set(11, 19, "#e8c060"); s.set(12, 19, "#e8c060")
    # techo: caja central y alas, borde de abajo en arco
    red = ["#e0694a", "#c0452f", "#93301f", "#6c2317"]
    def wings(x, y):
        if 8.5 <= x <= 15.5:
            return 0.5 <= y <= 8.5 - 0 * x
        d = (8.5 - x) if x < 8.5 else (x - 15.5)  # 0..8 hacia fuera
        top = 1 + d * 0.5
        bottom = 8.5 + 4.5 * (d / 8) ** 0.7
        return 0.5 <= x <= 23.5 and top <= y <= bottom

    def wing_col(x, y):
        if 9 <= x <= 15:
            return red[0] if x < 11 else red[1] if x < 14 else red[2]
        if x < 12:
            return red[0] if x % 2 == 0 else red[1]
        return red[2] if x % 2 == 0 else red[3]

    s.fill(wings, wing_col)
    # caja de arriba: cara y aristas
    s.rect(9, 1, 9, 8, red[1])
    s.rect(15, 1, 15, 8, red[3])
    s.rect(10, 1, 14, 1, "#f08a68")
    # alero
    for x in range(s.w):
        ys = [y for y in range(s.h) if s.p.get((x, y)) in [hexc(c) for c in red]]
        if ys:
            s.set(x, max(ys), red[3])
    s.outline()
    return s


# ---------------------------------------------------------------- salón (metales, casa grande)
def salon():
    s = Spr(34, 26)
    slate = ["#7d9cc0", "#5b7aa0", "#435d80", "#2f4360"]
    plaster = ["#f6e9c8", "#e4d2a6", "#c6ae80"]
    wood = ["#a8693a", "#7e4a26", "#55301a"]
    # muro
    s.rect(3, 14, 30, 24, lambda x, y: plaster[0] if x < 10 else plaster[1] if x < 26 else plaster[2])
    # ventanas en arco
    for wx in (6, 25):
        s.rect(wx, 16, wx + 2, 19, "#33304a")
        s.set(wx, 16, plaster[1]); s.set(wx + 2, 16, plaster[1])
        s.set(wx + 1, 17, "#ffd76a"); s.set(wx, 18, "#5a5677")
    # dintel y puerta doble
    s.rect(12, 16, 21, 17, wood[1])
    s.rect(12, 16, 21, 16, wood[0])
    s.rect(14, 18, 19, 24, wood[1])
    s.rect(14, 18, 14, 24, wood[0])
    s.rect(16, 18, 17, 24, wood[2])
    s.set(15, 21, "#e8c060"); s.set(18, 21, "#e8c060")
    s.rect(13, 18, 13, 24, plaster[2]); s.rect(20, 18, 20, 24, plaster[2])
    # barandas del porche
    for x0, x1 in ((2, 11), (22, 31)):
        s.rect(x0, 20, x1, 20, wood[0])
        s.rect(x0, 21, x1, 21, wood[2])
        s.rect(x0, 24, x1, 24, wood[1])
        for x in range(x0, x1 + 1, 2):
            s.rect(x, 22, x, 23, wood[1])
    # techo a cuatro aguas
    def roof(x, y):
        if not (2 <= y <= 12.5):
            return False
        t = (y - 2) / 10.5
        left = 11 - 10.5 * t
        right = 23 + 10.5 * t
        return left <= x <= right

    def roof_col(x, y):
        t = (y - 2) / 10.5
        left = 11 - 10.5 * t
        right = 23 + 10.5 * t
        if x < 11 + (left - 11) * 0 and False:
            pass
        if x < 11 - (11 - left) * 0.0 and x < 11:
            c = slate[0]
        elif x > 23:
            c = slate[2]
        else:
            c = slate[1]
        if 11 <= x <= 23 and (x - 11) % 3 == 0:
            c = slate[2]
        if x < 11 and round(x - left) % 3 == 1:
            c = slate[1]
        if x > 23 and round(right - x) % 3 == 1:
            c = slate[3]
        return c

    s.fill(roof, roof_col)
    # frontón con ventana en arco
    s.fill(tri_inside(17, 5, 7, 13, 27, 13), lambda x, y: plaster[0] if x < 17 else plaster[1])
    s.fill(lambda x, y: (x - 17) ** 2 + (y - 13) ** 2 <= 14 and y <= 12, "#c6ae80")
    s.fill(lambda x, y: (x - 17) ** 2 + (y - 13) ** 2 <= 7 and y <= 12, "#33304a")
    s.set(16, 11, "#ffd76a"); s.set(17, 10, "#5a5677")
    # cornisa
    s.rect(1, 13, 32, 13, wood[1])
    s.rect(1, 13, 12, 13, wood[0])
    # chimenea de barril
    s.rect(25, 1, 28, 6, lambda x, y: wood[0] if x == 25 else wood[1] if x < 28 else wood[2])
    s.rect(25, 1, 28, 1, "#3a2a22")
    s.rect(26, 0, 27, 0, "#3a2a22")
    s.rect(25, 4, 28, 4, "#8f8a84")
    s.outline()
    return s
