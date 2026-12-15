"""Personas grises (raza «grey»), en pequeño y en detalle. Lo que las distingue de los humanos es la
forma: cabeza de bulbo más ancha que el cuerpo, ojos negros grandes en gota que acaban en punta hacia
la nariz, sin pelo ni orejas, nariz de dos agujeros, cuello y brazos finos y manos de tres dedos.
La ropa de cada etapa usa los colores de sus edificios (grises.py): piedra, barro, acero, violeta y cian."""
import math
from draw import Spr

SK_L, SKIN, SKIN_D, SKIN_DD = "#b8bcc0", "#a0a4a8", "#868a92", "#686c76"   # races.json grey skin[0]
EYE, EYE_S, EYE_W = "#0a0a12", "#2e2440", "#9a96b4"                         # eyeColors[0]
STONE = ["#dad8d2", "#bcb9b2", "#9d9992", "#7d7972", "#5b5752"]
CLAY = ["#e6e2da", "#cdc8bd", "#b0aa9e", "#908a7e", "#6c665a"]
STEEL = ["#eef2f6", "#cfd6de", "#aab4c0", "#86909e", "#626a78"]
GLASS = ["#c4b4ec", "#6a5a8a", "#3e3058", "#24182e"]
CYAN = ["#e6ffff", "#86f6f6", "#34cad2", "#1a8a98"]


def ell(cx, cy, rx, ry, ang=0.0):
    c, s = math.cos(ang), math.sin(ang)

    def f(x, y):
        dx, dy = x - cx, y - cy
        u, v = dx * c + dy * s, -dx * s + dy * c
        return (u / rx) ** 2 + (v / ry) ** 2 <= 1
    return f


class Grey:
    def __init__(self, oy=0, ox=0, w=24, h=33):
        self.s = Spr(w + ox, h + oy)
        self.oy, self.ox = oy, ox

    def r(self, x0, y0, x1, y1, c):
        self.s.rect(x0 + self.ox, y0 + self.oy, x1 + self.ox, y1 + self.oy, c)

    def p(self, x, y, c):
        self.s.set(x + self.ox, y + self.oy, c)

    def fill(self, f, c):
        ox, oy = self.ox, self.oy
        self.s.fill(lambda x, y: f(x - ox, y - oy), (lambda x, y: c(x - ox, y - oy)) if callable(c) else c)

    def head_shape(self, x, y):
        if y < 9.5:
            return ((x - 12.5) / 8) ** 2 + ((y - 9) / 8) ** 2 <= 1
        t = min(1.0, (y - 9.5) / 8)
        if t >= 1:
            return False
        half = 1.8 + 6.2 * (1 - t ** 1.7)
        return abs(x - 12.5) <= half

    def head(self, eyes=True):
        def shade(x, y):
            d = math.hypot(x + 0.5 - 9.5, y + 0.5 - 5) / 11
            if x >= 18 or (x >= 15 and y >= 14):
                return SKIN_D
            return SK_L if d < 0.4 else SKIN if d < 0.95 else SKIN_D
        self.fill(self.head_shape, shade)
        if eyes:
            self.eyes()
        self.p(12, 15, SKIN_DD); self.p(13, 15, SKIN_DD)         # dos agujeros por nariz
        self.r(11, 17, 14, 17, SKIN_D)                            # boca de raya

    def eyes(self, col=EYE, sheen=EYE_S, hi=EYE_W):
        # gota grande: redonda por arriba, en punta hacia la nariz
        for cx, sx in ((8.4, 1), (16.6, -1)):
            def f(x, y, cx=cx, sx=sx):
                u = sx * (x - cx)                      # hacia la nariz es u > 0
                top = ((x - cx) / 3.0) ** 2 + ((y - 11.0) / 2.6) ** 2 <= 1 and y <= 11.2
                tip = y > 11.0 and u > -3.0 and (y - 11.0) <= 2.4 - (u + 3.0) * 0.32 and u <= 3.3
                return top or tip
            self.fill(f, col)
        for x, y in ((7, 9), (6, 10), (18, 9), (19, 10)):
            self.p(x, y, sheen)
        self.p(7, 10, hi); self.p(18, 10, hi); self.p(6, 11, sheen); self.p(19, 11, sheen)

    def body(self, arms=SKIN, legs=SKIN, torso=SKIN, hands=True):
        sh = lambda c: SKIN_D if c == SKIN else c  # noqa: E731
        self.r(12, 17, 13, 19, SKIN_D)                            # cuello fino
        # piernas finas
        self.r(10, 26, 11, 31, legs); self.r(14, 26, 15, 31, sh(legs))
        self.r(9, 31, 11, 32, SKIN_D if legs == SKIN else legs); self.r(14, 31, 16, 32, SKIN_DD if legs == SKIN else legs)
        # torso estrecho con barriga
        self.r(10, 19, 15, 25, torso); self.r(14, 19, 15, 25, sh(torso))
        self.r(9, 20, 9, 22, torso); self.r(16, 20, 16, 22, sh(torso))   # hombros caídos
        # brazos largos y finos
        self.r(8, 21, 8, 28, arms); self.r(17, 21, 17, 28, sh(arms))
        if hands:
            self.hand(8, 29, -1, SKIN); self.hand(17, 29, 1, SKIN_D)

    def hand(self, x, y, d, c):
        """Tres dedos largos que se abren."""
        self.r(x - 1, y - 1, x + 1, y - 1, c)                     # palma
        self.r(x - 1, y, x - 1, y + 1, c)                         # tres dedos separados
        self.r(x + 1, y, x + 1, y + 1, c)
        self.r(x, y, x, y + 2, c)

    def done(self):
        self.s.outline(width=3)
        return self.s.image()


# ================================================================ en detalle (zoom de 64 px)
# ---------------------------------------------------------------- Tribu
def tribu():
    G = Grey()
    G.body()
    G.head()
    # taparrabos de barro y fibra, con borde de flecos
    G.r(9, 24, 16, 26, CLAY[2]); G.r(9, 24, 16, 24, CLAY[1]); G.r(14, 25, 16, 26, CLAY[3])
    for x in (9, 11, 13, 15):
        G.p(x, 27, CLAY[2] if x < 14 else CLAY[3])
    # collar de cuentas de piedra
    for x in (10, 12, 14):
        G.p(x, 20, STONE[0]); G.p(x + 1, 20, STONE[3])
    G.p(12, 21, STONE[1]); G.p(13, 21, STONE[3])
    # bastón con una piedra pulida y redonda arriba (como su cueva)
    G.r(5, 19, 5, 32, "#7a4524"); G.r(6, 19, 6, 32, "#5a3218")
    G.fill(ell(5.5, 17, 2.6, 2.6), lambda x, y: STONE[0] if math.hypot(x - 4.6, y - 16) < 1.2 else STONE[1] if x < 6 else STONE[3])
    G.r(7, 25, 8, 26, SKIN)                                      # la mano agarra el bastón
    return G.done()


# ---------------------------------------------------------------- Metales
def metales():
    G = Grey()
    G.body()
    # túnica de tela gris, larga y recta
    G.r(9, 20, 16, 28, CLAY[1]); G.r(14, 20, 16, 28, CLAY[3]); G.r(12, 21, 12, 27, CLAY[2])
    G.r(8, 21, 8, 24, CLAY[1]); G.r(17, 21, 17, 24, CLAY[3])     # mangas cortas
    G.r(9, 25, 16, 25, CLAY[4])                                   # cordón
    G.head()
    # aros de metal apilados en el cuello
    for y in (16, 17, 18, 19):            # anchos, para que estiren el cuello fino
        G.r(10, y, 15, y, STEEL[1] if y % 2 == 0 else STEEL[3])
        G.p(10, y, STEEL[0] if y % 2 == 0 else STEEL[2]); G.p(15, y, STEEL[3] if y % 2 == 0 else STEEL[4])
        if y % 2 == 0:
            G.p(9, y, STEEL[2]); G.p(16, y, STEEL[3])
    # disco de metal con agujero (arma arrojadiza), en la mano
    G.fill(ell(20.5, 28.5, 2.7, 2.7), lambda x, y: STEEL[0] if x + y < 47 else STEEL[2] if x + y < 50 else STEEL[3])
    G.s.p.pop((20 + G.ox, 28 + G.oy), None)                       # el agujero
    return G.done()


# ---------------------------------------------------------------- Industrial
def industrial():
    G = Grey(oy=4, w=27)
    # depósito a la espalda con chimenea que asoma por encima del hombro
    G.r(16, 19, 20, 27, STEEL[3]); G.r(16, 19, 17, 27, STEEL[2]); G.r(16, 22, 20, 22, STEEL[4]); G.r(16, 25, 20, 25, STEEL[4])
    G.r(21, 6, 22, 21, STEEL[3]); G.p(21, 6, STEEL[2]); G.r(21, 6, 21, 21, STEEL[2])
    G.r(20, 5, 23, 5, STEEL[4])
    for cx, cy, r in ((22.5, 2.5, 1.6), (25, 0.5, 1.0)):            # vapor
        G.fill(ell(cx, cy, r, r), "#e8e8ec")
    coat, coat_d = "#4a4e5a", "#383b46"
    G.body(arms=coat, legs="#3a3a44", torso=coat)
    # mandil de cuero con tirantes
    G.r(10, 21, 15, 29, "#6e5a48"); G.r(14, 21, 15, 29, "#58483a")
    G.p(10, 19, "#6e5a48"); G.p(10, 20, "#6e5a48"); G.p(15, 19, "#58483a"); G.p(15, 20, "#58483a")
    G.r(11, 24, 13, 25, "#58483a")                               # bolsillo
    G.head()
    # gafas de soldar redondas en la frente, con correa
    G.r(4, 6, 20, 6, "#2e2a33")
    for cx in (9.5, 15.5):
        G.fill(ell(cx, 5.5, 2.3, 2.3), STEEL[3])
        G.fill(ell(cx, 5.5, 1.4, 1.4), lambda x, y: "#e0b860" if x + y < cx + 5 else "#a8783a")
    # llave inglesa en la mano
    G.r(7, 29, 7, 32, STEEL[2]); G.r(6, 32, 8, 33, STEEL[3])
    return G.done()


# ---------------------------------------------------------------- Electrónica
def electronica():
    G = Grey(oy=5)
    suit, suit_d = GLASS[2], GLASS[3]
    G.body(arms=suit, legs=suit, torso=suit)
    G.r(12, 20, 12, 25, CYAN[2])                                  # costura de luz
    G.r(10, 25, 15, 25, CYAN[3]); G.p(12, 25, CYAN[1])           # cinturón
    G.r(9, 31, 11, 32, "#16121c"); G.r(14, 31, 16, 32, "#16121c")
    G.head()
    # antena con bombilla (como su torre bulbo)
    G.r(12, -4, 12, 0, STEEL[2]); G.r(13, -4, 13, 0, STEEL[3])
    G.fill(ell(12.5, -4.5, 1.6, 1.6), lambda x, y: CYAN[0] if x < 12.5 and y < -4.5 else CYAN[2])
    # pantalla que brilla en la mano
    G.r(17, 25, 21, 29, "#16121c"); G.r(18, 26, 20, 28, CYAN[2]); G.p(18, 26, CYAN[0]); G.r(19, 28, 20, 28, CYAN[3])
    return G.done()


# ---------------------------------------------------------------- Átomo
def atomo():
    G = Grey(oy=1, ox=1, w=25)
    W1, W2 = "#f6f8fc", "#ccd4e0"
    # cuello alto en punta a los lados de la barbilla, con canto cian
    for sx in (-1, 1):
        G.fill(lambda x, y, sx=sx: 13 <= y <= 20 and 0 <= sx * (x - 12.5) - 2.2 <= (20 - y) * 0.45 + 0.6, W1 if sx < 0 else W2)
        G.fill(lambda x, y, sx=sx: 13 <= y <= 20 and (20 - y) * 0.45 - 0.4 <= sx * (x - 12.5) - 2.2 <= (20 - y) * 0.45 + 0.6, CYAN[2])
    G.body(arms=W1, legs=GLASS[2], torso=W1)
    G.r(14, 19, 15, 25, W2); G.r(17, 21, 17, 28, W2)
    G.r(9, 31, 11, 32, GLASS[3]); G.r(14, 31, 16, 32, GLASS[3])
    # emblema del átomo en el pecho: anillo cian y núcleo
    G.fill(lambda x, y: 0.55 <= ((x - 12.5) / 2.2) ** 2 + ((y - 22.5) / 1.5) ** 2 <= 1.25, CYAN[2])
    G.p(12, 22, CYAN[0]); G.p(13, 22, CYAN[1])
    G.r(10, 25, 15, 25, GLASS[2])
    G.head()
    # diadema de metal alrededor del cráneo con nodos cian
    G.fill(lambda x, y: G.head_shape(x, y) and 3.6 <= y <= 4.9, STEEL[2])
    for x in (7, 12, 13, 18):
        G.p(x, 4, CYAN[1])
    return G.done()


# ---------------------------------------------------------------- Espacial
def espacial():
    G = Grey(oy=3, ox=2, w=26)
    glass = lambda x, y: "#c8e4f0" if math.hypot(x - 7, y - 3) < 4 else "#a4ccdc" if x < 18 else "#8ab4c8"   # noqa: E731
    G.fill(ell(12.5, 9.2, 10.6, 10.6), glass)                    # casco de burbuja
    G.fill(lambda x, y: 0.82 <= ((x - 12.5) / 10.6) ** 2 + ((y - 9.2) / 10.6) ** 2 <= 1 and x < 9 and y < 9, "#f4fbff")   # brillo
    suit, suit_d = "#8a7ab0", "#685a8c"
    G.body(arms=suit, legs=suit, torso=suit)
    G.r(9, 18, 16, 19, STEEL[2]); G.r(9, 18, 16, 18, STEEL[1])   # aro del casco
    G.r(10, 24, 15, 24, STEEL[3]); G.p(12, 24, CYAN[1])          # cinturón
    G.p(11, 21, CYAN[2]); G.p(14, 21, CYAN[3])                   # luces del pecho
    G.r(9, 31, 11, 32, STEEL[3]); G.r(14, 31, 16, 32, STEEL[4])
    G.head()
    # pistola de rayos con punta redonda
    G.r(17, 26, 21, 27, STEEL[2]); G.r(17, 27, 21, 27, STEEL[3]); G.r(17, 28, 18, 29, STEEL[4])
    G.fill(ell(22.5, 26.5, 1.6, 1.6), lambda x, y: CYAN[0] if x < 22.5 and y < 26.5 else CYAN[2])
    return G.done()


# ---------------------------------------------------------------- Galáctica
def galactica():
    G = Grey(oy=2, ox=2, w=26, h=37)
    robe, robe_d = GLASS[2], GLASS[3]
    # cuello en abanico detrás de la cabeza
    G.fill(lambda x, y: 6 <= y <= 20 and 3 <= abs(x - 12.5) <= 3 + (20 - y) * 0.55 and abs(x - 12.5) <= 10, lambda x, y: GLASS[1] if x < 12.5 else GLASS[2])
    G.fill(lambda x, y: 6 <= y <= 20 and 2 + (20 - y) * 0.55 <= abs(x - 12.5) <= 3 + (20 - y) * 0.55 and abs(x - 12.5) <= 10, CYAN[2])
    # túnica que tapa las piernas
    G.fill(lambda x, y: 19 <= y <= 30 and abs(x - 12.5) <= 3 + (y - 19) * 0.25, lambda x, y: robe if x < 14.5 else robe_d)
    G.r(12, 20, 13, 30, GLASS[1]); G.r(12, 20, 12, 30, CYAN[3])
    G.fill(lambda x, y: 29.5 <= y <= 30.5 and abs(x - 12.5) <= 5.8, CYAN[2])   # bajo con luz
    G.r(8, 21, 8, 27, robe); G.r(17, 21, 17, 27, robe_d)          # mangas
    G.hand(8, 28, -1, SKIN); G.hand(17, 28, 1, SKIN_D)
    G.r(12, 17, 13, 19, SKIN_D)
    G.head()
    # tercer ojo que brilla en la frente
    G.p(12, 6, CYAN[1]); G.p(13, 6, CYAN[2]); G.p(12, 5, CYAN[0]); G.p(13, 7, CYAN[3]); G.p(12, 7, CYAN[2]); G.p(13, 5, CYAN[1])
    # disco flotante bajo los pies y su luz
    G.fill(ell(12.5, 33, 6.5, 1.6), lambda x, y: STEEL[1] if y < 33 else STEEL[3])
    for x in (8, 11, 14, 17):
        G.p(x, 33, CYAN[1])
    G.fill(lambda x, y: 34.5 <= y <= 35.5 and abs(x - 12.5) <= 3, CYAN[2])
    return G.done()


DETALLE = [("tribu", tribu), ("metales", metales), ("industrial", industrial), ("electronica", electronica),
       ("atomo", atomo), ("espacial", espacial), ("galactica", galactica)]


# ================================================================ en pequeño (zoom de 32 px), a mano
PAL = {
    "L": "#b8bcc0", "s": "#a0a4a8", "S": "#868a92", "e": "#0a0a12", "E": "#3a3050",
    "k": "#7a4524", "g": "#dad8d2", "G": "#9d9992",                 # bastón y piedra
    "c": "#cdc8bd", "C": "#908a7e",                                 # tela de barro
    "m": "#eef2f6", "M": "#aab4c0", "N": "#626a78",                 # metal
    "a": "#6e5a48", "o": "#4a4e5a", "y": "#e0b860",                 # mandil, abrigo, gafas
    "v": "#3e3058", "V": "#24182e", "u": "#6a5a8a",                 # violeta
    "q": "#34cad2", "Q": "#e6ffff",                                 # cian
    "w": "#f6f8fc", "W": "#ccd4e0",                                 # blanco
    "p": "#8a7ab0", "P": "#685a8c",                                 # traje lila
    "b": "#a4ccdc", "B": "#e4f4fc",                                 # casco de burbuja
    "h": "#e8e8ec",                                                 # vapor
}

TRIBU = """
...........
....LssS...
...LLsssS..
..LssssssS.
.gLssssssS.
.GEeesseee.
.k.sesSeS..
.k..sssS...
.k.sgsgSS..
.kssssSSS..
.k.ccccC...
.k..s..S...
.k..s..S...
...........
"""

METALES = """
............
....LssS....
...LLsssS...
..LssssssS..
..LssssssS..
..Eeesseee..
...sesSeS...
....sssS....
...MmmmMN...
...cccCCC...
...cccCCCm..
...sc.CSMN..
....s..S....
...........
"""

INDUSTRIAL = """
..........hh
..........M.
....LssS..M.
...LyssyS.M.
..LssssssSM.
..LssssssSM.
..EeesseeeM.
...sesSeS.M.
....sssS.NM.
...oaaaoNN..
...oaaaoNN..
...saaaoN...
....o..o....
....V..V....
............
"""

ELECTRONICA = """
.....Q.....
.....M.....
....LMsS...
...LLsssS..
..LssssssS.
..LssssssS.
..Eeesseee.
...sesSeS..
....sssS...
...vvqvVV..
...vvqvVV..
...svqqVsQ.
....v..V...
....V..V...
...........
"""

ATOMO = """
...........
....LssS...
...qMMMMq..
..LssssssS.
..LssssssS.
..Eeesseee.
...sesSeS..
...wsssSW..
...wwwwWW..
...wwqQWW..
...swwWWs..
....v..V...
....V..V...
...........
"""

ESPACIAL = """
.....bbbb....
...BbLssSbb..
..BbLLsssSb..
..bLssssssSb.
..bLssssssSb.
..bEeesseeeb.
..bbsesSeSbb.
...bbsssSbb..
....MMMMMM...
....ppppPP...
....ppppPPMq.
....sppPPs...
.....p..P....
.....M..N....
.............
"""

GALACTICA = """
............
....LssS....
.q.LLQsS..q.
.uLssssssSv.
.uLssssssSv.
.uEeesseeev.
..usesSeSv..
...usssSv...
....vuuVV...
...svqvVVs..
....vqvVV...
...vvqvVVV..
..MqMMqMMqN.
....qqqqq...
............
"""


def mini(txt):
    rows = txt.strip("\n").split("\n")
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
