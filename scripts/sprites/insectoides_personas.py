"""Personas insectoides (raza «mantis»), en pequeño y en detalle. Lo que las distingue de humanos y
grises es la forma: cabeza en triángulo con la punta abajo, ojos compuestos que sobresalen en las dos
esquinas de arriba, dos antenas, mandíbulas, cuello largo y fino, brazos de mantis plegados delante
del pecho (con su hoja de púas), abdomen ovalado con anillos y cuatro patas finas abiertas con la
rodilla arriba. La ropa de cada etapa usa los colores de sus edificios (insectoides.py): barro,
resina, quitina pálida, cristal verde, luz lima, cian y el rosa de los gusanos."""
import math
from draw import Spr

SK_L, SKIN, SKIN_D, SKIN_DD = "#8cc866", "#6ab04a", "#4e8a36", "#36662a"   # races.json mantis skin[0]
EYE, EYE_F, EYE_W = "#202a20", "#4a5c4a", "#e4f4dc"                        # eyeColors[0]; facetas fijas
CHITIN = ["#eef6c4", "#d0e294", "#acc872", "#88a656", "#607a3a"]
RESIN = ["#ffeaa8", "#f6cc66", "#dca444", "#b47e2c", "#7c561c"]
MUD = ["#e6c294", "#cca274", "#ac8256", "#88643e", "#5e4428"]
GLASS = ["#e0ffd4", "#9ce686", "#56aa58", "#2e6e3c"]
LIME = "#d0ff70"
CYAN = ["#d8ffff", "#60f4ff", "#20b8d8"]
WORM = ["#f2c0c8", "#d898a8", "#b07284", "#7e4e60"]
SILK = ["#fbfaf2", "#e2e0d2", "#bcb8a8"]
BRONZE = ["#f2d08a", "#d0a050", "#a0702c", "#6e4a1e"]
CX = 12.5


def ell(cx, cy, rx, ry):
    return lambda x, y: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1


class Mantis:
    def __init__(self, oy=0, ox=0, w=25, h=33):
        self.s = Spr(w + ox, h + oy)
        self.oy, self.ox = oy, ox

    def r(self, x0, y0, x1, y1, c):
        self.s.rect(x0 + self.ox, y0 + self.oy, x1 + self.ox, y1 + self.oy, c)

    def p(self, x, y, c):
        self.s.set(x + self.ox, y + self.oy, c)

    def fill(self, f, c):
        ox, oy = self.ox, self.oy
        self.s.fill(lambda x, y: f(x - ox, y - oy), (lambda x, y: c(x - ox, y - oy)) if callable(c) else c)

    def line(self, pts, c, w=1):
        """Polilínea de w píxeles (patas, antenas, brazos)."""
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            n = int(max(abs(bx - ax), abs(by - ay)) * 2) + 1
            for s in range(n + 1):
                t = s / n
                x, y = ax + (bx - ax) * t, ay + (by - ay) * t
                for dx in range(w):
                    self.p(round(x - 0.01) + dx, round(y - 0.01), c(x, y) if callable(c) else c)

    # ------------------------------------------------------------ cuerpo
    @staticmethod
    def head_shape(x, y):
        if y < 3 or y > 15:
            return False
        if y < 7.5:
            half = 8.6 * math.sqrt(max(0.0, 1 - ((7.5 - y) / 4.5) ** 2))
        else:
            half = 8.6 - (y - 7.5) * 0.95
        return abs(x - CX) <= half

    def antennae(self, tip=None):
        for sx in (-1, 1):
            pts = [(CX + sx * 1.5, 4), (CX + sx * 3, 1), (CX + sx * 5.5, -2), (CX + sx * 7.5, -3)]
            self.line(pts, SKIN_D if sx > 0 else SKIN)
            if tip:
                self.p(int(CX + sx * 7.5) + (0 if sx > 0 else -1), -3, tip)

    def head(self, eyes=True):
        def shade(x, y):
            if x > 17 or (x > 14 and y > 11):
                return SKIN_D
            return SK_L if math.hypot(x - 9, y - 5) < 3.2 else SKIN
        self.fill(self.head_shape, shade)
        if eyes:
            self.eyes()
        # mandíbulas que se cierran bajo la barbilla
        self.p(11, 15, SKIN_DD); self.p(11, 16, SKIN_DD); self.p(12, 16, SKIN_DD)
        self.p(14, 15, SKIN_DD); self.p(14, 16, SKIN_DD); self.p(13, 16, SKIN_DD)
        self.p(12, 13, SKIN_D); self.p(13, 13, SKIN_D)              # boca

    def eyes(self):
        """Ojos compuestos que sobresalen de las esquinas, con facetas en hexágono."""
        for cx in (5.0, 20.0):
            f = ell(cx, 7.5, 2.9, 3.4)
            self.fill(f, EYE)
            self.fill(lambda x, y, f=f: f(x, y) and (int(x) + int(y) * 2) % 4 == 0 and ell(cx, 7.5, 2.1, 2.6)(x, y), EYE_F)
        self.p(4, 5, EYE_W); self.p(19, 5, EYE_W); self.p(3, 6, EYE_F); self.p(18, 6, EYE_F)

    def legs(self, c=SKIN, d=SKIN_D):
        """Cuatro patas finas abiertas, con la rodilla arriba."""
        for sx in (-1, 1):
            col = c if sx < 0 else d
            self.line([(CX + sx * 2.5 - 0.5, 23), (CX + sx * 8 - 0.5, 21), (CX + sx * 9.5 - 0.5, 32)], col, 2)
            self.line([(CX + sx * 2.5 - 0.5, 27), (CX + sx * 5.5 - 0.5, 26), (CX + sx * 6 - 0.5, 32)], col, 2)
            self.p(int(CX + sx * 9.5 - 0.5) + (0 if sx < 0 else 1), 32, SKIN_DD)        # uñas
            self.p(int(CX + sx * 6 - 0.5) + (0 if sx < 0 else 1), 32, SKIN_DD)

    def thorax(self, c=SKIN, d=SKIN_D):
        self.r(12, 16, 13, 19, SKIN_D)                              # cuello largo
        self.fill(ell(CX, 21.5, 2.6, 3.2), lambda x, y: c if x < 14 else d)

    def abdomen(self, c=SKIN, d=SKIN_D, band=SKIN_DD):
        self.fill(ell(CX, 27.5, 3.4, 4.2), lambda x, y: (band if y in (26, 29) else d if x > 14 else c))

    def arms(self, c=SKIN, d=SKIN_D, blade=None, spike=SKIN_DD):
        """Brazos de mantis plegados delante del pecho: muslo hacia abajo y la hoja que sube."""
        for sx in (-1, 1):
            col = c if sx < 0 else d
            # muslo grueso: del hombro hacia fuera y abajo, hasta el codo
            self.fill(lambda x, y, sx=sx: 18.5 <= y <= 25.5 and 2.6 + (y - 18.5) * 0.45 <= sx * (x - CX) <= 4.6 + (y - 18.5) * 0.45, col)
            # la hoja, plegada contra el muslo, que sube hasta la barbilla con sus púas por dentro
            self.fill(lambda x, y, sx=sx: 17 <= y <= 25.5 and 1.2 + (y - 17) * 0.45 <= sx * (x - CX) <= 2.6 + (y - 17) * 0.45, blade or (SK_L if sx < 0 else SKIN))
            for y in (19, 21, 23):
                self.p(int(CX + sx * (1.2 + (y - 17) * 0.45)) - (1 if sx < 0 else 0), y, spike)
            self.p(int(CX + sx * 6.5) - (1 if sx < 0 else 0), 25, SKIN_DD)              # codo

    def body(self, legs=(SKIN, SKIN_D), abdomen=(SKIN, SKIN_D, SKIN_DD), thorax=(SKIN, SKIN_D)):
        self.legs(*legs)
        self.abdomen(*abdomen)
        self.thorax(*thorax)

    def done(self):
        self.s.outline(width=3)
        return self.s.image()


# ================================================================ en detalle (zoom de 64 px)
# ---------------------------------------------------------------- Tribu
def tribu():
    M = Mantis(oy=4)
    M.antennae()
    M.body()
    # faldón de hierba trenzada en el abdomen, con flecos
    M.fill(lambda x, y: 25 <= y <= 27 and abs(x - CX) <= 3.6, lambda x, y: MUD[1] if x < 14 else MUD[3])
    for x in (9, 11, 13, 15):
        M.p(x, 28, MUD[2] if x < 14 else MUD[3])
    M.arms()
    M.head()
    # pintura de barro en la frente y collar de gotas de resina
    M.p(12, 5, MUD[2]); M.p(13, 5, MUD[2]); M.p(12, 7, MUD[3]); M.p(13, 7, MUD[3])
    for x, c in ((11, RESIN[1]), (12, RESIN[2]), (13, RESIN[1]), (14, RESIN[3])):
        M.p(x, 18, c)
    # una piedra de río atrapada en la hoja, como presa
    M.fill(ell(19, 25.5, 1.6, 1.4), lambda x, y: MUD[0] if x < 19 else MUD[2])
    return M.done()


# ---------------------------------------------------------------- Metales
def metales():
    M = Mantis(oy=4)
    M.antennae()
    M.body()
    # peto de placas de resina en hexágono
    M.fill(ell(CX, 21.5, 2.8, 3.3), lambda x, y: RESIN[1] if (x + y) % 3 else RESIN[3])
    M.fill(lambda x, y: 24.5 <= y <= 25.5 and abs(x - CX) <= 3.4, BRONZE[2])     # cinto de metal
    # las hojas de los brazos, forradas de metal afilado
    M.arms(blade=BRONZE[1], spike=BRONZE[3])
    for sx in (-1, 1):
        M.p(int(CX + sx * 2.3), 18, BRONZE[0])
    M.head()
    # casco de metal en punta sobre la frente
    M.fill(lambda x, y: M.head_shape(x, y) and y <= 5.5 and abs(x - CX) <= 4, lambda x, y: BRONZE[0] if x < 12 else BRONZE[2])
    M.p(12, 2, BRONZE[1]); M.p(13, 2, BRONZE[2])
    return M.done()


# ---------------------------------------------------------------- Industrial
def industrial():
    M = Mantis(oy=6, w=27)
    # capullo de seda a la espalda (como los de su colmena fábrica), con tubo
    M.fill(ell(19.5, 16, 2.8, 4.6), lambda x, y: SILK[0] if x < 19 else SILK[1] if (y % 2) else SILK[2])
    M.r(19, 10, 20, 11, MUD[3]); M.p(20, 9, MUD[4])                # el cabo de seda
    M.antennae()
    M.body(abdomen=(MUD[2], MUD[3], MUD[4]))
    M.thorax(MUD[3], MUD[4])
    M.line([(17, 18), (15, 20), (14, 22)], RESIN[3])               # tubo del capullo al pecho
    M.arms()
    M.head(eyes=True)
    # anteojos de latón sobre los ojos compuestos, con correa
    M.r(6, 4, 19, 4, MUD[4])
    for cx in (5.0, 20.0):
        M.fill(lambda x, y, cx=cx: 1.6 <= math.hypot(x - cx, y - 7.5) <= 2.9 and y < 9.5, BRONZE[1])
    M.p(4, 8, RESIN[0]); M.p(19, 8, RESIN[0])
    # llave de barro cocido en la hoja
    M.r(19, 24, 22, 24, MUD[3]); M.r(22, 23, 22, 25, MUD[4])
    return M.done()


# ---------------------------------------------------------------- Electrónica
def electronica():
    M = Mantis(oy=4)
    M.antennae(tip=LIME)
    M.body()
    # chaleco de cristal verde con ventanas en cuadrícula (como sus prismas)
    M.fill(ell(CX, 21.5, 2.8, 3.3), lambda x, y: GLASS[3])
    M.fill(ell(CX, 27.5, 3.5, 4.3), lambda x, y: GLASS[3] if y not in (26, 29) else "#1e3a24")
    for x, y in ((11, 20), (13, 20), (11, 22), (13, 22), (11, 25), (13, 25), (10, 27), (12, 27), (14, 27), (11, 30), (13, 30)):
        M.p(x, y, LIME if (x + y) % 4 else GLASS[1])
    M.arms()
    M.head()
    # auricular de luz en el ojo y una tablilla encendida en la hoja
    M.p(22, 9, LIME); M.p(22, 10, GLASS[2])
    M.r(18, 23, 21, 26, "#1e3a24"); M.r(19, 24, 20, 25, LIME); M.p(19, 24, GLASS[0])
    return M.done()


# ---------------------------------------------------------------- Átomo
def atomo():
    M = Mantis(oy=4)
    M.antennae()
    M.body(abdomen=(CHITIN[1], CHITIN[3], CHITIN[4]))
    # caparazón de reactor en huevo sobre el abdomen, juntura en zigzag y dos ranuras que brillan
    M.fill(ell(CX, 27.5, 3.6, 4.4), lambda x, y: CHITIN[0] if x < 12 else CHITIN[1] if x < 15 else CHITIN[2])
    for x in range(9, 17):
        M.p(x, 27 + (x % 2), CHITIN[4])
    M.r(11, 24, 11, 25, LIME); M.r(14, 24, 14, 25, LIME)
    M.thorax(CHITIN[0], CHITIN[2])
    M.p(12, 21, LIME); M.p(13, 21, GLASS[1])                         # núcleo en el pecho
    M.arms(blade=CHITIN[0], spike=CHITIN[3])
    M.head()
    # hombreras de quitina pálida con ranura de luz
    for sx in (-1, 1):
        M.r(int(CX + sx * 3.5) - 1, 18, int(CX + sx * 3.5), 18, CHITIN[1] if sx < 0 else CHITIN[3])
    return M.done()


# ---------------------------------------------------------------- Espacial
def espacial():
    M = Mantis(oy=4, ox=1, w=27)
    # casco de cristal en huevo, alto, con las antenas fuera por dos fundas
    M.fill(ell(CX, 9, 10.4, 8.6), lambda x, y: "#e2f6ec" if math.hypot(x - 7, y - 4) < 3 else "#b6e0cc" if x < 18 else "#94c8b0")
    M.fill(lambda x, y: 0.8 <= ((x - CX) / 10.4) ** 2 + ((y - 9) / 8.6) ** 2 <= 1 and x < 8 and y < 8, "#f6fffa")
    for sx in (-1, 1):
        M.line([(CX + sx * 4, 1), (CX + sx * 6, -2), (CX + sx * 7.5, -3)], CHITIN[3])
        M.p(int(CX + sx * 7.5) - (1 if sx < 0 else 0), -3, CYAN[1])
    suit, suit_d = CHITIN[1], CHITIN[3]
    M.body(legs=(suit, suit_d), abdomen=(suit, suit_d, CHITIN[4]), thorax=(suit, suit_d))
    M.r(9, 24, 9, 31, CYAN[1]); M.r(16, 24, 16, 31, CYAN[2])         # dos franjas cian (su nave)
    M.r(10, 17, 15, 18, BRONZE[2]); M.r(10, 17, 15, 17, BRONZE[1])   # aro del casco
    M.arms(suit, suit_d, blade=CHITIN[0], spike=CYAN[2])
    M.head()
    # gusano de compañía enroscado en el hombro (como los que llevan su nave)
    M.line([(18, 18), (19, 17), (21, 17), (22, 19), (21, 21), (19, 21)], WORM[1], 2)
    M.p(18, 18, WORM[0]); M.p(19, 21, WORM[3]); M.p(22, 18, WORM[2])
    return M.done()


# ---------------------------------------------------------------- Galáctica
def galactica():
    M = Mantis(oy=4, ox=3, w=28, h=37)
    # alas de cristal abiertas detrás, con venas de resina: ya no caminan, vuelan
    for sx in (-1, 1):
        ang = sx * 0.75                      # alas largas que suben en V desde los hombros
        cx, cy = CX + sx * 8.5, 15.5

        def wing(x, y, cx=cx, cy=cy, ang=ang):
            c, s = math.cos(ang), math.sin(ang)
            u, v = (x - cx) * c + (y - cy) * s, -(x - cx) * s + (y - cy) * c
            return (u / 2.6) ** 2 + (v / 8.5) ** 2 <= 1
        M.fill(wing, lambda x, y, sx=sx: GLASS[0] if sx * (x - CX) > 9 else GLASS[1])
        M.line([(CX + sx * 3, 21), (CX + sx * 9, 15.5), (CX + sx * 14, 10)], RESIN[2])   # vena
    M.antennae(tip=LIME)
    # túnica de facetas que tapa las patas: ya no las necesita
    M.fill(lambda x, y: 18 <= y <= 30 and abs(x - CX) <= 2.6 + (y - 18) * 0.3,
           lambda x, y: GLASS[3] if (x + y // 2) % 3 == 0 else GLASS[2] if x < 14 else "#3e8a48")
    M.fill(lambda x, y: 29.5 <= y <= 30.5 and abs(x - CX) <= 6, RESIN[1])
    M.r(12, 16, 13, 18, SKIN_D)
    M.arms(blade=CHITIN[0], spike=RESIN[2])
    M.head()
    # orbe de luz lima entre las hojas y diadema de facetas
    M.fill(ell(CX, 25, 1.6, 1.6), lambda x, y: "#f4ffd0" if x < CX and y < 25 else LIME)
    for x in (10, 12, 13, 15):
        M.p(x, 4, LIME if x in (12, 13) else RESIN[1])
    # flota: luz debajo
    M.fill(lambda x, y: 33.5 <= y <= 34.5 and abs(x - CX) <= 3, LIME)
    return M.done()


DETALLE = [("tribu", tribu), ("metales", metales), ("industrial", industrial), ("electronica", electronica),
           ("atomo", atomo), ("espacial", espacial), ("galactica", galactica)]


# ================================================================ en pequeño (zoom de 32 px), a mano
PAL = {
    "L": "#8cc866", "s": "#6ab04a", "S": "#4e8a36", "D": "#36662a", "e": "#202a20", "E": "#4a5c4a",
    "m": "#cca274", "M": "#88643e",                                 # barro
    "r": "#f6cc66", "R": "#b47e2c",                                 # resina
    "o": "#d0a050", "O": "#6e4a1e",                                 # bronce
    "k": "#fbfaf2", "K": "#bcb8a8",                                 # seda
    "g": "#56aa58", "G": "#2e6e3c", "l": "#d0ff70",                 # cristal y lima
    "c": "#eef6c4", "C": "#acc872", "H": "#88a656",                 # quitina pálida
    "q": "#60f4ff", "b": "#b6e0cc", "B": "#e2f6ec",                 # cian y casco
    "w": "#d898a8", "W": "#7e4e60",                                 # gusano
    "a": "#e0ffd4", "A": "#9ce686",                                 # alas
}

TRIBU = """
.s.......S.
..s.....S..
...LssssS..
.eesLssSee.
.eesssssee.
..ssssssS..
...ssDsS...
....sDS....
...sMrrS...
..s.mmM.S..
..s.mmMm...
.s.s.M.S.S.
.s.s...S.S.
...........
"""

METALES = """
.s.......S.
..s.oooS.S.
...LooosS..
.eesLssSee.
.eesssssee.
..ssssssS..
...ssDsS...
....sDS....
..ororRoR..
..o.ORO.O..
..s.ssSS...
.s.s.S.S.S.
.s.s...S.S.
...........
"""

INDUSTRIAL = """
..........M.
.s.......Skk
..s.....Skkk
...LssssSkKK
.oesLssSeoKK
.eosssssoeKK
..ssssssS.K.
...ssDsS....
....sDS.....
...sMMMSMM..
..s.mmMS.M..
..s.mmMM....
.s.s.M.S.S..
.s.s...S.S..
............
"""

ELECTRONICA = """
l.........l
.s.......S.
..s.....S..
...LssssS..
.eesLssSee.
.eesssssee.
..ssssssS..
...ssDsS...
....sDS....
...sGlGS.Gl
..s.GGlS.G.
..s.lGGS...
.s.s.G.S.S.
.s.s...S.S.
...........
"""

ATOMO = """
.s.......S.
..s.....S..
...LssssS..
.eesLssSee.
.eesssssee.
..ssssssS..
...ssDsS...
...ccDCC...
...cclCC...
..c.cCcHC..
..s.lcHl...
..s.cCCH...
.s.s.H.S.S.
.s.s...S.S.
...........
"""

ESPACIAL = """
.H.........H.
..HBbbbbbbH..
..BbLssssSb..
.BeesLssSeeb.
.beesssssee.b
.bbssssssSbb.
..bbssDsSbb..
....oooooww..
....cHCqC.w..
...cqcCqCww..
...c.cCqC....
...c.cCCH....
..c.c.H.H.H..
..c.c...H.H..
.............
"""

GALACTICA = """
...l.........l..
....s.......S...
.....s.....S....
.aA...LssssS..Aa.
aAA.eesLssSee.AAa
aAA.eesssssee.AAa
aAA..ssssssS..AAa
.aA...ssDsS...Aa.
..a....sDS....a..
.....csgGgS.....
....c.gglgG.H...
......ggGgg.....
.....ggGgGgG....
.....rrrrrrr....
......lllll.....
................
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
