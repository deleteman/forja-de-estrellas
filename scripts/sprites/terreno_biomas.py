"""Detalle de los 26 biomas de data/surface.json a 48 px: cada bioma es una función que pinta formas
en una máscara (sombra y luz) sobre el color liso del bioma. Tres variantes por bioma (otra semilla).
Un bioma nuevo = una entrada en BIOMAS."""
import math

from terreno_lib import LUZ, NADA, SOMBRA, T, crack, mask_of, pebble, scatter, tuft, wave


def zones(m, rnd, n, r, v, squash=1.0):
    """Manchas grandes de un tono (zonas planas, como las de WorldBox)."""
    for x, y in scatter(rnd, n, r * 1.6, margin=r * 1.35 + 1):
        m.blob(x, y, r * rnd.uniform(0.7, 1.1), v, rnd, squash=squash)


# ---------------------------------------------------------------- tierra con vida
def grass(m, rnd):
    zones(m, rnd, 2, 7, SOMBRA, squash=0.6)
    zones(m, rnd, 1, 6, LUZ, squash=0.6)
    for x, y in scatter(rnd, 7, 11):
        tuft(m, x, y, tall=rnd.choice((2, 3)))


def forest(m, rnd):
    # Suelo del bosque: sombras de copas grandes y hojarasca.
    zones(m, rnd, 3, 8, SOMBRA, squash=0.75)
    for x, y in scatter(rnd, 6, 9):
        m.set(x, y, LUZ)
        m.set(x + 1, y, LUZ)
        m.set(x + 1, y + 1, SOMBRA)
        m.set(x + 2, y + 1, SOMBRA)
    for x, y in scatter(rnd, 3, 14):
        tuft(m, x, y, tall=2)


def dry(m, rnd):
    # Tierra reseca: placas cuarteadas y alguna mata seca.
    for x, y in scatter(rnd, 4, 16):
        crack(m, rnd, x, y, 5, wiggle=0.9, step=3)
    for x, y in scatter(rnd, 3, 16):
        tuft(m, x, y, tall=2)


def beach(m, rnd):
    for x, y in scatter(rnd, 3, 14, margin=7):
        wave(m, x - 6, y, rnd.randint(8, 12), amp=0.8)
    for x, y in scatter(rnd, 3, 14):
        pebble(m, x, y, 2, 2)


def desert(m, rnd):
    # Dunas: ondas largas y paralelas, la cresta clara y la cara de abajo en sombra.
    # Las crestas cruzan la casilla: son iguales en todas las variantes (empalman) y cambia solo
    # dónde se ensancha la sombra.
    k = rnd.randint(0, 2)
    for j in range(4):
        y0 = 4 + j * 12
        for x in range(T):
            y = y0 + 2.2 * math.sin((x / T) * math.tau * 2 + j * math.pi / 2)
            m.set(x, y, LUZ)
            m.set(x, y + 1, SOMBRA)
            if 4 <= x < T - 4 and (x // 8 + j + k) % 3 == 0:
                m.set(x, y + 2, SOMBRA)


def snow(m, rnd):
    # Ventisqueros: lomos suaves con la cresta brillante y sombra azulada debajo.
    for x, y in scatter(rnd, 4, 13, margin=6):
        x -= 6
        L = rnd.randint(10, 13)
        for i in range(L):
            h = math.sin(i / L * math.pi) * 2.5
            m.set(x + i, y - h, LUZ)
            for k in range(1, 3):
                if i > 1 and i < L - 1:
                    m.set(x + i, y - h + k, SOMBRA)


# ---------------------------------------------------------------- roca
def slabs(m, rnd, n=4, r=9):
    """Losas de roca: bloques poligonales con canto claro arriba a la izquierda y sombra abajo a la
    derecha."""
    for x, y in scatter(rnd, n, r * 1.5, margin=r + 2):
        k = rnd.randint(5, 7)
        rr = [r * rnd.uniform(0.7, 1.05) for _ in range(k)]
        pts = [(x + math.cos(i / k * math.tau) * rr[i], y + math.sin(i / k * math.tau) * rr[i] * 0.75)
               for i in range(k)]
        pts.append(pts[0])
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            mx, my = (x0 + x1) / 2 - x, (y0 + y1) / 2 - y
            m.line(x0, y0, x1, y1, LUZ if mx + my < 0 else SOMBRA)


def rock(m, rnd):
    slabs(m, rnd)
    for x, y in scatter(rnd, 3, 14):
        pebble(m, x, y)


def mountain(m, rnd):
    # Estratos inclinados: franjas de luz y sombra en diagonal, cortadas.
    for x, y in scatter(rnd, 5, 12, margin=8):
        x -= 6
        y += 3
        L = rnd.randint(9, 13)
        for i in range(L):
            m.set(x + i, y - i * 0.45, LUZ)
            m.set(x + i, y - i * 0.45 + 1, SOMBRA)
            m.set(x + i, y - i * 0.45 + 2, SOMBRA)
    for x, y in scatter(rnd, 2, 20):
        pebble(m, x, y)


def basalt(m, rnd):
    # Columnas de basalto: hexágonos con la junta en sombra y el canto de arriba claro.
    # La rejilla da la vuelta (8 × 6 texeles por columna, filas desplazadas): igual en todas las
    # variantes; cambian las columnas hundidas y la grieta.
    w, h = 8, 6
    sunk = set(rnd.sample([r * 8 + c for r in range(1, 7) for c in range(1, 5)], 4))
    for row in range(T // h):
        for col in range(T // w):
            x0 = col * w + (w // 2 if row % 2 else 0)
            y0 = row * h
            # canto de arriba y de la izquierda claros; junta de abajo y de la derecha en sombra
            for i in range(1, w - 1):
                m.set(x0 + i, y0, LUZ)
                m.set(x0 + i, y0 + h - 1, SOMBRA)
            for j in range(1, h - 1):
                m.set(x0, y0 + j, LUZ)
                m.set(x0 + w - 1, y0 + j, SOMBRA)
            if row * 8 + col in sunk:
                for j in range(1, h - 1):
                    for i in range(1, w - 1):
                        m.set(x0 + i, y0 + j, SOMBRA)



def graphite(m, rnd):
    # Láminas: capas horizontales con brillo de mina de lápiz.
    for j in range(7):
        y = 4 + j * 6 + rnd.randint(0, 2)
        L = rnd.randint(12, 26)
        x0 = rnd.uniform(3, T - L - 3)
        for i in range(L):
            m.set(x0 + i, y, SOMBRA)
        g = rnd.uniform(0, L - 6)
        for i in range(4):
            m.set(x0 + g + i, y - 1, LUZ)


def diamond(m, rnd):
    # Cristales: rombos con una cara clara y otra en sombra.
    for x, y in scatter(rnd, 5, 12, margin=7):
        h = rnd.randint(4, 6)
        w = h - 1
        for j in range(-h, h + 1):
            half = round(w * (1 - abs(j) / h))
            for i in range(-half, half + 1):
                m.set(x + i, y + j, LUZ if i < 0 or (i == 0 and j < 0) else SOMBRA)
        m.set(x - 1, y - h + 2, NADA)


def metal(m, rnd):
    # Hierro: placas con vetas y pepitas que brillan.
    slabs(m, rnd, n=3, r=10)
    for x, y in scatter(rnd, 4, 12):
        m.set(x, y, LUZ)
        m.set(x + 1, y, LUZ)
        m.set(x, y + 1, LUZ)
        m.set(x + 1, y + 1, SOMBRA)
        m.set(x + 2, y + 1, SOMBRA)


def volcano(m, rnd):
    # Ladera de ceniza: regueros que bajan y escoria.
    for x, y in scatter(rnd, 5, 10, margin=5):
        y -= 4
        L = rnd.randint(6, 9)
        for i in range(L):
            m.set(x + math.sin(i * 0.6) * 0.8, y + i, SOMBRA)
            m.set(x - 1 + math.sin(i * 0.6) * 0.8, y + i, LUZ) if i < L - 2 else None
    for x, y in scatter(rnd, 3, 14):
        pebble(m, x, y)


def crater(m, rnd):
    # Suelo de impacto: chamuscado con rayos de eyección y alguna roca.
    zones(m, rnd, 2, 8, SOMBRA)
    for x, y in scatter(rnd, 4, 12, margin=10):
        a = rnd.uniform(0, math.tau)
        for i in range(rnd.randint(5, 8)):
            m.set(x + math.cos(a) * i, y + math.sin(a) * i, LUZ)
    for x, y in scatter(rnd, 3, 14):
        pebble(m, x, y)


# ---------------------------------------------------------------- lava y azufre
def lava(m, rnd):
    # Costra flotante (sombra) con venas brillantes entre las placas.
    for x, y in scatter(rnd, 5, 13, margin=9):
        m.blob(x, y, rnd.uniform(4, 6.5), SOMBRA, rnd, squash=0.8)
    for x, y in scatter(rnd, 3, 16):
        crack(m, rnd, x, y, 6, v=LUZ, light=False, wiggle=0.8)


def sulfur(m, rnd):
    # Costras amarillas: charcos redondos con anillo claro y cristales.
    for x, y in scatter(rnd, 3, 16, margin=7):
        r = rnd.uniform(3.5, 5)
        m.fill(lambda px, py, x=x, y=y, r=r: r - 1.2 <= math.hypot(px - x, py - y) <= r, LUZ,
               (x - r - 1, y - r - 1, x + r + 1, y + r + 1))
        m.ellipse(x + 0.5, y + 0.5, r - 1.5, r - 1.5, SOMBRA)
    for x, y in scatter(rnd, 4, 12):
        m.set(x, y, LUZ)
        m.set(x, y - 1, LUZ)
        m.set(x + 1, y, SOMBRA)


# ---------------------------------------------------------------- hielo y lunas
def ice_sheet(m, rnd, n=3, long=True):
    for x, y in scatter(rnd, n, 16):
        crack(m, rnd, x, y, 9 if long else 5, wiggle=0.35, step=3)


def sea_ice(m, rnd):
    # Mar helado: placas con borde claro y grietas entre ellas.
    slabs(m, rnd, n=4, r=10)
    ice_sheet(m, rnd, n=1)


def moon_ice(m, rnd):
    ice_sheet(m, rnd, n=3)
    zones(m, rnd, 1, 6, LUZ, squash=0.5)


def ice_crack(m, rnd):
    # Grieta ancha: dos bordes claros y el fondo en sombra.
    for x, y in scatter(rnd, 2, 20):
        pts = crack(m, rnd, x, y, 10, wiggle=0.3, step=3)
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            m.line(x0, y0 + 1, x1, y1 + 1, SOMBRA)
            m.line(x0, y0 + 2, x1, y1 + 2, LUZ)


def regolith(m, rnd):
    for x, y in scatter(rnd, 3, 15, margin=7):
        m.bowl(x, y, rnd.uniform(2.5, 4.5))
    for x, y in scatter(rnd, 4, 11):
        pebble(m, x, y, 2, 2)


def moon_crater(m, rnd):
    m.bowl(T / 2 + rnd.uniform(-4, 4), T / 2 + rnd.uniform(-4, 4), rnd.uniform(10, 13))
    for x, y in scatter(rnd, 2, 18, margin=7):
        m.bowl(x, y, 2.5)


def crater_rim(m, rnd):
    # Borde de cráter: crestas curvas, claras por fuera arriba y en sombra por dentro.
    cx, cy = T / 2 + rnd.uniform(-4, 4), T / 2 + rnd.uniform(-4, 4)
    for r in (9, 16):
        r += rnd.uniform(-1.5, 1.5)
        a0 = rnd.uniform(0, math.tau)
        for i in range(int(r * 2.2)):
            a = a0 + i / r
            x, y = cx + math.cos(a) * r, cy + math.sin(a) * r
            m.set(x, y, LUZ)
            m.set(x + 1, y + 1, SOMBRA)
    for x, y in scatter(rnd, 3, 14):
        pebble(m, x, y)


def pit(m, rnd):
    zones(m, rnd, 2, 9, SOMBRA)
    for x, y in scatter(rnd, 3, 14):
        pebble(m, x, y, 2, 2)


# ---------------------------------------------------------------- agua (quieta; las olas van aparte)
def sea(m, rnd):
    zones(m, rnd, 2, 9, SOMBRA, squash=0.5)


def deep_sea(m, rnd):
    zones(m, rnd, 3, 10, SOMBRA, squash=0.55)


def open_water(m, rnd):
    # Agua bajo el hielo: manchas y algún témpano suelto.
    zones(m, rnd, 2, 8, SOMBRA, squash=0.5)
    for x, y in scatter(rnd, 2, 18, margin=5):
        m.lit_ellipse(x, y, 3, 2, body=LUZ)


# Orden de data/surface.json.
BIOMAS = [
    ("lava", lava), ("basalt", basalt), ("graphite", graphite), ("diamond", diamond),
    ("metal", metal), ("moon_ice", moon_ice), ("ice_crack", ice_crack), ("regolith", regolith),
    ("moon_crater", moon_crater), ("crater_rim", crater_rim), ("sulfur", sulfur),
    ("open_water", open_water), ("pit", pit), ("volcano", volcano), ("crater", crater),
    ("sea_ice", sea_ice), ("deep_sea", deep_sea), ("sea", sea), ("snow", snow),
    ("mountain", mountain), ("desert", desert), ("dry", dry), ("beach", beach),
    ("forest", forest), ("grass", grass), ("rock", rock),
]
VARIANTES = 3


def mask(bioma, v):
    return mask_of(dict(BIOMAS)[bioma], "bioma|" + bioma, v)
