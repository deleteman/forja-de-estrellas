import sys
from PIL import Image
from draw import Spr, tri_inside
from modern import GLASS


HULL = ["#f4f6fa", "#d4dbe4", "#a9b3c0", "#7c8796"]
ACCENT = ["#b8a4ff", "#8a6ae8"]  # luces violetas
METAL = ["#c9ccd2", "#8b9099"]


def shade(t):
    return HULL[0] if t < 0.22 else HULL[1] if t < 0.62 else HULL[2] if t < 0.88 else HULL[3]


def glass_window(s, x0, y0, x1, y1):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            c = GLASS[3]
            if y == y0:
                c = GLASS[4]
            elif (x - x0) - (y - y0) in (0, 1) or (x - x0) - (y - y0) == 4:
                c = GLASS[1]
            s.set(x, y, c)


def line(s, x0, y0, x1, y1, c):
    n = max(abs(x1 - x0), abs(y1 - y0))
    for i in range(n + 1):
        s.set(round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n), c)


# ---------------------------------------------------------------- Interestelar: aguja con disco
def aguja():
    s = Spr(32, 52)
    cx, top, bot = 15.5, 18, 50
    # torre que se abre hacia la base
    def hw(y):
        return 2.6 + 10.5 * ((y - top) / (bot - top)) ** 2.4

    s.fill(lambda x, y: top <= y <= bot + 0.5 and abs(x - cx) <= hw(y),
           lambda x, y: shade((x + 0.5 - (cx - hw(y + 0.5))) / (2 * hw(y + 0.5))))
    # ventanas en columna y puerta de cristal
    for y0, y1 in ((21, 23), (26, 30), (33, 37), (40, 42)):
        glass_window(s, 14, y0, 16, y1)
    glass_window(s, 12, 44, 18, 50)
    s.rect(15, 45, 15, 50, HULL[3])
    # disco
    s.fill(lambda x, y: ((x - cx) / 15) ** 2 + ((y - 15) / 3.2) ** 2 <= 1,
           lambda x, y: HULL[0] if y < 15 else HULL[1])
    s.rect(1, 16, 30, 17, HULL[2])
    s.fill(lambda x, y: ((x - cx) / 14.5) ** 2 + ((y - 16.8) / 2.4) ** 2 <= 1 and y > 17, HULL[3])
    for lx in range(3, 30, 4):
        s.set(lx, 17, ACCENT[0])
    # cono
    s.fill(tri_inside(cx, 0.5, cx - 6.5, 15, cx + 6.5, 15),
           lambda x, y: HULL[0] if x < cx - 1.5 else HULL[1] if x < cx + 2 else HULL[2])
    s.set(15, 1, ACCENT[0])
    s.rect(10, 14, 21, 14, HULL[2])
    s.outline()
    return s


# ---------------------------------------------------------------- Interestelar: cilindro con esfera
def cilindro():
    s = Spr(26, 50)
    x0, x1, ytop, ybot = 4, 19, 20, 48
    w = x1 - x0
    # cuerpo
    s.fill(lambda x, y: x0 <= x <= x1 + 1 and ytop <= y <= ybot + 0.5 + 0.8 * (1 - ((x - (x0 + x1 + 1) / 2) / (w / 2 + 1)) ** 2),
           lambda x, y: shade((x - x0) / w))
    # tapa de arriba
    s.fill(lambda x, y: ((x - 12) / 8.2) ** 2 + ((y - 20) / 2.2) ** 2 <= 1, lambda x, y: HULL[0] if y < 20 else HULL[1])
    s.fill(lambda x, y: ((x - 12) / 3.2) ** 2 + ((y - 19.8) / 1.2) ** 2 <= 1, HULL[3])
    # franjas de ventanas
    for y0 in (24, 31):
        glass_window(s, 6, y0, 17, y0 + 3)
    # muescas de los lados
    for nx in (4, 18):
        s.rect(nx, 37, nx + 1, 39, HULL[3])
        s.rect(nx, 38, nx + 1, 39, "#4a5260")
    s.rect(4, 36, 19, 36, ACCENT[1])
    # puerta doble de cristal
    glass_window(s, 8, 42, 15, 48)
    s.rect(11, 42, 12, 48, HULL[2])
    # cuello y esfera
    s.rect(10, 13, 13, 19, lambda x, y: HULL[1] if x < 12 else HULL[2])
    s.fill(lambda x, y: (x - 12) ** 2 + (y - 8.5) ** 2 <= 28,
           lambda x, y: HULL[0] if (x - 10) ** 2 + (y - 6) ** 2 <= 6 else HULL[1] if x + y < 22 else HULL[2])
    s.set(13, 8, ACCENT[0]); s.set(9, 9, ACCENT[0])
    s.outline()
    # antenas con travesaños
    for (ax0, ay0, ax1, ay1, bars) in ((8, 4, 4, 0, ((6, 2),)), (16, 4, 20, 0, ((18, 2), (19, 1))), (17, 10, 22, 13, ((19, 11), (21, 12)))):
        line(s, ax0, ay0, ax1, ay1, "#4a5260")
        for bx, by in bars:
            dx, dy = ax1 - ax0, ay1 - ay0
            px, py = (1, 1) if dx * dy < 0 else (1, -1)
            s.set(bx + px, by + py, "#6f7888")
            s.set(bx - px, by - py, "#6f7888")
        s.set(ax1, ay1, ACCENT[0])
    return s
