"""Personas reptilianas (raza «reptilian»), en pequeño y en detalle, de frente como las demás razas.
Lo que las distingue es la forma: cráneo ancho con los ojos saliendo a los lados (ámbar, pupila en
ranura, ceja de escama), hocico que viene hacia delante con dos agujeros de nariz, boca ancha con
colmillos y mandíbula clara, cresta de escamas por el centro del cráneo, cuello grueso, panza de
placas claras a franjas, tres garras, piernas gruesas de pie ancho y la cola, que asoma por detrás de
las piernas y descansa en el suelo. La ropa usa los colores de sus edificios (reptilianos.py): adobe,
basalto, ámbar, lava, hueso con musgo, los paneles azules del búnker y el cristal del cráter."""
import math
from draw import Spr

SK_L, SKIN, SKIN_D, SKIN_DD, BEL_L, BEL_D = "#6aac52", "#4a8a3a", "#36682a", "#24481c", "#c4d488", "#9cae64"  # skin[0]; panza
EYE, EYE_W, PUPIL = "#e0c030", "#fff0b8", "#2a1a10"                      # eyeColors[0]; brillo y ranura fijos
ADOBE = ["#f4d29c", "#e2b478", "#c8945a", "#a87440", "#80562e"]
BASALT = ["#7a7276", "#5e575e", "#48424a", "#343036", "#242026"]
AMBER = ["#fff0b8", "#ffc860", "#f09838", "#c06a24", "#7a3a14"]
LAVA = ["#fff4b0", "#ffc040", "#ff7a20", "#d03a10", "#801c0c"]
BONE = ["#fff6e0", "#f0dcb4", "#dcc08e", "#bc9e6e", "#8e7450"]
MOSS = ["#a8cc64", "#7aa648"]
COPPER = ["#f6c27a", "#d8904a", "#a8642e", "#6e3e1c"]
LEATHER = ["#9a6a42", "#7a4e2e", "#58361e"]
PANEL = ["#8aa8e8", "#4a6ab8", "#2a3e7a", "#1a2450"]
GLASS = ["#eef8fa", "#c8e8f0", "#98c8d8"]
OCHRE = "#d88a3a"
CX = 13


def ell(cx, cy, rx, ry):
    return lambda x, y: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1


def lr(light, dark):
    """Color de un lado u otro del cuerpo (la luz viene de la izquierda)."""
    return lambda x, y: light if x < CX else dark


class Lizard:
    """Cuerpo de frente en coordenadas de diseño (27 × 34); `ox`, `oy` dejan sitio a lo que sobresale."""

    def __init__(self, ox=0, oy=2, w=27, h=34):
        self.s = Spr(w + ox, h + oy)
        self.ox, self.oy = ox, oy

    def p(self, x, y, c):
        self.s.set(x + self.ox, y + self.oy, c)

    def r(self, x0, y0, x1, y1, c):
        self.s.rect(x0 + self.ox, y0 + self.oy, x1 + self.ox, y1 + self.oy, c)

    def fill(self, f, c):
        ox, oy = self.ox, self.oy
        self.s.fill(lambda x, y: f(x - ox, y - oy), (lambda x, y: c(x - ox, y - oy)) if callable(c) else c)

    def line(self, pts, c, w=1):
        """Polilínea gruesa; `w` puede ser una lista (grosor en cada punto)."""
        ws = w if isinstance(w, (list, tuple)) else [w] * len(pts)
        for i, ((ax, ay), (bx, by)) in enumerate(zip(pts, pts[1:])):
            n = int(max(abs(bx - ax), abs(by - ay)) * 2) + 1
            for s in range(n + 1):
                t = s / n
                x, y = ax + (bx - ax) * t, ay + (by - ay) * t
                rad = max(0.5, (ws[i] + (ws[i + 1] - ws[i]) * t) / 2)
                self.fill(lambda px, py, x=x, y=y, rad=rad: math.hypot(px - x, py - y) <= rad,
                          c(x, y) if callable(c) else c)

    # ------------------------------------------------------------ cuerpo
    def crest(self, tip=None, cols=(SKIN_DD, SKIN_D, SKIN_D)):
        """Cresta de escamas por el centro del cráneo, de la frente a la nuca."""
        for i, y in enumerate((-1, 1.5, 4)):
            h = 3.2 - i * 0.5
            self.fill(lambda x, y0, y=y, h=h: y <= y0 <= y + h and abs(x - CX) <= (y0 - y) * 0.45 + 0.2,
                      tip if tip and i == 0 else cols[i])

    def tail(self, c=SKIN, d=SKIN_D):
        """Cola que asoma por detrás de las piernas y descansa en el suelo, a la derecha."""
        self.line([(15, 26), (19, 30), (22.5, 32.2), (26, 32.8)], lambda x, y: d if y > 30.5 else c, [4, 3.4, 2.4, 1.2])

    def legs(self, c=SKIN, d=SKIN_D, foot=SKIN_D, claw=SKIN_DD):
        for sx in (-1, 1):
            self.line([(CX + sx * 2.8, 26), (CX + sx * 4.2, 29.5), (CX + sx * 3.5, 32)], c if sx < 0 else d, [4, 3.4, 3])
            fx = int(CX + sx * 3.5)
            self.r(fx - 2, 33, fx + 1, 33, foot)                       # pie ancho
            for dx in (-2, 0):
                self.p(fx + dx + (1 if sx > 0 else 0), 33, claw)       # garras

    def torso(self, c=None, d=None):
        """Torso ancho con la panza de placas; con `c`, ropa que lo tapa (sin panza)."""
        def shade(x, y):
            if c:
                return c if x < CX else d
            if abs(x - CX) <= 2.6:
                return BEL_D if int(y) % 3 == 0 else BEL_L
            return SK_L if x < CX - 3 and y < 21 else SKIN if x < CX else SKIN_D
        self.fill(ell(CX, 21.5, 5.8, 5.6), shade)
        self.fill(lambda x, y: 14 <= y <= 17 and abs(x - CX) <= 4,
                  lambda x, y: BEL_L if abs(x - CX) <= 2 else SKIN if x < CX else SKIN_D)   # cuello grueso

    def arm(self, sx, c=None, claw=SKIN_DD):
        col = c or (SKIN if sx < 0 else SKIN_D)
        self.line([(CX + sx * 5.2, 18), (CX + sx * 7, 22), (CX + sx * 6.8, 25)], col, [3.2, 2.8, 2.4])
        for dx in (-1, 0, 1):
            self.p(int(CX + sx * 6.8) + dx, 26, claw)                  # tres garras

    def arms(self, c=None, d=None):
        self.arm(-1, c)
        self.arm(1, d)

    def head(self, eyes=True):
        """Cráneo ancho con los ojos saliendo a los lados y el hocico que viene hacia nosotros."""
        def shade(x, y):
            if x > CX + 3:
                return SKIN_D
            return SK_L if abs(x - CX + 1) < 2.2 and y < 10 else SKIN
        self.fill(ell(CX, 6.5, 5.2, 4.2), shade)
        # hocico ancho, más claro en la punta (es lo más cercano)
        self.fill(lambda x, y: 8 <= y <= 13.5 and abs(x - CX) <= 4.6 - (y - 8) * 0.12,
                  lambda x, y: SK_L if 8 <= y <= 10 and abs(x - CX) < 2 else SKIN_D if x > CX + 2.5 else SKIN)
        self.p(11, 11, SKIN_DD); self.p(15, 11, SKIN_DD)                # nariz
        # boca ancha que sube en las comisuras, colmillos y mandíbula clara
        self.r(9, 13, 17, 13, SKIN_DD); self.p(8, 12, SKIN_DD); self.p(18, 12, SKIN_DD)
        self.r(10, 14, 16, 14, BEL_L)
        self.p(10, 14, BONE[0]); self.p(16, 14, BONE[0])
        for ex in (7, 19):
            self.fill(ell(ex + 0.5, 5.5, 2.6, 2.6), SKIN if ex < CX else SKIN_D)    # bulto del ojo
            self.r(ex - 1, 3, ex + 1, 3, SKIN_D)                               # ceja de escama
            if eyes:
                self.r(ex - 1, 4, ex + 1, 6, EYE)
                self.p(ex - 1, 4, EYE_W)
                self.r(ex, 4, ex, 6, PUPIL)

    def body(self, tail=(SKIN, SKIN_D), legs=None, torso=(None, None), arms=(None, None)):
        self.tail(*tail)
        self.legs(*(legs or ()))
        self.torso(*torso)
        self.arms(*arms)

    def done(self):
        self.s.outline(width=3)
        return self.s.image()


# ================================================================ en detalle (zoom de 64 px)
# ---------------------------------------------------------------- Tribu
def tribu():
    L = Lizard(ox=3)
    L.line([(3.5, 2), (3.5, 33)], lambda x, y: ADOBE[3] if y % 5 else ADOBE[4], 1.4)       # lanza
    L.fill(lambda x, y: -1.5 <= y <= 3 and abs(x - 4) <= (y + 1.5) * 0.45, lambda x, y: BASALT[1] if x < 4 else BASALT[3])
    L.body()
    # taparrabos de piel con los bordes rotos y correa
    L.fill(lambda x, y: 24 <= y <= 27 and abs(x - CX) <= 5.2 and not (y >= 27 and int(x) % 3 == 0), lr(ADOBE[2], ADOBE[3]))
    L.r(8, 24, 18, 24, ADOBE[4])
    L.crest(tip=OCHRE)                                                  # barro ocre en la cresta
    L.head()
    for x, y in ((10, 16), (11, 17), (13, 17), (15, 17), (16, 16)):     # collar de dientes
        L.p(x, y, BONE[1] if x % 2 else BONE[3])
    return L.done()


# ---------------------------------------------------------------- Metales
def metales():
    L = Lizard(ox=4)
    L.body()
    # faldón de placas de cobre en dos hileras, con cinto
    L.fill(lambda x, y: 23.5 <= y <= 28.5 and abs(x - CX) <= 5.6,
           lambda x, y: COPPER[3] if int(y) in (23, 26) else COPPER[0 if x < CX - 2 else 1 if x < CX + 2 else 2] if int(x) % 3 else COPPER[3])
    # escudo redondo de adobe con una espiral, en el brazo izquierdo
    L.fill(ell(4, 22, 4.4, 4.6), lambda x, y: ADOBE[1] if x + y < 25 else ADOBE[2] if x + y < 28 else ADOBE[3])
    for a in range(0, 540, 30):
        rr = 0.4 + a / 540 * 3
        L.p(round(4 + rr * math.cos(math.radians(a))), round(22 + rr * math.sin(math.radians(a))), OCHRE)
    L.p(4, 22, BASALT[3])
    L.crest(cols=(SKIN_DD, SKIN_D, SKIN_D))
    L.r(12, 1, 14, 1, COPPER[1]); L.r(12, 4, 14, 4, COPPER[2])           # aros de metal en la cresta
    L.head()
    return L.done()


# ---------------------------------------------------------------- Industrial
def industrial():
    L = Lizard(ox=1, w=30)
    L.body()
    # mandil de cuero del pecho a las rodillas, con peto y tirantes
    L.fill(lambda x, y: 17.5 <= y <= 29 and abs(x - CX) <= 3.2 + max(0, y - 21) * 0.25,
           lambda x, y: LEATHER[0] if x < CX - 1 else LEATHER[1] if int(y) != 24 else LEATHER[2])
    L.line([(CX - 3, 18), (CX - 4.5, 15)], LEATHER[2]); L.line([(CX + 3, 18), (CX + 4.5, 15)], LEATHER[2])
    # tenazas en la mano derecha con un lingote al rojo
    L.line([(20, 26), (24, 29.5)], BASALT[2], 1.2); L.line([(20.5, 26), (25.5, 28.5)], BASALT[3], 1.2)
    L.fill(lambda x, y: 28.5 <= y <= 31 and 23 <= x <= 28, lambda x, y: LAVA[1] if y < 29.5 else LAVA[2] if x < 26.5 else LAVA[3])
    L.crest()
    L.head(eyes=False)
    # gafas ahumadas sobre los ojos, con correa por detrás de la cresta
    L.r(5, 4, 21, 4, BASALT[3])
    for ex in (7, 19):
        L.fill(ell(ex + 0.5, 5.5, 2.3, 2.3), BASALT[2])
        L.fill(ell(ex + 0.5, 5.5, 1.5, 1.5), "#3a3238")
        L.p(ex - 1, 4, BASALT[0])
    return L.done()


# ---------------------------------------------------------------- Electrónica
def electronica():
    L = Lizard(ox=3, w=29)
    # dos paneles azules a la espalda que asoman sobre los hombros (como el techo del búnker)
    for sx in (-1, 1):
        cx = CX + sx * 8.5
        L.fill(lambda x, y, cx=cx: 9 <= y <= 17 and abs(x - cx) <= 3 - (0 if y > 10 else 1),
               lambda x, y: PANEL[3] if int(x) % 3 == 0 or int(y) % 3 == 0 else PANEL[1] if y < 13 else PANEL[2])
        L.p(int(cx) - 1, 10, PANEL[0])
    L.body(torso=(BASALT[1], BASALT[2]))
    # chaleco de basalto con costura ámbar y bolsillos
    L.r(CX, 17, CX, 26, AMBER[2])
    L.r(9, 21, 11, 22, BASALT[3]); L.r(15, 21, 17, 22, BASALT[3])
    L.fill(lambda x, y: 24.5 <= y <= 26.5 and abs(x - CX) <= 5.4, BASALT[3])                 # cinto
    # pantalla ámbar en la garra izquierda
    L.r(1, 23, 6, 28, BASALT[4]); L.r(2, 24, 5, 27, AMBER[2]); L.r(2, 24, 3, 25, AMBER[1]); L.r(4, 26, 5, 26, AMBER[3])
    L.crest()
    L.head()
    L.p(21, 8, AMBER[1]); L.r(20, 9, 21, 9, BASALT[3])                  # auricular
    return L.done()


# ---------------------------------------------------------------- Átomo
def atomo():
    L = Lizard(ox=1, w=29)
    # aguja del reactor en la mano derecha: piedra negra en punta con su luz
    L.fill(lambda x, y: 5 <= y <= 32 and abs(x - 22) <= 0.6 + (y - 5) * 0.03 + (1.4 if y < 9 else 0) * (y - 5) / 4,
           lambda x, y: BASALT[2] if x < 22 else BASALT[3])
    L.r(21, 7, 22, 8, AMBER[2]); L.p(21, 7, AMBER[1])
    suit, suit_d = BASALT[2], BASALT[3]
    L.body(tail=(SKIN, SKIN_D), legs=(suit, suit_d, BASALT[4], BASALT[4]), torso=(suit, suit_d), arms=(suit, suit_d))
    # franjas ámbar a los lados y ojo de reactor en el pecho
    L.r(9, 18, 9, 26, AMBER[2]); L.r(17, 18, 17, 26, AMBER[3])
    L.fill(ell(CX, 21, 2, 1.4), AMBER[1]); L.r(CX, 20, CX, 22, PUPIL)
    L.r(8, 26, 18, 26, BASALT[4])
    L.head()
    # placa de metal sobre la cresta, con una luz
    L.fill(lambda x, y: -0.5 <= y <= 6 and abs(x - CX) <= 1.5 + (y + 0.5) * 0.2, lr(BASALT[0], BASALT[2]))
    L.p(CX, 1, AMBER[1]); L.p(CX, 2, AMBER[2])
    return L.done()


# ---------------------------------------------------------------- Espacial
def espacial():
    L = Lizard(ox=1, w=31)
    # armadura de hueso por vértebras con bandas de musgo (como su torre) y la cola enfundada
    L.tail(BONE[1], BONE[3])
    for x in (18, 21, 24):
        L.p(x, 30 + (x - 18) // 3, MOSS[1])
    L.legs(BONE[1], BONE[3], BONE[4], BASALT[3])
    L.torso(BONE[1], BONE[2])
    for y in (19, 22, 25):
        L.fill(lambda x, y0, y=y: int(y0) == y and abs(x - CX) <= 5.6, MOSS[1] if y != 25 else MOSS[0])
    L.r(CX, 17, CX, 26, BONE[3])
    L.arms(BONE[1], BONE[2])
    # hombreras con púas (las de la torre)
    for sx in (-1, 1):
        cx = CX + sx * 5.5
        L.fill(ell(cx, 17, 2.6, 1.8), BONE[0] if sx < 0 else BONE[2])
        L.line([(cx + sx * 1.5, 16), (cx + sx * 3.5, 14)], BONE[3], [1.6, 1])
    # arma corta de basalto con boca ámbar en la mano derecha
    L.r(18, 25, 24, 27, BASALT[2]); L.r(18, 25, 24, 25, BASALT[1]); L.r(19, 28, 20, 29, BASALT[3])
    L.r(25, 25, 25, 27, AMBER[2]); L.p(25, 26, AMBER[1])
    # casco abierto: aro de hueso alrededor del cráneo, con el hocico fuera
    L.fill(lambda x, y: 0.75 <= ((x - CX) / 7.2) ** 2 + ((y - 6) / 5.6) ** 2 <= 1 and y < 11, lr(BONE[0], BONE[3]))
    L.crest(cols=(BONE[3], BONE[3], BONE[4]))
    L.head()
    return L.done()


# ---------------------------------------------------------------- Galáctica
def galactica():
    L = Lizard(ox=4, oy=4, w=31)
    # cúpula de cristal sobre los hombros (como la del cráter): un arco de luz detrás de la cabeza
    L.fill(lambda x, y: 0.82 <= ((x - CX) / 11) ** 2 + ((y - 11) / 13) ** 2 <= 1 and y < 18,
           lambda x, y: GLASS[0] if x < CX - 4 and y < 6 else GLASS[1] if x < CX + 4 else GLASS[2])
    # cetro con un ojo de pupila en ranura, en la mano izquierda
    L.line([(1, 7), (1, 33)], BASALT[3], 1.4)
    L.fill(ell(1, 5, 2.2, 2.2), lambda x, y: AMBER[1] if y < 5 else AMBER[2]); L.r(1, 4, 1, 6, PUPIL)
    L.tail(SKIN, SKIN_D)
    # manto de basalto hasta el suelo, con vetas de lava
    L.fill(lambda x, y: 17 <= y <= 33 and abs(x - CX) <= 5 + (y - 17) * 0.25,
           lambda x, y: BASALT[1] if x < CX - 1 else BASALT[2] if x < CX + 3 else BASALT[3])
    for pts in (((CX - 2, 19), (CX - 3, 24), (CX - 1, 28), (CX - 3, 33)), ((CX + 3, 21), (CX + 2, 26), (CX + 4, 32))):
        L.line(pts, LAVA[2])
    L.fill(lambda x, y: 31.5 <= y <= 33 and abs(x - CX) <= 9, LAVA[3])                         # bajo encendido
    L.torso(BASALT[1], BASALT[3])
    L.fill(lambda x, y: 14 <= y <= 17 and abs(x - CX) <= 2, BEL_L)                            # cuello
    L.arms(BASALT[1], BASALT[3])
    L.fill(ell(CX, 20, 1.6, 1.6), LAVA[1]); L.p(CX - 1, 19, LAVA[0])                         # broche de lava
    L.head()
    L.crest(cols=(LAVA[1], LAVA[2], LAVA[3]))                                                 # cresta encendida
    return L.done()


DETALLE = [("tribu", tribu), ("metales", metales), ("industrial", industrial), ("electronica", electronica),
           ("atomo", atomo), ("espacial", espacial), ("galactica", galactica)]


# ================================================================ en pequeño (zoom de 32 px), a mano
PAL = {
    "L": SK_L, "s": SKIN, "S": SKIN_D, "D": SKIN_DD, "b": BEL_L, "B": BEL_D, "e": EYE, "p": PUPIL,
    "m": ADOBE[2], "M": ADOBE[4], "w": ADOBE[3], "c": OCHRE,
    "n": BASALT[2], "N": BASALT[3], "x": BASALT[4],
    "o": COPPER[1], "O": COPPER[3],
    "a": LEATHER[0], "A": LEATHER[2],
    "f": LAVA[1], "F": LAVA[3],
    "y": AMBER[2], "Y": AMBER[1],
    "k": BONE[1], "K": BONE[3], "g": MOSS[1],
    "P": PANEL[1], "Q": PANEL[3],
    "q": GLASS[1], "G": GLASS[2],
}

TRIBU = """
n......c......
n.....cLs.....
w..sLLssSS....
w.epLsssSpe...
w..sLsssSS....
w...LsssS.....
w..DDDDDDD....
w..kbbbbbk....
w..sskkkSS....
wssssbBbsSS...
ws..sbbbS.S...
w...mmmmM.S...
w...sMmMS.....
w...sS.sS.SS..
w..sSS.SSSSSD.
"""

METALES = """
.......c......
......oLo.....
...sLLssSS....
..epLsssSpe...
...sLsssSS....
....LsssS.....
...DDDDDDD....
...bbbbbbb....
.mm.ssbbSS....
mmcmsbBbsSS...
mcwmsbbbS.S...
.mm.oOoOO.S...
....oOoOO.....
....sS.sS.SS..
...sSS.SSSSSD.
"""

INDUSTRIAL = """
.......c.......
......cLs......
...sLLssSS.....
..NnNsssNnN....
...sLsssSS.....
....LsssS......
...DDDDDDD.....
...bbbbbbb.....
...sAaaASS.....
.sssaaaasSS....
.s..aaaaS.S....
....aaAaS..N...
....aaaaS...ff.
....sS.sS.SFF..
...sSS.SSSSSD..
"""

ELECTRONICA = """
.......c......
......cLs.....
...sLLssSS....
..epLsssSpe...
.P.sLsssSS.P..
PP..LsssS..PP.
QP.DDDDDDD.PQ.
PQ.bbbbbbb.QP.
...snnynNS....
.ssnnnynNSS...
.s..nnynN.S...
NYy.NNNNN.S...
Nyy.sSsSS.....
....sS.sS.SS..
...sSS.SSSSSD.
"""

ATOMO = """
.......Y......
......nnN.....
...sLnnNSS..Y.
..epLsssSpe.y.
...sLsssSS..N.
....LsssS...N.
...DDDDDDD..N.
...bbbbbbb..N.
...nnnnnNN..N.
.nnnyYynNNN.N.
.n..ynnyN.N.N.
....ynnyN...N.
....nNnNN.....
....nN.nN.SS..
...xxx.xxxSSD.
"""

ESPACIAL = """
......KcK.......
.....kcLsK......
..kksLLssSKK....
.kepLsssSpeK....
..ksLsssSSK.....
...kLsssSK......
...DDDDDDD......
...bbbbbbb......
.KkkkkKkkkKK....
kkkkkkKkkkkK....
.k..gggggKkNNNy.
....kkKkK...N...
....kKkKK.......
....kK.kK.KK....
...kKK.KKKKKg...
"""

GALACTICA = """
....GGGGGGG.....
..GG...fF..GG...
.G..sLLffSS..G..
G..epLsssSpe..G.
G...sLsssSS...G.
G....LsssS....G.
.G..DDDDDDD..G..
..G.bbbbbbb.G...
....nnnfnNN.....
..nnnnnfnnnNN...
..n..nnnfNN.N...
.....nnfnnNN....
....nnnnfnNN....
....nnnnnfNN.SS.
...FFFFFFFFFSSSD
"""


def mini(txt):
    rows = txt.strip("\n").split("\n")
    w = max(len(r) for r in rows)
    s = Spr(w + 2, len(rows) + 2)                                       # 1 px de margen para el contorno
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch not in ". ":
                s.set(x + 1, y + 1, PAL[ch])
    s.outline()
    return s.image()


PEQUENOS = [(n, (lambda t=t: mini(t))) for n, t in (
    ("tribu", TRIBU), ("metales", METALES), ("industrial", INDUSTRIAL), ("electronica", ELECTRONICA),
    ("atomo", ATOMO), ("espacial", ESPACIAL), ("galactica", GALACTICA))]
