"""Personas en detalle (para el zoom cercano): un cuerpo común y, encima, pelo y ropa de cada etapa."""
import sys
from PIL import Image
from draw import Spr, tri_inside, hexc


SKIN, SKIN_D = "#d9a47c", "#b8835e"          # se cambian por los de cada persona
HAIR, HAIR_L = "#5a3a1a", "#7a5228"
IRIS = "#3a6ab0"                              # races.json human eyeColors[0]
EYE_D, WHITE = "#1a1410", "#ffffff"
MOUTH = "#8e5a3e"


def ellipse(s, cx, cy, rx, ry, col):
    s.fill(lambda x, y: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, col)


class Person:
    def __init__(self, oy=0, w=24, h=33):
        self.s = Spr(w, h + oy)
        self.oy = oy

    def r(self, x0, y0, x1, y1, c):
        self.s.rect(x0, y0 + self.oy, x1, y1 + self.oy, c)

    def p(self, x, y, c):
        self.s.set(x, y + self.oy, c)

    def body(self, arms=SKIN, legs=SKIN, torso=SKIN):
        o = self.oy
        # piernas y pies
        self.r(9, 24, 11, 29, legs); self.r(13, 24, 15, 29, legs)
        self.r(11, 24, 11, 29, SKIN_D if legs == SKIN else legs)
        # brazos y manos
        self.r(6, 16, 7, 23, arms); self.r(17, 16, 18, 23, arms)
        self.r(7, 16, 7, 23, SKIN_D if arms == SKIN else arms)
        self.r(5, 24, 7, 25, SKIN); self.r(17, 24, 19, 25, SKIN)
        self.p(7, 25, SKIN_D); self.p(19, 25, SKIN_D)
        # torso
        self.r(8, 15, 16, 23, torso)
        self.r(15, 15, 16, 23, SKIN_D if torso == SKIN else torso)
        # cuello
        self.r(11, 13, 13, 15, SKIN_D)

    def head(self):
        o = self.oy
        ellipse(self.s, 12.5, 7.5 + o, 6, 6, lambda x, y: SKIN if x < 15 else SKIN_D)
        self.r(5, 7, 5, 9, SKIN); self.r(19, 7, 19, 9, SKIN_D)  # orejas
        # ojos grandes: pestaña, iris con brillo
        for ex in (8, 14):
            self.r(ex, 7, ex + 2, 7, EYE_D)
            self.r(ex, 8, ex + 2, 9, IRIS)
            self.p(ex + 1, 8, EYE_D); self.p(ex + 1, 9, EYE_D)
            self.p(ex, 8, WHITE)
        self.p(12, 10, SKIN_D)                  # nariz
        self.r(11, 12, 13, 12, MOUTH)           # boca

    def feet(self, col, sole=None):
        self.r(8, 29, 11, 30, col); self.r(13, 29, 16, 30, col)
        if sole:
            self.r(8, 30, 11, 30, sole); self.r(13, 30, 16, 30, sole)

    def done(self):
        self.s.outline(width=3)
        return self.s.image()


# ---------------------------------------------------------------- Tribu
def tribu():
    P = Person()
    # pelo largo por detrás
    P.r(5, 4, 19, 17, HAIR)
    P.body()
    P.head()
    # flequillo y raya
    ellipse(P.s, 12.5, 4.5, 6.6, 3.6, lambda x, y: HAIR_L if x < 11 and y < 4 else HAIR)
    P.r(6, 4, 7, 6, HAIR); P.r(17, 4, 18, 6, HAIR)
    # túnica de piel con correa cruzada
    tan, leather, dark = "#c4955a", "#9a6a3a", "#6e4626"
    P.r(8, 16, 16, 22, tan)
    P.r(15, 16, 16, 22, "#a87c48")
    P.r(14, 15, 16, 15, SKIN)               # hombro al aire
    for i in range(8):
        P.p(8 + i, 15 + i, leather)
        P.p(9 + i, 15 + i, dark)
    P.r(10, 17, 11, 19, "#c2beb6"); P.p(10, 17, "#e4e2dc"); P.p(11, 19, "#8a857e")  # cuchillo de piedra
    P.r(8, 22, 16, 22, "#3a2a22")           # cinturón
    for x in range(8, 17):                  # falda de bordes rotos
        P.r(x, 23, x, 24 + (x % 3 == 0) + (x % 4 == 1), tan if x < 15 else "#a87c48")
    P.feet(dark)
    P.r(8, 28, 11, 28, leather); P.r(13, 28, 16, 28, leather)
    return P.done()


# ---------------------------------------------------------------- Metales
def metales():
    P = Person()
    P.r(6, 4, 18, 14, HAIR)
    P.body()
    P.head()
    ellipse(P.s, 12.5, 4.2, 6.5, 3.4, lambda x, y: HAIR_L if x < 11 and y < 4 else HAIR)
    for x, y in ((5, 2), (6, 1), (4, 4), (18, 1), (19, 2), (20, 5)):   # mechones sueltos
        P.p(x, y, HAIR)
    P.r(6, 4, 7, 7, HAIR); P.r(17, 4, 18, 8, HAIR)
    # top corto de tela, roto abajo
    cloth, cloth_d = "#5a7a9a", "#425d78"
    P.r(8, 15, 16, 18, cloth); P.r(15, 15, 16, 18, cloth_d)
    for x in (8, 10, 11, 14, 16):
        P.p(x, 19, cloth if x < 15 else cloth_d)
    P.r(6, 16, 7, 17, cloth); P.r(17, 16, 18, 17, cloth_d)  # mangas rotas
    P.p(12, 21, SKIN_D)                     # ombligo
    P.r(8, 22, 16, 22, "#3a2a22"); P.p(12, 22, "#d4a84a")   # cinturón con hebilla
    for x in range(8, 17):
        P.r(x, 23, x, 24 + (x % 3 == 1) + (x % 5 == 0), cloth if x < 15 else cloth_d)
    P.feet("#6e4626")
    # hacha en la mano derecha (a la izquierda del dibujo)
    P.r(5, 18, 5, 28, "#7a4524"); P.r(4, 18, 4, 28, "#9a5e31")
    P.r(0, 18, 3, 22, "#c9ccd2"); P.r(0, 18, 0, 22, "#eef0f4"); P.r(3, 18, 3, 22, "#8b9099")
    P.p(0, 17, "#c9ccd2"); P.p(0, 23, "#c9ccd2")
    P.r(5, 24, 7, 25, SKIN)
    return P.done()


# ---------------------------------------------------------------- Industrial
def industrial():
    P = Person(oy=5)
    P.r(6, 5, 18, 10, HAIR)                 # pelo corto bajo la galera
    P.body()
    P.head()
    # bigote
    P.r(9, 11, 15, 11, HAIR); P.r(10, 10, 14, 10, HAIR)
    P.p(9, 12, HAIR); P.p(15, 12, HAIR); P.p(12, 10, HAIR_L)
    P.r(11, 12, 13, 12, MOUTH)
    # galera
    hat, hat_l = "#2e2a33", "#4a4552"
    P.s.rect(7, 0, 17, 6, hat); P.s.rect(7, 0, 8, 6, hat_l)
    P.s.rect(7, 5, 17, 6, "#8a2a2a")
    P.s.rect(4, 7, 20, 8, hat); P.s.rect(4, 7, 8, 7, hat_l)
    # levita con solapas, camisa, chaleco y corbata
    coat, coat_d, shirt, vest = "#6a5a4a", "#4e4236", "#eeeae0", "#2e2a33"
    P.r(6, 15, 18, 24, coat); P.r(15, 15, 18, 24, coat_d)
    P.r(10, 15, 14, 21, shirt)
    P.r(11, 16, 13, 22, vest)
    P.r(12, 15, 12, 19, "#1a1418")
    P.p(9, 16, "#8a7a68"); P.p(10, 17, "#8a7a68"); P.p(15, 16, coat_d); P.p(14, 17, coat_d)  # solapas
    P.p(14, 20, "#d4a84a"); P.p(14, 22, "#d4a84a")   # botones
    P.r(6, 16, 7, 23, coat); P.r(17, 16, 18, 23, coat_d)
    P.r(6, 23, 7, 23, shirt); P.r(17, 23, 18, 23, shirt)  # puños
    # pantalón y zapatos
    P.r(9, 25, 11, 29, "#55505e"); P.r(13, 25, 15, 29, "#45404e")
    P.feet("#1a1418")
    P.r(8, 29, 9, 29, "#4a4552")
    return P.done()


# ---------------------------------------------------------------- Electrónica
def electronica():
    P = Person()
    P.body()
    P.head()
    # pelo corto en casco
    ellipse(P.s, 12.5, 4.6, 6.8, 4.0, lambda x, y: HAIR_L if x < 11 and y < 4 else HAIR)
    P.r(6, 4, 6, 8, HAIR); P.r(18, 4, 18, 8, HAIR)
    for x in (8, 10, 13, 15, 17):
        P.p(x, 7, HAIR)
    P.r(8, 7, 10, 7, "#1a1410"); P.r(14, 7, 16, 7, "#1a1410")
    # barba de pocos días
    STUBBLE = "#8e6a4c"
    P.s.fill(lambda x, y: ((x - 12.5) / 6) ** 2 + ((y - 7.5) / 6) ** 2 <= 1 and y >= 11 and not (y < 12 and 9 < x < 16), STUBBLE)
    P.r(11, 12, 13, 12, MOUTH)
    P.p(12, 10, SKIN_D)
    # camiseta con un sol
    tee, tee_d, sun, ray = "#3aa0a0", "#2a7a7a", "#ffd76a", "#f2b84a"
    P.r(8, 15, 16, 23, tee); P.r(15, 15, 16, 23, tee_d)
    P.r(6, 16, 7, 18, tee); P.r(17, 16, 18, 18, tee_d)  # mangas
    P.r(11, 15, 13, 15, SKIN_D)
    ellipse(P.s, 12.5, 19.5, 2.2, 2.6, sun)
    for x, y in ((9, 17), (16, 17), (9, 22), (16, 22), (12, 16), (12, 23), (9, 19), (16, 20)):
        P.p(x, y, ray)
    # vaqueros y zapatillas
    P.r(8, 23, 16, 23, "#3a5280")
    P.r(9, 24, 11, 29, "#4a6aa0"); P.r(13, 24, 15, 29, "#3a5280")
    P.r(11, 24, 11, 28, "#3a5280")
    P.feet("#2e2a33", sole="#e8e6e0")
    return P.done()


# ---------------------------------------------------------------- Átomo
def atomo():
    P = Person()
    P.body()
    P.head()
    # pelo corto
    ellipse(P.s, 12.5, 4.4, 6.8, 3.8, lambda x, y: HAIR_L if x < 11 and y < 4 else HAIR)
    P.r(6, 4, 6, 8, HAIR); P.r(18, 4, 18, 7, HAIR)
    for x in (9, 11, 15, 17):
        P.p(x, 7, HAIR)
    P.r(8, 7, 10, 7, "#1a1410")
    # ojo electrónico (el de la derecha del dibujo): placa, anillo y luz
    P.r(13, 6, 17, 10, "#8a94a4")
    P.r(14, 7, 16, 9, "#1a2a3a")
    P.p(15, 8, "#40e0ff"); P.p(14, 8, "#9af2ff"); P.p(16, 8, "#2aa8c8"); P.p(15, 7, "#2aa8c8"); P.p(15, 9, "#2aa8c8")
    P.p(13, 6, "#c4ccd8"); P.p(17, 10, "#6a7484")
    # chaqueta blanca angular: cuello alto, costura central, bajo en zigzag asimétrico
    W1, W2, W3, CY = "#eef0f4", "#c4cad4", "#8a94a4", "#40e0ff"
    P.r(8, 15, 16, 23, W1); P.r(14, 15, 16, 23, W2)
    P.r(10, 13, 14, 15, W1); P.r(13, 13, 14, 15, W2); P.r(11, 14, 13, 15, SKIN_D)   # cuello alto
    P.r(12, 16, 12, 23, W3)
    P.r(8, 17, 11, 17, CY)                       # franja cian en el pecho
    for x, y in ((8, 24), (9, 25), (10, 24), (11, 23), (13, 22), (14, 23), (15, 22), (16, 22)):
        P.r(x, 23 if y > 23 else y, x, y, W1 if x < 12 else W2)
    P.r(13, 23, 16, 23, "#2e3448")
    # manga izquierda con puño en pico
    P.r(6, 16, 7, 23, W1); P.r(7, 16, 7, 23, W2)
    P.p(5, 21, W1); P.p(5, 22, W1); P.p(6, 23, W3)
    # brazo de metal (el de la derecha del dibujo): rótula, segmentos y garra
    A1, A2, A3, A4 = "#c8d0dc", "#94a0b2", "#6a7486", "#465062"
    P.r(17, 15, 19, 17, A2); P.p(17, 15, A1); P.p(19, 17, A3)            # rótula del hombro
    P.r(17, 18, 18, 23, A2); P.r(18, 18, 18, 23, A3)
    P.r(17, 20, 18, 20, A4); P.p(17, 22, CY)                              # codo y luz
    P.r(16, 24, 20, 25, A3); P.r(16, 24, 18, 24, A2)                      # palma
    for fx in (16, 18, 20):                                               # dedos de garra
        P.r(fx, 26, fx, 27, A4)
    P.p(19, 26, A3)
    # pantalón estrecho y botas oscuras con borde en punta
    P.r(9, 24, 11, 28, "#3e4660"); P.r(13, 24, 15, 28, "#343b52")
    P.r(11, 24, 11, 28, "#343b52")
    P.feet("#16161c")
    for x0 in (9, 13):                      # caña de la bota con el borde en punta
        P.r(x0, 28, x0 + 2, 28, "#16161c")
        P.p(x0 + 1, 27, "#16161c")
    P.p(9, 29, "#3a3a46"); P.p(13, 29, "#3a3a46")
    return P.done()


# ---------------------------------------------------------------- Espacial
def espacial():
    P = Person(w=30)
    P.body()
    P.head()
    A1, A2, A3, A4 = "#c8d0dc", "#94a0b2", "#6a7486", "#465062"
    SUIT, SUIT_D, CHEV = "#6a80aa", "#52668e", "#eef2f8"
    # pelo en punta
    ellipse(P.s, 12.5, 4.4, 6.8, 3.6, lambda x, y: HAIR_L if x < 11 and y < 4 else HAIR)
    for x, y in ((7, 1), (9, 0), (12, 0), (15, 0), (17, 1), (10, 1), (14, 1)):
        P.r(x, y, x, y + 1, HAIR)
    P.r(6, 4, 6, 6, HAIR); P.r(18, 4, 18, 6, HAIR)
    # visor de cíclope con luz azul
    P.r(6, 6, 19, 9, "#1a2232")
    P.r(7, 7, 18, 8, "#3a8af0")
    P.r(7, 7, 11, 7, "#c8e4ff"); P.r(15, 8, 18, 8, "#2a5ab8")
    P.p(6, 6, "#4a5468"); P.p(19, 9, "#0e1420")
    P.p(12, 10, SKIN)                                            # sin nariz: con el visor parecía bigote
    # traje con costura y la V invertida
    P.r(8, 15, 16, 24, SUIT); P.r(15, 15, 16, 24, SUIT_D)
    P.r(10, 14, 14, 15, A3); P.r(10, 14, 14, 14, A2)          # collar de metal
    P.r(12, 16, 12, 17, SUIT_D)
    for i in range(6):
        P.r(12 - i, 18 + i, 12 - i + 1, 18 + i, CHEV)
        P.r(12 + i, 18 + i, 12 + i + 1, 18 + i, CHEV if i < 3 else "#c4cad4")
    # piernas con rótulas
    P.r(9, 24, 11, 28, SUIT); P.r(13, 24, 15, 28, SUIT_D); P.r(11, 24, 11, 28, SUIT_D)
    for kx in (9, 13):
        P.r(kx, 25, kx + 2, 26, A2); P.p(kx, 25, A1); P.p(kx + 2, 26, A3)
    # botas con púas de anclaje: una gruesa a cada lado de cada bota
    P.feet("#3a4250")
    P.r(9, 28, 11, 28, "#3a4250"); P.r(13, 28, 15, 28, "#3a4250")
    P.r(8, 30, 11, 30, "#262c36"); P.r(13, 30, 16, 30, "#262c36")
    for sx, d in ((7, -1), (12, 1), (12, -1), (17, 1)):
        if (sx, d) in ((12, 1), (12, -1)):
            continue                                             # las de dentro se juntarían
        P.s.fill(tri_inside(sx + 0.5, 28.5, sx + 0.5 + 3 * d, 31.5, sx + 0.5, 31.2), A2)
        P.p(sx, 29, A1)
    # brazo izquierdo (del dibujo): metal con codo y cañón en campana, hasta la altura de la mano
    P.r(6, 16, 7, 20, A2); P.r(7, 16, 7, 20, A3)
    P.r(5, 15, 7, 16, A1)                                        # hombrera
    P.r(5, 20, 8, 21, A4); P.p(6, 20, A2)                        # codo
    for i, y in enumerate(range(22, 26)):
        x0, x1 = 5 - i, 7 + (i + 1) // 2
        P.r(x0, y, x1, y, A2)
        P.p(x0, y, A1); P.p(x1, y, A3)
        if y == 23:
            P.r(x0, y, x1, y, A4)                                # anillo
    P.r(1, 26, 9, 27, A3); P.r(2, 26, 8, 27, "#0e1420")          # boca del cañón
    P.r(3, 26, 7, 26, "#3a8af0"); P.r(4, 26, 6, 26, "#c8e4ff")
    # brazo derecho (del dibujo): metal, algo separado del cuerpo, y una garra grande de tres dedos
    for x in range(17, 20):                                      # quita el brazo de piel del cuerpo
        for y in range(16, 26):
            if P.s.p.get((x, y)) in (hexc(SKIN), hexc(SKIN_D)):
                del P.s.p[(x, y)]
    P.r(17, 15, 19, 17, A2); P.p(17, 15, A1); P.p(19, 17, A3)    # hombro
    P.r(18, 18, 19, 20, A2); P.r(19, 18, 19, 20, A3)             # brazo
    P.r(18, 21, 21, 22, A4); P.p(19, 21, A3)                     # codo
    P.r(20, 23, 21, 24, A2); P.r(21, 23, 21, 24, A3)             # antebrazo
    P.p(20, 23, "#3a8af0")
    P.r(18, 25, 24, 26, A2); P.r(18, 25, 24, 25, A1); P.p(24, 26, A3)   # palma
    for fx, d in ((18, -1), (21, 0), (24, 1)):                   # tres dedos largos que se curvan
        P.r(fx, 27, fx + 1, 29, A2)
        P.p(fx + 1, 27, A3); P.p(fx + 1, 28, A3)
        P.r(fx + (d if d < 0 else 0), 30, fx + (1 + d if d > 0 else 1), 30, A3)
        P.p(fx + (0 if d <= 0 else 1) + d, 31, A4)
    return P.done()


# ---------------------------------------------------------------- Galáctica
def galactica():
    """Túnica larga que tapa los pies, flotando (sin tocar el suelo), ojos que brillan en cian,
    guantes de manopla y orbes de energía a su alrededor (dibujo de art/manuales/, 459052)."""
    P = Person(oy=2, w=26)
    TU, TU_M, TU_D = "#eef2f6", "#c8d4e0", "#a0b0c2"          # túnica: luz, pliegue, sombra
    BAND, GLOVE, GLOVE_D = "#40c8e8", "#8ad8e8", "#5aa8c0"
    GLOW, GLOW_L, CORE = "#40e0ff", "#a8f4ff", "#e6fdff"
    o = P.oy
    cx = 12.5
    # túnica: se abre de los hombros al bajo y acaba redondeada; la sombra a la derecha
    def tunic(x, y):
        y -= o
        if y < 14.5 or y > 29.5:
            return False
        half = 4.6 + (y - 15) * 0.13
        if y > 27:                                              # bajo redondeado
            half *= (1 - ((y - 27) / 2.6) ** 2) ** 0.5
        return abs(x - cx) <= half
    P.s.fill(tunic, lambda x, y: TU_D if x >= 15 + (y - o - 15) * 0.12 else TU)
    for fx in (10, 13):                                         # pliegues verticales hasta el bajo
        P.r(fx, 24, fx, 28, TU_M)
    P.r(12, 16, 12, 21, TU_M)                                   # raya del centro del pecho
    P.r(9, 22, 16, 22, BAND); P.r(15, 22, 16, 22, "#2a9ab8")   # banda de la cintura
    P.r(10, 13, 14, 15, TU_M); P.r(10, 13, 14, 13, TU)          # cuello alto
    # mangas y guantes de manopla, algo separados del cuerpo
    P.r(6, 16, 7, 22, TU); P.r(7, 16, 7, 22, TU_M)
    P.r(17, 16, 18, 22, TU_D); P.r(17, 16, 17, 22, TU_M)
    P.r(5, 15, 8, 16, TU); P.r(16, 15, 19, 16, TU_D)            # hombros
    for gx in (5, 17):
        P.r(gx, 23, gx + 2, 26, GLOVE)
        P.r(gx + 2, 23, gx + 2, 26, GLOVE_D)
        P.r(gx, 23, gx + 2, 23, GLOVE_D)                        # borde del guante
        P.p(gx, 26, GLOVE_D); P.p(gx + 2, 26, GLOVE_D)          # punta redonda
    # cabeza: los ojos brillan en cian
    P.head()
    for ex in (8, 14):
        P.r(ex, 7, ex + 2, 7, EYE_D)
        P.r(ex, 8, ex + 2, 9, GLOW)
        P.p(ex + 1, 8, GLOW_L); P.p(ex, 8, WHITE)
    # pelo largo y ondulado hasta los hombros, con flequillo de lado
    ellipse(P.s, 12.5, 4.4 + o, 7, 4.2, lambda x, y: HAIR_L if x < 11 and y < 4 + o else HAIR)
    P.r(6, 5, 9, 6, HAIR); P.r(14, 5, 18, 5, HAIR); P.p(10, 5, HAIR)   # flequillo hacia un lado
    for x0, lit in ((4, HAIR_L), (19, HAIR)):
        P.r(x0, 6, x0 + 1, 15, HAIR)
        P.r(x0, 6, x0, 13, lit)
        P.p(x0, 16, HAIR); P.p(x0 + 1, 17, HAIR)                # punta ondulada
    # se aparta la figura para que los orbes no se peguen a su contorno
    DX = 6
    P.s.p = {(x + DX, y): c for (x, y), c in P.s.p.items()}
    P.s.w += 2 * DX
    # orbes de energía flotando alrededor: dos a la izquierda, uno grande a la derecha
    for ox, oy_, r in ((2.5, 3.5, 1.8), (1.5, 14.5, 1.4), (35.0, 4.0, 2.4)):
        ellipse(P.s, ox, oy_ + o, r, r, GLOW)
        ellipse(P.s, ox - r * 0.3, oy_ + o - r * 0.3, max(0.8, r * 0.45), max(0.8, r * 0.45), CORE)
    return P.done()
