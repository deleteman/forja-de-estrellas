import sys
from PIL import Image
from draw import Spr, hexc


PAL = {
    "s": "#d9a47c",  # piel (races.json human skin[1])
    "S": "#b8835e",  # piel en sombra
    "h": "#5a3a1a",  # pelo (races.json human hairColors[1])
    "H": "#7a5228",  # pelo con luz
    "e": "#1a1410",  # ojos
    "w": "#f4efe6",  # brillo del ojo
    "t": "#c4955a",  # cuero claro
    "l": "#9a6a3a",  # cuero
    "L": "#6e4626",  # cuero oscuro
    "b": "#3a2a22",  # cinturón
    "g": "#8a857e",  # piedra
    "G": "#c2beb6",  # piedra con luz
    "m": "#d6dae0",  # metal con luz
    "M": "#8b9099",  # metal
    "c": "#5a7a9a",  # tela teñida
    "C": "#425d78",  # tela en sombra
    "k": "#7a4524",  # mango de madera
    "K": "#2e2a33",  # galera, chaleco, zapatos
    "r": "#8a2a2a",  # cinta de la galera
    "j": "#6a5a4a",  # levita
    "J": "#4e4236",  # levita en sombra
    "W": "#eeeae0",  # camisa
    "p": "#55505e",  # pantalón
    "T": "#3aa0a0",  # camiseta
    "U": "#2a7a7a",  # camiseta en sombra
    "y": "#ffd76a",  # el sol de la camiseta
    "d": "#4a6aa0",  # vaqueros
    "D": "#3a5280",  # vaqueros en sombra
    "Q": "#40e0ff",  # ojo electrónico
    "W": "#eef0f4",  # chaqueta blanca
    "V": "#a4aebc",  # chaqueta en sombra y costura
    "A": "#8a94a6",  # brazo de metal
    "B": "#4e5868",  # articulaciones del brazo
    "n": "#3e4660",  # pantalón estrecho
    "z": "#16161c",  # botas
    "Y": "#4aa8ff",  # visor de cíclope
    "u": "#6a80aa",  # traje espacial
    "v": "#e8ecf2",  # la V del traje
}

TRIBU = """
..........
...hhhh...
..hHHhhh..
..hesseh..
..hssssh..
..sltttsh.
..sGltts h.
..sttltSh.
..Sbbbbs..
...tLtL...
...s..s...
...L..L...
..........
""".replace(" ", "")

METALES = """
...........
....hhhh...
...hHHhhh..
...hesseh..
...hssssh..
...scccCs..
mmkscCcCs..
mMkssssSs..
.MkSbbbbs..
..k.cCcC...
....s..s...
....L..L...
...........
"""


INDUSTRIAL = """
...........
....KKKK...
....KKKK...
....rrrr...
...KKKKKK..
...hesseh..
...sshhss..
....sSSs...
...jjWKjj..
...jjKKjJ..
...jjjKJJ..
...sjjjJs..
....p..p...
....p..p...
....K..K...
...........
"""

ELECTRONICA = """
...........
....hhhh...
...hHHhhh..
...hesseh..
...hsHHsh..
...TTTTTT..
...TTyyTT..
...TTyyUT..
...sddDds..
....dDdD...
....d..D...
....K..K...
...........
"""


ATOMO = """
...........
....hhhh...
...hHHhhh..
...hessQh..
...hssssh..
...WWVWWA..
...WWVWWB..
...WWVWVA..
...sWWVVB..
...WnnnnAA.
....n..n...
....z..z...
...........
"""


ESPACIAL = """
.............
.....h.hh....
....hHHhhh...
....hYYYYh...
....hssssh...
....AuuuuA...
...AAuvvuA...
..AAAvuuvB...
..BYBuuuuAAA.
.....u..uA.A.
.....u..u....
....AzAAzA...
.............
"""


def sprite(txt):
    rows = txt.strip("\n").split("\n")
    w = len(rows[0])
    s = Spr(w, len(rows))
    for y, r in enumerate(rows):
        assert len(r) == w, (y, len(r), r)
        for x, ch in enumerate(r):
            if ch != ".":
                s.set(x, y, PAL[ch])
    s.outline()
    return s.image()
