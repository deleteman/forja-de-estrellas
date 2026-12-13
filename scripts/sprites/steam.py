import sys
from PIL import Image
from draw import Spr
from modern import box, CONCRETE, GLASS, LIT


BRICK = ["#d0704a", "#a8503a", "#7e3a2c", "#5a2a22"]  # luz, base, sombra, junta
COPPER = ["#f0b070", "#d0864a", "#a8602e", "#7a4220"]
BRASS = ["#f2d27a", "#d4a84a", "#a07a2e"]
IRON = ["#8a8e98", "#62666f", "#45484f", "#2f3137"]
PLASTER = ["#e8dcc0", "#cbbd9c", "#a89a7c"]
ROOF = ["#6f8a86", "#56706c", "#3f5553"]


def bricks(s, x0, y0, x1, y1, shade=0):
    for y in range(y0, y1 + 1):
        row = (y - y0) // 2
        for x in range(x0, x1 + 1):
            if (y - y0) % 2 == 1:
                c = BRICK[3]
            elif (x - x0 + (2 if row % 2 else 0)) % 4 == 3:
                c = BRICK[3]
            else:
                c = BRICK[min(2, shade + (0 if (x - x0 + y) % 4 == 0 else 1))]
            s.set(x, y, c)


def hpipe(s, x0, x1, y, th, cols, rings=3):
    """Tubo horizontal de grosor th con anillos cada `rings` px."""
    for x in range(x0, x1 + 1):
        for k in range(th):
            c = cols[0] if k == 0 else cols[1] if k < th - 1 else cols[2]
            if (x - x0) % rings == 0:
                c = cols[2] if k < th - 1 else cols[2]
            s.set(x, y + k, c)


def vpipe(s, x, y0, y1, th, cols, rings=3):
    for y in range(y0, y1 + 1):
        for k in range(th):
            c = cols[0] if k == 0 else cols[1] if k < th - 1 else cols[2]
            if (y - y0) % rings == 0:
                c = cols[2]
            s.set(x + k, y, c)


# ---------------------------------------------------------------- Industrial: caldera
def caldera():
    s = Spr(36, 34)
    # torre de ladrillo con lateral de yeso
    x, y, w, h, d = 14, 10, 9, 23, 7
    box(s, x, y, w, h, d, BRICK[1], PLASTER[1], IRON[2])
    bricks(s, x, y, x + w - 1, y + h - 1)
    for i in range(d):
        cx = x + w + i
        for yy in range(y - (i + 1), y + h - (i + 1)):
            s.set(cx, yy, PLASTER[1] if i < d - 1 else PLASTER[2])
    # ventanas del lateral
    for wy in (4, 13):
        for i in range(1, 6):
            for k in range(5):
                s.set(x + w + i, y + wy - (i + 1) + k, GLASS[1] if k == 0 else IRON[3] if k == 4 else GLASS[3] if i > 2 else GLASS[2])
    # remate del techo y chimenea redonda
    s.rect(x, y - 1, x + w - 1, y - 1, IRON[1])
    s.rect(26, 1, 29, 3, IRON[2])
    s.rect(26, 1, 29, 1, IRON[0])
    s.rect(25, 0, 30, 0, IRON[1])
    # tanque de cobre
    tx0, tx1, ty0, ty1 = 1, 11, 16, 32
    for yy in range(ty0, ty1 + 1):
        for xx in range(tx0, tx1 + 1):
            t = (xx - tx0) / (tx1 - tx0)
            c = COPPER[0] if t < 0.2 else COPPER[1] if t < 0.65 else COPPER[2] if t < 0.9 else COPPER[3]
            s.set(xx, yy, c)
    s.fill(lambda xx, yy: ((xx - 6.5) / 5.5) ** 2 + ((yy - 16) / 2) ** 2 <= 1, lambda xx, yy: COPPER[0] if yy < 16 else COPPER[1])
    for by in (20, 29):
        s.rect(tx0, by, tx1, by, BRASS[2])
    # ventana en cruz
    s.rect(3, 22, 7, 27, IRON[3])
    s.rect(4, 23, 6, 26, LIT)
    s.rect(5, 23, 5, 26, IRON[3]); s.rect(4, 24, 6, 24, IRON[3])
    # tubo de arriba: sube del tanque y entra en la torre
    vpipe(s, 5, 5, 15, 2, IRON)
    hpipe(s, 5, x, 5, 2, IRON)
    # tubo grande de abajo, de latón, con anillos
    hpipe(s, 9, x, 24, 4, BRASS, rings=2)
    s.outline()
    return s


# ---------------------------------------------------------------- Industrial: taller
def taller():
    s = Spr(46, 36)
    y0, y1 = 14, 34
    # cara lateral derecha
    for i in range(4):
        s.rect(41 + i, y0, 41 + i, y1 - i - 1, PLASTER[2])
    # ala izquierda: yeso, ventanas y puerta
    s.rect(2, y0, 13, y1, PLASTER[0])
    s.rect(12, y0, 13, y1, PLASTER[1])
    for r in range(3):
        for c in range(2):
            wx, wy = 4 + c * 4, y0 + 2 + r * 4
            s.rect(wx, wy, wx + 2, wy + 2, GLASS[3])
            s.set(wx, wy, GLASS[1])
    s.rect(4, 28, 10, y1, IRON[2])
    s.rect(5, 29, 9, y1, COPPER[2])
    s.rect(7, 29, 7, y1, IRON[3])
    # centro hundido: hierro con tubos
    s.rect(14, y0, 28, y1, IRON[2])
    s.rect(14, y0, 15, y1, IRON[3])
    vpipe(s, 20, y0, y1, 2, IRON, rings=4)
    s.rect(17, 17, 22, 19, BRASS[1]); s.rect(17, 17, 22, 17, BRASS[0])  # válvula
    s.rect(23, 17, 24, 19, BRASS[2])
    hpipe(s, 15, 27, 21, 4, COPPER, rings=2)
    hpipe(s, 16, 23, 27, 2, BRASS, rings=2)
    vpipe(s, 22, 28, 31, 2, BRASS, rings=2)
    hpipe(s, 22, 26, 31, 2, BRASS, rings=2)
    # ala derecha: ladrillo con ventana de cuadros, letrero y puerta
    bricks(s, 29, y0, 40, y1)
    s.rect(30, y0 + 2, 38, y0 + 7, IRON[3])
    for wy in range(y0 + 3, y0 + 7):
        for wx in range(31, 38):
            s.set(wx, wy, IRON[3] if (wx - 31) % 3 == 2 or (wy - y0) % 3 == 2 else (LIT if wx > 35 and wy < y0 + 5 else GLASS[2]))
    s.rect(30, 23, 39, 25, BRASS[2]); s.rect(31, 24, 38, 24, BRASS[0])
    s.rect(32, 27, 37, y1, IRON[2]); s.rect(33, 28, 36, y1, COPPER[2])
    # techo: losa plana arriba y dos faldones
    def roof(xx, yy):
        if not (3 <= yy <= 13.5):
            return False
        t = (yy - 3) / 10.5
        return 13 - 12 * t <= xx <= 32 + 12 * t

    def roof_col(xx, yy):
        t = (yy - 3) / 10.5
        if 13 <= xx <= 32 and yy <= 8:
            return ROOF[0]
        if xx < 13 + (yy - 3) * 0.0 and xx < 14:
            return ROOF[1]
        if xx > 31:
            return ROOF[2]
        return ROOF[1]

    s.fill(roof, roof_col)
    s.rect(13, 3, 32, 3, "#8fb0aa")
    s.rect(1, 13, 44, 13, BRASS[2])
    for rx in range(4, 44, 5):
        s.set(rx, 12, BRASS[1])
    s.outline()
    return s
