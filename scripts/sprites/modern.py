import sys
from PIL import Image
from draw import Spr, hexc, OUTLINE, tri_inside


CONCRETE = ["#e4e2dc", "#c2beb6", "#9a958d", "#6f6a64"]
GLASS = ["#bfe8f7", "#7cc6e6", "#4f9cc8", "#356f9a", "#24476a"]
DOOR = ["#5a6b7a", "#3b4652"]
LIT = "#ffd76a"


def box(s, x, y, w, h, d, front, side, top):
    """Caja en perspectiva oblicua: cara frontal, lateral derecha que sube 1 px por columna, techo."""
    s.rect(x, y, x + w - 1, y + h - 1, front)
    for i in range(d):
        cx = x + w + i
        s.rect(cx, y - (i + 1), cx, y + h - 1 - (i + 1), side)
    for k in range(1, d + 1):
        s.rect(x + k, y - k, x + w - 1 + k, y - k, top)


def glass_grid(s, x0, y0, x1, y1, pw, ph, frame, shade=0):
    """Cristales de pw × ph con marcos; un reflejo diagonal más claro."""
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            fx, fy = (x - x0) % (pw + 1), (y - y0) % (ph + 1)
            if fx == pw or fy == ph:
                c = frame
            else:
                diag = (x - x0) + (y - y0)
                c = GLASS[1 + shade]
                if (diag % 11) in (0, 1):
                    c = GLASS[0 + shade]
                elif fy == 0:
                    c = GLASS[min(4, 1 + shade)]
                elif (x - x0) > (x1 - x0) * 0.7:
                    c = GLASS[min(4, 2 + shade)]
            s.set(x, y, c)


# ---------------------------------------------------------------- Industrial: edificio de vidrio
def vidrio():
    s = Spr(34, 26)
    x, y, w, h, d = 1, 6, 27, 19, 4
    box(s, x, y, w, h, d, CONCRETE[1], CONCRETE[2], CONCRETE[0])
    # cornisa del techo
    s.rect(x, y, x + w - 1, y, CONCRETE[0])
    s.rect(x + 1, y - 2, x + w - 2 + 2, y - 2, CONCRETE[1])
    # fachada de vidrio
    glass_grid(s, x + 2, y + 2, x + w - 3, y + 11, 4, 2, CONCRETE[3])
    # zócalo con tres puertas
    s.rect(x + 1, y + 13, x + w - 2, y + h - 1, CONCRETE[1])
    s.rect(x + 1, y + 13, x + w - 2, y + 13, CONCRETE[0])
    for dx in (3, 11, 20):
        s.rect(x + dx, y + 14, x + dx + 3, y + h - 1, DOOR[0])
        s.rect(x + dx, y + 14, x + dx + 3, y + 14, CONCRETE[3])
        s.rect(x + dx + 1, y + 15, x + dx + 2, y + h - 1, GLASS[3])
        s.set(x + dx + 1, y + 15, GLASS[1])
    # lateral: ventanales más oscuros
    for i in range(d):
        cx = x + w + i
        for yy in range(y + 2 - (i + 1), y + 11 - (i + 1) + 1):
            if i in (1, 2):
                s.set(cx, yy, GLASS[3] if (yy % 3) else CONCRETE[3])
    s.outline()
    return s


# ---------------------------------------------------------------- Electrónica: torre de pisos con antenas
def torre():
    s = Spr(21, 40)
    x, y, w, h, d = 1, 11, 13, 28, 4
    box(s, x, y, w, h, d, CONCRETE[0], CONCRETE[2], CONCRETE[1])
    s.rect(x + w - 2, y, x + w - 1, y + h - 1, CONCRETE[1])
    s.rect(x, y, x + w - 1, y, CONCRETE[1])
    # ventanas 3 × 5
    lit = {(0, 1), (2, 3), (1, 4)}
    for r in range(5):
        for c in range(3):
            wx, wy = x + 2 + c * 4, y + 3 + r * 4
            s.rect(wx, wy, wx + 1, wy + 1, LIT if (c, r) in lit else GLASS[3])
            if (c, r) not in lit:
                s.set(wx, wy, GLASS[1])
    # ventanas del lateral
    for r in range(5):
        for i in (1, 2):
            s.set(x + w + i, y + 3 + r * 4 - (i + 1), GLASS[4])
            s.set(x + w + i, y + 4 + r * 4 - (i + 1), GLASS[4])
    # puerta doble
    s.rect(x + 4, y + h - 6, x + 8, y + h - 1, CONCRETE[3])
    s.rect(x + 5, y + h - 5, x + 7, y + h - 1, GLASS[3])
    s.rect(x + 6, y + h - 5, x + 6, y + h - 1, CONCRETE[3])
    s.set(x + 5, y + h - 5, GLASS[1])
    # antenas
    metal = ["#c9ccd2", "#8b9099"]
    for ax, top, bars in ((6, 0, (2, 4, 6)), (12, 3, (5, 7))):
        s.rect(ax, top, ax, y - 2, metal[1])
        for b in bars:
            s.rect(ax - 1, b, ax + 1, b, metal[0])
        s.set(ax, top, "#ff5a4a")
    s.outline()
    return s


# ---------------------------------------------------------------- Espacial: torres gemelas con puente
def gemelas():
    s = Spr(38, 42)
    d = 3
    for x in (1, 24):
        y, w, h = 7, 10, 34
        box(s, x, y, w, h, d, CONCRETE[1], CONCRETE[2], CONCRETE[0])
        glass_grid(s, x + 1, y + 1, x + w - 2, y + 22, 3, 2, CONCRETE[2])
        s.rect(x + 1, y + 24, x + w - 2, y + h - 1, CONCRETE[1])
        s.rect(x + 3, y + 27, x + 6, y + h - 1, DOOR[1])
        s.rect(x + 4, y + 28, x + 5, y + h - 1, GLASS[3])
        for i in range(d):
            for yy in range(y + 1 - (i + 1), y + 22 - (i + 1)):
                if i == 1 and yy % 3:
                    s.set(x + w + i, yy, GLASS[3])
    # puente de cristal entre las dos
    bx0, bx1, by = 14, 23, 13
    s.rect(bx0, by, bx1, by, CONCRETE[0])
    s.rect(bx0, by + 1, bx1, by + 3, lambda xx, yy: GLASS[0] if (xx + yy) % 6 == 0 else GLASS[2])
    s.rect(bx0, by + 4, bx1, by + 4, CONCRETE[2])
    s.outline()
    return s


# ---------------------------------------------------------------- Galáctica: ciudad bajo cúpula
def cupula():
    W, H = 66, 38
    inner = Spr(W, H)
    base_y = 30
    # árboles
    def tree(cx, cy):
        inner.fill(lambda x, y: (x - cx) ** 2 + (y - cy) ** 2 <= 5.5, "#2f8a3e")
        inner.fill(lambda x, y: (x - cx + 0.8) ** 2 + (y - cy + 0.8) ** 2 <= 1.5, "#5cbf55")
        inner.set(int(cx), int(cy) + 2, "#6a4428")

    # edificios del fondo
    def tower(x, y, w, h, glass=True):
        box(inner, x, y, w, h, 2, CONCRETE[1], CONCRETE[2], CONCRETE[0])
        if glass:
            glass_grid(inner, x + 1, y + 1, x + w - 2, y + h - 2, 2, 2, CONCRETE[2])

    tower(9, 22, 5, 8)
    tower(15, 14, 9, 16)
    tower(26, 17, 4, 13)
    tower(47, 15, 8, 15)
    # torre de la esfera
    inner.rect(35, 13, 35, base_y - 1, CONCRETE[2])
    inner.rect(34, 18, 34, base_y - 1, CONCRETE[1])
    inner.rect(36, 18, 36, base_y - 1, CONCRETE[3])
    inner.fill(lambda x, y: (x - 35.5) ** 2 + (y - 10) ** 2 <= 13, lambda x, y: GLASS[0] if x < 35 and y < 10 else GLASS[2] if x < 37 else GLASS[3])
    inner.fill(lambda x, y: abs((y - 10) - 0.25 * (x - 35.5)) < 0.6 and (x - 35.5) ** 2 + (y - 10) ** 2 <= 16, "#e8f6ff")
    # aguja triangular
    inner.fill(tri_inside(40, 12, 37.5, base_y, 43.5, base_y), lambda x, y: CONCRETE[0] if x < 40 else CONCRETE[2])
    inner.fill(tri_inside(40.5, 22, 38.5, base_y, 42.5, base_y), "#3b4652")
    # plataforma verde
    inner.fill(lambda x, y: ((x - 33) / 28) ** 2 + ((y - base_y - 1) / 3.2) ** 2 <= 1, lambda x, y: CONCRETE[0] if y < base_y + 1 else CONCRETE[1])
    inner.fill(lambda x, y: ((x - 35) / 9) ** 2 + ((y - base_y - 0.5) / 2) ** 2 <= 1, "#6cbf55")
    for tx, ty in ((19, 32), (23, 32.5), (28, 32), (55, 31.5)):
        tree(tx, ty)
    inner.outline()

    s = Spr(W, H)
    # anillo de metal de la base
    s.fill(lambda x, y: ((x - 33) / 32) ** 2 + ((y - base_y - 2) / 5) ** 2 <= 1, lambda x, y: CONCRETE[1] if y < base_y + 3 else CONCRETE[2] if y < base_y + 5 else CONCRETE[3])
    s.outline()
    im = s.image()
    im.alpha_composite(inner.image())
    # cúpula de cristal: tinte translúcido y brillos
    dome = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    cx, cy, rx, ry = 33, base_y + 1, 31.5, 29
    for y in range(H):
        for x in range(W):
            v = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2
            if y + 0.5 > cy:
                continue
            if v <= 1:
                a = 50 if v < 0.82 else 90
                dome.putpixel((x, y), hexc("#9fe0ff") + (a,))
                # brillo arriba a la izquierda
                hv = ((x + 0.5 - cx + 9) / (rx * 0.75)) ** 2 + ((y + 0.5 - cy + 9) / (ry * 0.75)) ** 2
                if 0.86 <= hv <= 1.0 and x < cx - 2 and y < cy - 12:
                    dome.putpixel((x, y), (255, 255, 255, 170))
            elif v <= 1.09:
                dome.putpixel((x, y), hexc("#e8f8ff") + (220,))
    im.alpha_composite(dome)
    return im
