"""Personas altas blancas (raza «tall_white»), en pequeño y en detalle. Lo que las distingue de los
humanos es la forma: más altas (piernas y cuello largos), cráneo alto y estirado con la frente
despejada, hombros estrechos, brazos y dedos largos y finos, ojos grandes en almendra rasgados hacia
fuera, casi sin nariz y boca pequeña; pelo platino largo y liso hasta los hombros.
La ropa de cada etapa usa los colores de sus edificios (altos_blancos.py): mármol blanco con sombra
lila, oro pálido, cristal de hielo lila y, en la tribu, pieles claras."""
import math
from draw import Spr, hexc
from altos_blancos import MARBLE, GOLD, ICE, GLOW, HIDE, DARK

SK_L, SKIN_D, SKIN_DD = "#f4f4f8", "#d6d0e6", "#ab9fc4"   # races.json tall_white skin[0]; sombra y hondos
HAIR, HAIR_D = "#d0d8e8", "#a2a9b5"                          # races.json tall_white hairColors[2]; mechones (× 0,78)
# (en people.json `swap.hair`, HAIR_D va como `light`: el juego guarda su relación con el pelo)
EYE = "#5ab0e0"                                              # races.json tall_white eyeColors[0]
PUPIL, SHINE = "#1c2a48", "#ffffff"
LINE = "#8a84aa"                                             # contorno de dentro del pelo (no cambia)
SUIT = "#4a4462"                                             # pantalón lila oscuro


def ell(cx, cy, rx, ry):
    return lambda x, y: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1


class Tall:
    """Lienzo de 24 × 37 (sin contorno): cabeza de y 0 a 16, cuello largo, pies en y 35-36."""

    def __init__(self, oy=0, ox=0, w=24, h=37):
        self.s = Spr(w + ox, h + oy)
        self.oy, self.ox = oy, ox

    def r(self, x0, y0, x1, y1, c):
        self.s.rect(x0 + self.ox, y0 + self.oy, x1 + self.ox, y1 + self.oy, c)

    def p(self, x, y, c):
        self.s.set(x + self.ox, y + self.oy, c)

    def fill(self, f, c):
        ox, oy = self.ox, self.oy
        self.s.fill(lambda x, y: f(x - ox, y - oy), (lambda x, y: c(x - ox, y - oy)) if callable(c) else c)

    @staticmethod
    def head_shape(x, y):
        """Cráneo alto: óvalo estirado hacia arriba que se estrecha hasta una barbilla fina."""
        if y < 9.5:
            return ((x - 12.5) / 4.7) ** 2 + ((y - 9.2) / 8.7) ** 2 <= 1
        t = (y - 9.5) / 7
        if t >= 1:
            return False
        return abs(x - 12.5) <= 1.6 + 3.1 * (1 - t ** 1.6)

    def hair_back(self, to=21):
        """Melena lisa por detrás de la cabeza que cae hasta los hombros, sin pasarlos de ancho."""
        self.fill(lambda x, y: ((x - 12.5) / 5.7) ** 2 + ((y - 9) / 9.4) ** 2 <= 1 or (8 <= x <= 17 and 9 <= y <= to),
                  lambda x, y: HAIR_D if x in (8, 9, 17) else HAIR)

    def head(self, eyes=True, glow=False, hair=True):
        def shade(x, y):
            if x >= 16 or (x >= 14 and y >= 13):
                return SKIN_D
            return SK_L
        self.fill(self.head_shape, shade)
        if hair:   # casquete con raya al medio y mechones que caen a los lados de la cara
            self.fill(lambda x, y: self.head_shape(x, y) and (y < 3.6 + abs(x - 12.5) * 0.35 or abs(x - 12.5) >= 3.8 - max(0, y - 9) * 0.25),
                      lambda x, y: HAIR_D if x in (8, 16) else HAIR)
            self.p(12, 0, SKIN_D); self.p(12, 1, SKIN_D); self.p(12, 2, SKIN_D)   # la raya
        if eyes:
            self.eyes(glow)
        self.p(13, 13, SKIN_D)                                    # nariz apenas
        self.r(12, 15, 13, 15, SKIN_DD)                           # boca pequeña

    def eyes(self, glow=False):
        iris, pupil = (ICE[3], GLOW) if glow else (EYE, PUPIL)
        # almendra grande y rasgada: la punta de fuera sube
        for a, b, out in ((9, 10, 8), (14, 15, 16)):           # (en espejo: la columna c va con 24 - c)
            self.r(a, 10, b, 11, iris)
            self.p(out, 9, iris); self.p(out, 10, iris)          # punta de fuera, más alta
            inner = b if a < 12 else a
            self.p(inner, 11, pupil); self.p(inner, 12, iris)
            self.p(a if a < 12 else b, 10, GLOW if glow else SHINE)

    def body(self, arms=SK_L, legs=SK_L, torso=SK_L, hands=True, feet=None):
        sh = lambda c: SKIN_D if c == SK_L else c  # noqa: E731
        self.r(11, 16, 13, 19, SKIN_D); self.r(11, 16, 11, 19, SK_L)   # cuello largo
        # piernas largas y finas
        self.r(10, 28, 11, 34, legs); self.r(14, 28, 15, 34, sh(legs))
        f = feet or (SKIN_D if legs == SK_L else DARK)
        self.r(9, 35, 11, 36, f); self.r(14, 35, 16, 36, f)
        # torso estrecho, hombros caídos
        self.r(9, 19, 16, 27, torso); self.r(14, 19, 16, 27, sh(torso))
        # brazos largos y finos
        self.r(8, 20, 8, 30, arms); self.r(17, 20, 17, 30, sh(arms))
        if hands:
            self.hand(8, 31, SK_L); self.hand(17, 31, SKIN_D)

    def hand(self, x, y, c):
        """Dedos largos y juntos."""
        self.r(x, y - 1, x, y + 2, c)
        self.p(x - 1 if x < 12 else x + 1, y, c)

    def done(self):
        hair_line(self.s)
        self.s.outline(width=3)
        return self.s.image()


def hair_line(s):
    """El pelo es tan claro como la piel y la ropa: donde toca otra cosa lleva una raya lila por dentro."""
    hair = {hexc(HAIR), hexc(HAIR_D)}
    line = []
    for (x, y), c in s.p.items():
        if c in hair and any((n := s.p.get((x + dx, y + dy))) is not None and n not in hair and n != hexc(LINE)
                             for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            line.append((x, y))
    for q in line:
        s.p[q] = hexc(LINE)


def ring_band(cx, cy, rx, ry, th=1.1):
    """Anillo plano visto de lado: `part(y)` elige la mitad de atrás o la de delante."""
    def inside(x, y):
        o = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
        i = ((x - cx) / (rx - th * 1.6)) ** 2 + ((y - cy) / max(0.3, ry - th)) ** 2 <= 1
        return o and not i
    return inside


def gold_ring(G, cx, cy, rx, ry, part):
    band = ring_band(cx, cy, rx, ry)
    ok = (lambda y: y < cy) if part == "back" else (lambda y: y >= cy)
    G.fill(lambda x, y: ok(y) and band(x, y), lambda x, y: GOLD[0] if x < cx - rx * 0.3 else GOLD[1] if x < cx + rx * 0.4 else GOLD[2])


# ================================================================ en detalle (zoom de 64 px)
# ---------------------------------------------------------------- Tribu
def tribu():
    G = Tall(oy=4, w=26)
    # capucha alta en punta (la tienda en A), por detrás de la cabeza
    G.fill(lambda x, y: (-4 <= y <= 20 and abs(x - 12.5) <= 1 + (y + 4) * 0.33 and abs(x - 12.5) <= 7.5),
           lambda x, y: HIDE[1] if x < 12.5 else HIDE[2])
    G.r(12, -4, 13, 2, HIDE[3])                                   # costura de la punta
    G.body()
    # capa de pieles en A que tapa torso y brazos
    G.fill(lambda x, y: 18 <= y <= 31 and abs(x - 12.5) <= 4.2 + (y - 18) * 0.3,
           lambda x, y: HIDE[0] if x < 11 else HIDE[1] if x < 14.5 else HIDE[2])
    G.fill(lambda x, y: 30 <= y <= 31 and abs(x - 12.5) <= 4.2 + (y - 18) * 0.3 and (x + y) % 3 != 0, HIDE[3])   # bajo deshilachado
    G.r(12, 19, 13, 30, HIDE[2])                                  # abertura
    G.r(10, 21, 11, 21, HIDE[4]); G.p(12, 21, GOLD[2])           # broche
    G.hair_back(to=20)
    G.fill(lambda x, y: (-4 <= y <= 18 and abs(x - 12.5) <= 1 + (y + 4) * 0.33 and abs(x - 12.5) <= 7.5)
           and not (((x - 12.5) / 6.0) ** 2 + ((y - 9.5) / 8.6) ** 2 <= 1), lambda x, y: HIDE[1] if x < 12.5 else HIDE[2])
    G.head()
    # báculo largo y fino con punta de cristal lila
    G.r(21, 6, 21, 36, HIDE[4]); G.r(22, 6, 22, 36, HIDE[3])
    G.fill(lambda x, y: abs(x - 21.9) / 1.8 + abs(y - 3) / 3.4 <= 1, lambda x, y: ICE[1] if x < 22 and y < 3 else ICE[3])
    G.p(21, 2, ICE[0])
    G.r(19, 25, 20, 26, SK_L); G.p(20, 27, SKIN_D)              # la mano asoma de la capa
    return G.done()


# ---------------------------------------------------------------- Metales
def metales():
    G = Tall(oy=5, w=25)
    G.hair_back()
    G.body(arms=MARBLE[1], legs=SK_L)
    # túnica hasta el tobillo con franjas de oro
    G.fill(lambda x, y: 19 <= y <= 34 and abs(x - 12.5) <= 3.6 + max(0, y - 26) * 0.22,
           lambda x, y: MARBLE[0] if x < 11 else MARBLE[1] if x < 14.5 else MARBLE[3])
    G.r(12, 20, 13, 34, GOLD[1]); G.r(13, 20, 13, 34, GOLD[2])  # banda del pecho al bajo
    G.fill(lambda x, y: 33 <= y <= 34 and abs(x - 12.5) <= 3.6 + (y - 26) * 0.22, GOLD[2])
    G.r(9, 26, 16, 26, GOLD[2]); G.r(9, 26, 11, 26, GOLD[1])    # cinto
    G.r(8, 20, 8, 25, MARBLE[0]); G.r(17, 20, 17, 25, MARBLE[3])
    G.head()
    # diadema de oro con tres puntas (las almenas)
    G.fill(lambda x, y: G.head_shape(x, y) and 4 <= y <= 5, lambda x, y: GOLD[0] if x < 12 else GOLD[2])
    for x in (8, 12, 16):
        G.r(x, 1, x + 1, 3, GOLD[1]); G.p(x, 1, GOLD[0])
    G.p(12, 4, ICE[2]); G.p(13, 4, ICE[3])                       # piedra de hielo
    # lanza larga y fina de oro
    G.r(20, -1, 20, 36, GOLD[2]); G.r(21, -1, 21, 36, GOLD[3])
    G.fill(lambda x, y: abs(x - 21) / 1.6 + abs(y + 3) / 2.6 <= 1, lambda x, y: GOLD[0] if x < 21 else GOLD[1])
    G.p(19, 27, SK_L); G.p(19, 28, SK_L)                          # la mano en la lanza
    return G.done()


# ---------------------------------------------------------------- Industrial
def industrial():
    G = Tall(w=27)
    G.hair_back(to=21)
    coat = lambda x, y: MARBLE[1] if x < 11 else MARBLE[2] if x < 14.5 else MARBLE[3]   # noqa: E731
    G.body(arms=MARBLE[2], legs=SUIT, feet=DARK)
    # levita larga hasta la rodilla
    G.fill(lambda x, y: 19 <= y <= 31 and abs(x - 12.5) <= 3.6 + max(0, y - 25) * 0.25, coat)
    G.r(12, 19, 12, 31, MARBLE[4])                                # cierre
    for y in (21, 24, 27):
        G.p(11, y, GOLD[1])                                       # botones de oro
    G.r(8, 20, 8, 30, MARBLE[1]); G.r(17, 20, 17, 30, MARBLE[3])
    # cuello alto hasta la barbilla
    G.r(9, 15, 10, 19, MARBLE[0]); G.r(15, 15, 16, 19, MARBLE[3])
    G.head()
    G.r(9, 15, 9, 17, MARBLE[0]); G.r(16, 15, 16, 17, MARBLE[3])
    # gafas redondas de oro sobre la frente, con correa
    G.fill(lambda x, y: G.head_shape(x, y) and 6 <= y <= 6.9, DARK)
    for cx in (10.5, 14.5):
        G.fill(ell(cx, 6, 1.9, 1.9), GOLD[2])
        G.fill(ell(cx, 6, 1.1, 1.1), lambda x, y: ICE[1] if x + y < cx + 6 else ICE[3])
    # tubo de oro del pecho a un tanque redondo en la cadera
    G.r(14, 21, 15, 21, GOLD[1]); G.r(18, 21, 19, 21, GOLD[1]); G.r(19, 21, 19, 24, GOLD[2])
    G.fill(ell(20.5, 27.5, 2.8, 3.4), lambda x, y: MARBLE[0] if x < 20 and y < 27 else MARBLE[2] if x < 22 else MARBLE[3])
    G.r(18, 26, 23, 26, GOLD[2]); G.r(18, 29, 23, 29, GOLD[2])
    G.p(19, 27, ICE[2]); G.p(20, 27, ICE[3])                      # mirilla
    return G.done()


# ---------------------------------------------------------------- Electrónica
def electronica():
    G = Tall(w=25)
    G.hair_back()
    G.body(arms=MARBLE[1], legs=MARBLE[1], torso=MARBLE[1], feet=MARBLE[4])
    G.r(9, 19, 11, 27, MARBLE[0]); G.r(10, 28, 11, 34, MARBLE[0])
    G.r(14, 19, 16, 27, MARBLE[2]); G.r(14, 28, 15, 34, MARBLE[2]); G.r(17, 20, 17, 30, MARBLE[2])
    # cuatro franjas de luz, como el obelisco
    for y in (21, 24, 27, 31):
        x0, x1 = (9, 16) if y < 28 else (10, 15)
        G.r(x0, y, x1, y, ICE[2]); G.r(x0, y, x0 + 1, y, GLOW)
        if y < 28:
            G.p(8, y, ICE[2]); G.p(17, y, ICE[3])
        else:
            G.r(12, y, 13, y, MARBLE[1])
    G.head()
    # tablilla de cristal de hielo en la mano
    G.r(18, 26, 21, 31, ICE[4]); G.r(19, 27, 20, 30, ICE[2]); G.p(19, 27, ICE[0]); G.r(19, 29, 20, 29, ICE[1])
    return G.done()


# ---------------------------------------------------------------- Átomo
def atomo():
    G = Tall(ox=3, w=27, oy=1)
    G.hair_back(to=20)
    gold_ring(G, 12.5, 26, 10, 2.2, "back")
    gold_ring(G, 12.5, 31.5, 7.5, 1.6, "back")
    G.body(arms=MARBLE[0], legs=ICE[4], torso=MARBLE[0], feet=DARK)
    G.r(14, 19, 16, 27, MARBLE[2]); G.r(17, 20, 17, 30, MARBLE[2])
    # traje en punta: hombreras afiladas y pico en el pecho
    G.fill(lambda x, y: 18 <= y <= 21 and 6 <= x <= 9.5 and y - 18 >= (9.5 - x) * 0.7, MARBLE[0])
    G.fill(lambda x, y: 18 <= y <= 21 and 15.5 <= x <= 19 and y - 18 >= (x - 15.5) * 0.7, MARBLE[2])
    G.fill(lambda x, y: 19 <= y <= 25 and abs(x - 12.5) <= (25 - y) * 0.45 + 0.3, ICE[2])
    G.p(12, 20, GLOW); G.p(13, 20, ICE[1])
    G.head()
    gold_ring(G, 12.5, 26, 10, 2.2, "front")
    gold_ring(G, 12.5, 31.5, 7.5, 1.6, "front")
    return G.done()


# ---------------------------------------------------------------- Espacial
def espacial():
    G = Tall(oy=2, w=29)
    glass = lambda x, y: "#e4ecfc" if math.hypot(x - 9, y - 3) < 4 else "#ccd6f4" if x < 16 else "#b4bce8"   # noqa: E731
    G.fill(ell(12.5, 8.6, 7.6, 10.2), glass)                      # casco alto de cristal
    G.fill(lambda x, y: 0.8 <= ((x - 12.5) / 7.6) ** 2 + ((y - 8.6) / 10.2) ** 2 <= 1 and x < 10 and y < 8, "#f8fbff")
    G.body(arms=ICE[2], legs=ICE[2], torso=ICE[2], feet=ICE[4])
    G.r(9, 19, 11, 27, ICE[1]); G.r(10, 28, 11, 34, ICE[1])
    G.r(14, 19, 16, 27, ICE[3]); G.r(14, 28, 15, 34, ICE[3]); G.r(17, 20, 17, 30, ICE[3])
    G.r(9, 18, 16, 19, GOLD[2]); G.r(9, 18, 16, 18, GOLD[1])     # aro del casco
    G.r(9, 25, 16, 25, MARBLE[1]); G.p(12, 25, GOLD[0])          # cinto
    G.r(11, 21, 12, 22, MARBLE[0])                                # placa del pecho
    G.head(hair=False)
    G.fill(lambda x, y: G.head_shape(x, y) and y < 3.6 + abs(x - 12.5) * 0.35, lambda x, y: HAIR_D if x < 12 else HAIR)
    # tres anillos pequeños que flotan junto al hombro, achicándose hacia arriba
    for cy, rx in ((20.5, 3.0), (16, 2.4), (12, 1.8)):
        G.fill(ring_band(23.5, cy, rx, 1.0, th=0.6), lambda x, y, cy=cy: GOLD[0] if x < 23 else GOLD[2])
    return G.done()


# ---------------------------------------------------------------- Galáctica
def galactica():
    G = Tall(oy=4, ox=2, w=26)
    # halo de agujas de oro detrás de la cabeza
    for a in range(-160, -15, 24):
        t = math.radians(a)
        for rr in (7.4, 8.2, 9.0, 9.8):
            x, y = 12.5 + math.cos(t) * rr * 1.05, 8.5 + math.sin(t) * rr
            G.p(math.floor(x), math.floor(y), GOLD[0] if rr < 9 else GOLD[1])
    G.hair_back(to=22)
    # túnica hasta abajo que tapa las piernas: no camina, flota
    G.fill(lambda x, y: 18 <= y <= 31 and abs(x - 12.5) <= 3.6 + (y - 18) * 0.24,
           lambda x, y: MARBLE[0] if x < 11 else MARBLE[1] if x < 14.5 else MARBLE[3])
    G.fill(lambda x, y: 30.5 <= y <= 31.5 and abs(x - 12.5) <= 3.6 + (y - 18) * 0.24, GOLD[1])
    G.r(9, 25, 16, 25, ICE[2]); G.r(9, 25, 10, 25, ICE[1])       # faja de hielo
    G.r(12, 19, 12, 30, MARBLE[2])
    G.r(8, 20, 8, 28, MARBLE[0]); G.r(17, 20, 17, 28, MARBLE[3]) # mangas
    G.hand(8, 29, SK_L); G.hand(17, 29, SKIN_D)
    G.r(11, 16, 13, 18, SKIN_D); G.r(11, 16, 11, 18, SK_L)
    G.head(glow=True)
    # placa de oro que flota bajo la túnica y su luz
    G.fill(ell(12.5, 33.5, 6.2, 1.4), lambda x, y: GOLD[0] if y < 33 else GOLD[2])
    G.fill(lambda x, y: 35.5 <= y <= 36.5 and abs(x - 12.5) <= 3.4, ICE[1])
    return G.done()


DETALLE = [("tribu", tribu), ("metales", metales), ("industrial", industrial), ("electronica", electronica),
           ("atomo", atomo), ("espacial", espacial), ("galactica", galactica)]


# ================================================================ en pequeño (zoom de 32 px), a mano
PAL = {
    "L": SK_L, "S": SKIN_D, "D": SKIN_DD, "e": EYE, "h": HAIR, "H": HAIR_D, "w": GLOW,
    "a": HIDE[1], "A": HIDE[3], "T": HIDE[4],                     # pieles y báculo
    "n": MARBLE[0], "m": MARBLE[1], "M": MARBLE[3], "N": MARBLE[4],
    "y": GOLD[0], "g": GOLD[1], "G": GOLD[3],
    "i": ICE[1], "j": ICE[2], "I": ICE[3], "J": ICE[4],
    "k": DARK, "u": SUIT,
    "b": "#ccd6f4", "B": "#f8fbff",                               # casco de cristal
}

TRIBU = """
......aA....i.
.....aaAA..iIi
....aahhhAA.I.
...ahLLLLShAT.
...aheeLeehAT.
...ahLLLLShAT.
...aahLDShaAT.
..aaaaSSaaAAT.
..aaaaaaAAALT.
..aaaaaaAAA.T.
.aaaaaaAAAAAT.
.aaAaaaAAaAAT.
......L.S...T.
......L.S...T.
.....LL.SS..T.
"""

METALES = """
..........y.
...g.g.g..g.
..hgggggh.G.
..hLLLLSh.G.
..heeLeeh.G.
..hLLLLSh.G.
..h.LDS.h.G.
..h..S..h.G.
..hnmgmMh.G.
..nnmgmMMLG.
..LnmgmMM.G.
..LggggGS.G.
...nmgmM..G.
...nmgmM..G.
...ggggG..G.
...L...S..G.
"""

INDUSTRIAL = """
....hHh....
...hHHHh...
..hgkkgSh..
..hLLLLSh..
..heeLeeh..
..hLLLLSh..
..hnLDSMh..
..hn.S.Mh..
..hmmNmMh..
..mmgNmMMg.
..mmmNmMMg.
..mmgNmMnnM
..LmmNMMSgM
...mmNMM.M.
....u..u...
...kk..kk..
"""

ELECTRONICA = """
....hHh....
...hHHHh...
..hHLLLSh..
..hLLLLSh..
..heeLeeh..
..hLLLLSh..
..h.LDS.h..
..h..S..h..
..hmmmmMh..
..wjjjjjI..
..nmmmmMM..
..wjjjjjIJJ
..L.m.M.SjJ
....j.j..J.
....m.M....
...NN.NN...
"""

ATOMO = """
.....hHh.....
....hHHHh....
...hHLLLSh...
...hLLLLSh...
...heeLeeh...
...hLLLLSh...
...h.LDS.h...
...hn.S.Mh...
..nnnjjmMMM..
.y..njjmM..G.
.yggnnjmMGGG.
...LnnmMMS...
...L.J.J.S...
..y..J.J..G..
...yggggGG...
.....k.k.....
"""

ESPACIAL = """
....bbbbb....
...bBhHhbb...
..bBhHHHhbb..
..bLLLLLSb.y.
..beeLeeSb.g.
..bLLLLLSb...
..bbLLDSbb.y.
...bbbSbb..G.
...gggggG....
...ijjjjI..y.
...ijnjjI..G.
...ijjjjI....
...L.j.I.S...
.....i.I.....
.....i.I.....
....JJ.JJ....
"""

GALACTICA = """
...y.y.y.y...
..y.hHHhh.g..
.y.hHLLLSh.g.
...hLLLLSh...
...hjjLjjh...
...hLLLLSh...
...h.LDS.h...
...h..S..h...
...hnnmmMh...
...nnnmmMM...
...LjjjjjS...
...Lnnmm.S...
...nnnmmMM...
..nnnnmmMMM..
..gggggggGG..
...yyyyyGG...
.....iii.....
"""


def mini(txt):
    rows = [list(r) for r in txt.strip("\n").split("\n")]
    for y, r in enumerate(rows):
        # ojos en almendra rasgada: la punta de fuera sube una fila
        for i in range(len(r) - 4):
            if "".join(r[i:i + 5]) in ("eeLee", "jjLjj") and y > 0:
                rows[y - 1][i] = rows[y - 1][i + 4] = r[i]
        # el mechón que toca la cara va más oscuro: si no, pelo y piel se funden
        for x, ch in enumerate(r):
            if ch == "h" and any(0 <= x + d < len(r) and r[x + d] in "LSeDj" for d in (-1, 1)):
                r[x] = "H"
    rows = ["".join(r) for r in rows]
    w = max(len(r) for r in rows)
    s = Spr(w, len(rows))
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch != ".":
                s.set(x, y, PAL[ch])
    s.outline()
    return s.image()


PEQUENOS = [(n, (lambda t=t: mini(t))) for n, t in (
    ("tribu", TRIBU), ("metales", METALES), ("industrial", INDUSTRIAL), ("electronica", ELECTRONICA),
    ("atomo", ATOMO), ("espacial", ESPACIAL), ("galactica", GALACTICA))]
