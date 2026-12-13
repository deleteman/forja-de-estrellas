"""Objetos del terreno a color (sustituyen a los tiles de Kenney de data/tileset.json `names`): un
dibujo por nombre, como mucho de 48 × 48 (una casilla), con la base en la última fila. Estilo de
art/edificios/: contorno #2a1c1e, luz arriba a la izquierda, zonas planas de 2-3 tonos y texturas
con forma (matas de hojas, caras de roca, tablas). Colores de data/palette.json (Endesga 32).
Un objeto nuevo = una función y una entrada en OBJETOS."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from draw import Spr, tri_inside  # noqa: E402
from terreno_lib import color, rng  # noqa: E402

C = color
LEAF = [C("yellow"), C("green"), C("forest"), C("pine")]
LEAF_DARK = [C("green"), C("forest"), C("pine"), C("deep_teal")]
BARK = [C("clay"), C("brown"), C("dark_brown")]
STONE = [C("silver"), C("grey_blue"), C("slate"), C("dusk")]
SAND = [C("sand"), C("tan"), C("clay")]


def lit(dx, dy, r, ramp, hi=-0.45, lo=0.35):
    """Tono de un punto de un bulto redondo con la luz arriba a la izquierda."""
    t = (dx + dy) / (r * 1.4)
    if t < hi:
        return ramp[0]
    if t > lo:
        return ramp[2]
    return ramp[1]


def clump(s, cx, cy, r, ramp, squash=1.0):
    """Una mata de hojas redonda (o una piedra), con su borde de abajo a la derecha oscuro para que
    se separe de la de detrás."""
    def inside(x, y):
        return ((x - cx) / r) ** 2 + ((y - cy) / (r * squash)) ** 2 <= 1
    s.fill(inside, lambda x, y: lit(x + 0.5 - cx, (y + 0.5 - cy) / squash, r, ramp))
    for y in range(int(cy - r * squash) - 1, int(cy + r * squash) + 2):
        for x in range(int(cx - r) - 1, int(cx + r) + 2):
            if inside(x + 0.5, y + 0.5) and not inside(x + 1.5, y + 1.5) and x - cx + y - cy > 0:
                s.set(x, y, ramp[-1])


def canopy(s, cx, cy, r, ramp, n=5, seed=0):
    """Copa de árbol: varias matas de atrás adelante (de arriba abajo)."""
    rnd = rng("copa", seed)
    parts = [(cx + rnd.uniform(-r * 0.45, r * 0.45), cy + rnd.uniform(-r * 0.5, r * 0.2), r * rnd.uniform(0.5, 0.65))
             for _ in range(n)]
    parts.sort(key=lambda p: p[1])
    for x, y, rr in parts:
        clump(s, x, y, rr, ramp)
    # alguna hoja clara suelta (dos texeles) arriba a la izquierda de cada mata
    for x, y, rr in parts:
        s.set(round(x - rr * 0.35), round(y - rr * 0.45), ramp[0])
        s.set(round(x - rr * 0.35) + 1, round(y - rr * 0.45), ramp[0])


def trunk(s, x, y0, y1, w=3):
    for y in range(y0, y1 + 1):
        for i in range(w):
            s.set(x + i, y, BARK[0] if i == 0 else BARK[2] if i == w - 1 else BARK[1])


# ---------------------------------------------------------------- vegetación
def tree_1():
    """Árbol de copa redonda."""
    s = Spr(28, 34)
    trunk(s, 12, 22, 33, 4)
    s.set(11, 33, BARK[1]); s.set(16, 33, BARK[2])
    canopy(s, 14, 13, 12, [LEAF[1], LEAF[2], LEAF[3], LEAF[3]], n=6, seed=1)
    s.outline()
    return s


def tree_2():
    """Dos árboles juntos, uno detrás más oscuro."""
    s = Spr(36, 34)
    trunk(s, 24, 20, 30, 3)
    canopy(s, 25, 12, 9, LEAF_DARK, n=4, seed=2)
    trunk(s, 10, 22, 33, 3)
    canopy(s, 11, 15, 10, [LEAF[1], LEAF[2], LEAF[3]], n=5, seed=3)
    s.outline()
    return s


def tree_3():
    """Árbol alto de copa ovalada (álamo)."""
    s = Spr(20, 40)
    trunk(s, 8, 30, 39, 3)
    rnd = rng("alamo")
    for k in range(6):
        y = 6 + k * 4.2
        r = 5.5 + math.sin(k / 5 * math.pi) * 2.5
        clump(s, 10 + rnd.uniform(-1, 1), y, r, [LEAF[1], LEAF[2], LEAF[3]])
    s.outline()
    return s


def pine(s, cx, base, h, w, ramp):
    """Pino de tres pisos: triángulos con la cara izquierda clara."""
    trunk(s, cx - 1, base - 3, base, 3)
    for k in range(3):
        top = base - 3 - h + k * h * 0.28
        bot = top + h * 0.45
        half = w * (0.55 + k * 0.22)
        s.fill(tri_inside(cx, top, cx - half, bot, cx + half, bot),
               lambda x, y: ramp[0] if x < cx - 1 else ramp[1] if x < cx + 2 else ramp[2])
        for x in range(int(cx - half) + 1, int(cx + half)):
            s.set(x, int(bot), ramp[3])


def pines():
    """Tres pinos de distinto alto."""
    s = Spr(40, 42)
    ramp = [C("forest"), C("pine"), C("deep_teal"), C("deep_teal")]
    pine(s, 30, 36, 26, 8, ramp)
    pine(s, 10, 38, 28, 8, ramp)
    pine(s, 20, 41, 34, 10, [C("green"), C("forest"), C("pine"), C("deep_teal")])
    s.outline()
    return s


def bush():
    s = Spr(22, 14)
    for x, y, r in ((7, 8, 6), (15, 7, 6), (11, 9, 6)):
        clump(s, x, y, r, [LEAF[1], LEAF[2], LEAF[3]], squash=0.8)
    for x, y in ((6, 5), (14, 4)):
        s.set(x, y, C("red")); s.set(x + 1, y, C("crimson"))   # bayas
    s.outline()
    return s


def dead_tree():
    s = Spr(26, 34)
    trunk(s, 11, 14, 33, 3)
    s.set(10, 33, BARK[1]); s.set(14, 33, BARK[2])
    for (x0, y0, x1, y1) in ((12, 16, 4, 6), (13, 14, 21, 4), (6, 9, 4, 3), (18, 8, 23, 6), (12, 20, 19, 15)):
        n = max(abs(x1 - x0), abs(y1 - y0))
        for i in range(n + 1):
            x = round(x0 + (x1 - x0) * i / n)
            y = round(y0 + (y1 - y0) * i / n)
            s.set(x, y, BARK[1])
            s.set(x, y + 1, BARK[2])
    s.outline()
    return s


def cactus():
    """Saguaro con dos brazos y estrías."""
    s = Spr(24, 36)
    g = [C("green"), C("forest"), C("pine")]

    def column(x0, y0, y1, w):
        for y in range(y0, y1 + 1):
            for i in range(w):
                c = g[0] if i == 0 else g[2] if i == w - 1 else g[1]
                if i == w // 2 and y % 3 == 0:
                    c = g[2]   # espina en la estría
                s.set(x0 + i, y, c)
        s.set(x0, y0, g[1]); s.set(x0 + w - 1, y0, g[2])   # punta redondeada
    column(9, 2, 35, 6)
    column(2, 10, 20, 4)
    for x in range(2, 10):
        for y in range(19, 22):
            s.set(x, y, g[1] if y < 21 else g[2])
    column(18, 6, 17, 4)
    for x in range(14, 22):
        for y in range(16, 19):
            s.set(x, y, g[1] if y < 18 else g[2])
    s.set(11, 1, C("pink")); s.set(12, 1, C("orchid"))   # flor
    s.outline()
    return s


def cactus_small():
    """Chumbera: palas ovaladas con una flor."""
    s = Spr(22, 20)
    g = [C("green"), C("forest"), C("pine")]
    for x, y, rx, ry in ((7, 13, 5, 6), (15, 12, 4, 5), (11, 6, 4, 5)):
        clump(s, x, y, rx, g, squash=ry / rx)
    for x, y in ((6, 11), (9, 15), (15, 10), (11, 5)):
        s.set(x, y, C("sand"))   # areolas
    s.set(11, 1, C("red")); s.set(12, 1, C("amber")); s.set(11, 2, C("crimson"))
    s.outline()
    return s


def wheat():
    """Campo de trigo: surcos de espigas sobre tierra."""
    s = Spr(44, 30)
    for y in range(10, 30):
        for x in range(0, 44):
            if (y - 10) % 5 == 4:
                s.set(x, y, BARK[1])
    for row in range(4):
        y = 10 + row * 5
        for x in range(1, 43, 3):
            off = (x + row) % 2
            for k in range(4):
                s.set(x + (1 if k == 0 and off else 0), y - k, C("amber") if k < 2 else C("yellow"))
            s.set(x + 1, y - 3, C("tan"))
    s.outline()
    return s


# ---------------------------------------------------------------- roca
def boulder(s, cx, cy, rx, ry, ramp=STONE, crack=True):
    clump(s, cx, cy, rx, ramp, squash=ry / rx)
    if crack:
        for i in range(3):
            s.set(round(cx + rx * 0.2) + (i % 2), round(cy - ry * 0.3) + i, ramp[2])


def rock():
    s = Spr(28, 20)
    boulder(s, 17, 11, 10, 8)
    boulder(s, 8, 14, 7, 5)
    s.outline()
    return s


def rock_small():
    s = Spr(14, 10)
    boulder(s, 7, 5, 6, 4, crack=False)
    s.outline()
    return s


def mountain_shape(s, snow):
    """Montaña de dos picos: cara izquierda con luz, derecha en sombra, vetas que bajan."""
    peaks = [(17, 3, 2, 44), (32, 12, 20, 47)]
    for px, py, x0, x1 in peaks[::-1]:
        s.fill(tri_inside(px, py, x0 - 1, 44, x1 + 1, 44),
               lambda x, y, px=px: STONE[1] if x < px else STONE[2] if x < px + 6 else STONE[3])
    for px, py, x0, x1 in peaks:
        for k in range(1, 4):   # vetas
            x = px - k * 3
            for i in range(10):
                s.set(x - i * 0.3, py + 6 + k * 4 + i, STONE[2])
        if snow:
            s.fill(tri_inside(px, py, px - 8, py + 11, px + 8, py + 11),
                   lambda x, y, px=px, py=py: (C("white") if x < px else C("silver"))
                   if not (y > py + 8 and int(x) % 3 == 0) else STONE[1])
        else:
            s.fill(tri_inside(px, py, px - 3, py + 5, px + 3, py + 5),
                   lambda x, y, px=px: STONE[0] if x < px else STONE[1])


def mountain():
    s = Spr(48, 46)
    mountain_shape(s, False)
    s.outline()
    return s


def mountain_snow():
    s = Spr(48, 46)
    mountain_shape(s, True)
    s.outline()
    return s


def crystal():
    """Racimo de cristales: prismas en punta con una cara clara y otra oscura."""
    s = Spr(26, 30)
    ramp = [C("white"), C("cyan"), C("blue"), C("navy")]
    for cx, top, w, h in ((8, 9, 4, 18), (17, 4, 5, 24), (12, 1, 4, 28), (21, 14, 3, 14)):
        bot = top + h
        for y in range(top, bot + 1):
            hw = w if y > top + w else (y - top)
            for x in range(cx - hw, cx + hw + 1):
                c = ramp[1] if x < cx else ramp[2] if x > cx else ramp[0]
                if y > bot - 2:
                    c = ramp[3]
                s.set(x, y, c)
    s.outline()
    return s


# ---------------------------------------------------------------- lo que dejan la vida y los golpes
def dock():
    """Muelle: tablas sobre postes."""
    s = Spr(44, 16)
    for x in range(1, 43):
        for y in range(2, 9):
            c = BARK[0] if y == 2 else BARK[1]
            if x % 6 == 0:
                c = BARK[2]   # junta entre tablas
            s.set(x, y, c)
    for x in range(1, 43):
        s.set(x, 9, BARK[2])
    for x in (3, 14, 25, 36):
        for y in range(10, 16):
            s.set(x, y, BARK[1]); s.set(x + 1, y, BARK[2])
    s.outline()
    return s


def boat():
    """Barca con vela."""
    s = Spr(28, 30)
    s.fill(tri_inside(14, 2, 5, 20, 14, 20), lambda x, y: C("white"))
    s.fill(tri_inside(15, 5, 15, 20, 23, 20), lambda x, y: C("silver"))
    for y in range(2, 22):
        s.set(14, y, BARK[2])
    for y in range(21, 27):
        half = 13 - (y - 21) * 1.4
        for x in range(round(14 - half), round(14 + half) + 1):
            s.set(x, y, BARK[0] if y == 21 else BARK[1] if x < 18 else BARK[2])
    for x in range(4, 25):
        s.set(x, 22, C("red")) if 2 < x < 26 else None
    s.outline()
    return s


def wall(s, x0, x1, y0, y1, broken):
    """Muro de piedra en hiladas, roto por arriba."""
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if y < y0 + broken(x - x0):
                continue
            row = (y - y0) // 3
            joint = (x + (row % 2) * 3) % 6 == 0 or (y - y0) % 3 == 2
            c = STONE[3] if joint else STONE[1] if x < x1 - 1 else STONE[2]
            s.set(x, y, c)


def ruin_1():
    s = Spr(36, 26)
    wall(s, 2, 22, 6, 24, lambda i: [0, 0, 1, 3, 3, 5, 8, 8, 6, 9, 11, 11, 12, 10, 13, 15, 15, 16, 17, 18, 18][i])
    wall(s, 26, 33, 14, 24, lambda i: [2, 0, 0, 1, 3, 2, 4, 5][i])
    for x, y in ((4, 6), (5, 6), (12, 13), (27, 15)):
        s.set(x, y, C("green")); s.set(x + 1, y + 1, C("forest"))   # musgo
    boulder(s, 24, 23, 3, 2, crack=False)
    s.outline()
    return s


def ruin_2():
    """Portal en ruinas: muro de bloques con un arco abierto, roto por arriba, y bloques caídos."""
    s = Spr(40, 32)
    top = [9, 7, 6, 6, 5, 5, 4, 4, 4, 3, 3, 3, 3, 4, 4, 5, 7, 9, 9, 10, 12, 13, 15, 16, 18, 21, 23]
    wall(s, 2, 28, 3, 30, lambda i: top[i] - 3)
    # el hueco del portal: arco de medio punto y jambas
    cx, cy, r = 15, 17, 5.5
    s.fill(lambda x, y: (y >= cy and abs(x - cx) <= r) or math.hypot(x - cx, y - cy) <= r,
           lambda x, y: C("dark_brown") if x < cx + 2 else C("night"))
    # dovelas del arco: un anillo de piedras claras alrededor del hueco
    for k in range(9):
        a = math.pi * (k / 8)
        for d in (r + 0.8, r + 1.8):
            x, y = cx - math.cos(a) * d, cy - math.sin(a) * d
            if (round(x), round(y)) in s.p:
                s.set(x, y, STONE[0] if k % 2 == 0 else STONE[1])
    for x, y in ((5, 6), (6, 6), (13, 2), (27, 20)):
        s.set(x, y, C("green")); s.set(x + 1, y + 1, C("forest"))   # musgo
    boulder(s, 33, 28, 3, 2.2, crack=False)
    boulder(s, 37, 29, 2, 1.6, crack=False)
    s.outline()
    return s


def crater():
    """Cráter de impacto: hoyo con borde levantado y rocas sueltas."""
    s = Spr(44, 26)
    rim = [C("clay"), C("brown"), C("dark_brown")]
    s.fill(lambda x, y: ((x - 22) / 21) ** 2 + ((y - 13) / 12) ** 2 <= 1,
           lambda x, y: lit(x - 22, (y - 13) * 1.75, 21, rim))
    s.fill(lambda x, y: ((x - 22) / 15) ** 2 + ((y - 14) / 8) ** 2 <= 1,
           lambda x, y: rim[2] if (x - 22) + (y - 14) * 1.9 < 4 else C("brown"))
    s.fill(lambda x, y: ((x - 23) / 7) ** 2 + ((y - 16) / 3.5) ** 2 <= 1, lambda x, y: C("dark_brown"))
    for x, y in ((3, 18), (39, 8), (40, 18)):
        boulder(s, x, y, 2.5, 2, ramp=rim, crack=False)
    s.outline()
    return s


def volcano():
    """Volcán: cono con estratos, cráter con lava y una colada que baja."""
    s = Spr(48, 40)
    side = [C("rust"), C("brown"), C("dark_brown")]
    s.fill(tri_inside(24, 2, -4, 40, 52, 40), lambda x, y: side[0] if x < 20 else side[1] if x < 30 else side[2])
    for y in range(12, 40, 6):   # estratos
        for x in range(48):
            if (x, y) in s.p and (x + y) % 9 < 5:
                s.set(x, y, side[2] if x > 24 else side[1])
    s.fill(lambda x, y: ((x - 24) / 8) ** 2 + ((y - 9) / 3) ** 2 <= 1, lambda x, y: C("dark_brown"))
    s.fill(lambda x, y: ((x - 24) / 6) ** 2 + ((y - 9.5) / 2) ** 2 <= 1,
           lambda x, y: C("yellow") if x < 23 else C("amber"))
    for i in range(26):   # colada
        x = 27 + math.sin(i * 0.35) * 2 + i * 0.25
        y = 11 + i
        s.set(x, y, C("orange")); s.set(x + 1, y, C("red") if i > 14 else C("amber"))
    s.outline()
    return s


# Nombre de data/tileset.json → dibujo.
OBJETOS = [
    ("tree_1", tree_1), ("tree_2", tree_2), ("tree_3", tree_3), ("pines", pines), ("bush", bush),
    ("dead_tree", dead_tree), ("cactus", cactus), ("cactus_small", cactus_small), ("wheat", wheat),
    ("rock", rock), ("rock_small", rock_small), ("mountain", mountain), ("mountain_snow", mountain_snow),
    ("crystal", crystal), ("dock", dock), ("boat", boat), ("ruin_1", ruin_1), ("ruin_2", ruin_2),
    ("crater", crater), ("volcano", volcano),
]
