"""Vista de las hojas del pueblo: un trozo de pueblo de 4 × 3 casillas (32 × 24 subceldas) por
etapa, compuesto solo con las hojas (suelos, piezas de borde y de calle, plaza, fogata, sombras,
objetos y edificios de art/edificios/), como lo haría el horneado del juego. Solo para mirar."""
import json
import os

import numpy as np
from PIL import Image

import terreno_biomas as tb
import terreno_pueblo as tp
from terreno_lib import ROOT, SOMBRA, LUZ, SUB, T, color, hexc

W, H = 32, 24
NATURE, GROUND, PATH, STREET, PLAZA = 0, 1, 2, 3, 4
RANK = {NATURE: 0, GROUND: 1, PATH: 2, PLAZA: 2, STREET: 9}
SIDES = ((1, (0, -1)), (2, (1, 0)), (4, (0, 1)), (8, (-1, 0)))
CORNERS = ((16, (1, -1)), (17, (1, 1)), (18, (-1, 1)), (19, (-1, -1)))

with open(os.path.join(ROOT, "data", "buildings.json"), encoding="utf-8") as f:
    DATA = json.load(f)

# Qué se pone en cada etapa del ejemplo: edificios (id de buildings.json, subcelda de su pie
# arriba a la izquierda), objetos y si hay fogata, plaza o calles.
STAGES = {
    "tribes": {"buildings": [("human_hut", 5, 5), ("human_hut", 21, 4), ("human_hut", 8, 15),
                             ("human_hut", 20, 15)],
               "props": [("tree", 2, 3), ("bush", 27, 11), ("haystack", 12, 6), ("tree", 26, 19)],
               "fire": (15, 11)},
    "metals": {"buildings": [("human_house", 5, 5), ("human_hall", 20, 4), ("human_house", 7, 15),
                             ("human_hall", 19, 15)],
               "props": [("well", 11, 8), ("barrel", 25, 9), ("cart", 3, 11), ("tree", 27, 19)],
               "plaza": (14, 10)},
    "electronic": {"buildings": [("human_glass", 3, 4), ("human_glass", 21, 4), ("human_glass", 3, 17),
                                 ("human_glass", 21, 17)],
                   "props": [("lamp", 12, 7), ("lamp", 19, 14), ("planter", 26, 11), ("planter", 4, 12)],
                   "plaza": (14, 9), "streets": [(1, 13, 30, 1), (11, 2, 1, 20), (20, 2, 1, 20)]},
}


def foot_of(bid):
    for b in DATA["buildings"]:
        if b["id"] == bid:
            return b
    raise KeyError(bid)


def prop_of(pid):
    for p in DATA["props"]:
        if p["id"] == pid:
            return p
    raise KeyError(pid)


def layout(stage):
    s = STAGES[stage]
    kind = np.full((H, W), NATURE)
    yy, xx = np.mgrid[0:H, 0:W]
    kind[((xx - 15.5) / 13.5) ** 2 + ((yy - 11.5) / 10) ** 2 <= 1] = GROUND
    center = s.get("fire") or s.get("plaza")
    cx, cy = center[0] + 1, center[1] + 1
    # caminos de la puerta de cada edificio al centro: primero en vertical, luego en horizontal
    for bid, x, y in s["buildings"]:
        fw, fh = foot_of(bid)["foot"]
        dx, dy = x + fw // 2, y + fh
        for yy_ in range(min(dy, cy), max(dy, cy) + 1):
            kind[yy_, dx] = PATH
        for xx_ in range(min(dx, cx), max(dx, cx) + 1):
            kind[cy, xx_] = PATH
    if "plaza" in s:
        px, py = s["plaza"]
        kind[py:py + 4, px:px + 4] = PLAZA
    for x, y, w, h in s.get("streets", []):
        kind[y:y + h, x:x + w] = STREET
    for bid, x, y in s["buildings"]:   # bajo el edificio, suelo
        fw, fh = foot_of(bid)["foot"]
        kind[y:y + fh, x:x + fw] = np.where(kind[y:y + fh, x:x + fw] == STREET, STREET, GROUND)
    return kind


def floor_layer(mask_of, base, dark, light):
    """Imagen de todo el lienzo con un suelo, muestreando su casilla por texel global."""
    out = np.zeros((H * SUB, W * SUB, 4), np.uint8)
    for tj in range(H * SUB // T):
        for ti in range(W * SUB // T):
            m = mask_of((ti * 5 + tj * 3) % 3).a
            block = np.empty((T, T, 4), np.uint8)
            block[...] = (*base, 255)
            block[m == SOMBRA] = (*dark, 255)
            block[m == LUZ] = (*light, 255)
            out[tj * T:(tj + 1) * T, ti * T:(ti + 1) * T] = block
    return out


def tones_of(look):
    d, m, l = (hexc(c) for c in look["colors"])
    return m, d, l


def render(stage):
    s = STAGES[stage]
    look = DATA["grounds"][stage]
    kind = layout(stage)
    grass = color("biome.grass")
    from terreno_lib import tones
    g, gd, gl = tones(grass)
    layers = {NATURE: floor_layer(lambda v: tb.mask("grass", v), g, gd, gl)}
    for k, key in ((GROUND, "ground"), (PATH, "path"), (PLAZA, "plaza")):
        name = tp.PATTERN[look[key]["pattern"]]
        layers[k] = floor_layer(lambda v, n=name: tp.suelo(n, v), *tones_of(look[key]))
    street = look.get("street")
    if street:
        layers[STREET] = floor_layer(lambda v: tp.suelo("asfalto", v), *tones_of(street))
    img = np.zeros((H * SUB, W * SUB, 4), np.uint8)
    at = lambda x, y: kind[y, x] if 0 <= x < W and 0 <= y < H else NATURE
    for y in range(H):
        for x in range(W):
            k = int(kind[y, x])
            ys, xs = slice(y * SUB, (y + 1) * SUB), slice(x * SUB, (x + 1) * SUB)
            img[ys, xs] = layers[k][ys, xs]
            if k == STREET:
                m = sum(b for b, (dx, dy) in SIDES if at(x + dx, y + dy) == STREET)
                curb, lane = (np.array(i)[..., 3] > 0 for i in tp.calle(m))
                img[ys, xs][curb] = (*hexc(street["curb"]), 255)
                if street.get("mark"):
                    img[ys, xs][lane] = (*hexc(street["mark"]), 255)
                continue
            # bordes blandos: lo de rango mayor entra en esta subcelda
            uppers = {int(at(x + dx, y + dy)) for _, (dx, dy) in SIDES + CORNERS}
            for u in sorted(uppers, key=lambda u: RANK[u]):
                if u == STREET or RANK[u] <= RANK[k]:
                    continue
                piece = "hierba" if k == NATURE else "camino"
                cols = []
                m = sum(b for b, (dx, dy) in SIDES if at(x + dx, y + dy) == u)
                if m:
                    cols.append(m)
                for col, (dx, dy) in CORNERS:
                    if at(x + dx, y + dy) == u and at(x + dx, y) != u and at(x, y + dy) != u:
                        cols.append(col)
                for col in cols:
                    on = np.array(tp.pieza(piece, col, (x + y) % tp.VARIANTES_PIEZA))[..., 3] > 0
                    img[ys, xs][on] = layers[u][ys, xs][on]
    out = Image.fromarray(img, "RGBA")
    if "plaza" in s:
        px, py = s["plaza"]
        m = tp.plaza()
        base, dark, light = tones_of(look["plaza"])
        p = m.paint(base, dark, light)
        alpha = Image.fromarray(((m.a > 0) * 255).astype(np.uint8))
        out.paste(p, (px * SUB, py * SUB), alpha)
    if "fire" in s:
        fx, fy = s["fire"]
        out.alpha_composite(tp.fogata(), (fx * SUB, fy * SUB))
    # sombras, y luego objetos y edificios de atrás adelante
    sh = DATA["grounds"]["shadow"]
    shade_rgba = (*hexc(sh["color"]), round(255 * sh["alpha"]))
    things = []
    for bid, x, y in s["buildings"]:
        b = foot_of(bid)
        fw, fh = b["foot"]
        things.append((y + fh, Image.open(os.path.join(ROOT, b["sprite"])), x, fw, False))
    props = dict(tp.props())
    for pid, x, y in s["props"]:
        fw, fh = prop_of(pid)["foot"]
        things.append((y + fh, props[pid], x, fw, True))
    for bottom, sprite, x, fw, is_prop in things:
        shadow = tp.sombra(fw, prop=is_prop)
        a = np.array(shadow)
        a[a[..., 3] > 0] = shade_rgba
        sx = x * SUB + (fw * SUB - shadow.width) // 2
        out.alpha_composite(Image.fromarray(a, "RGBA"), (sx, bottom * SUB - shadow.height // 2 - 1))
    for bottom, sprite, x, fw, _ in sorted(things, key=lambda t: t[0]):
        out.alpha_composite(sprite, (x * SUB + (fw * SUB - sprite.width) // 2, bottom * SUB - sprite.height))
    return out
