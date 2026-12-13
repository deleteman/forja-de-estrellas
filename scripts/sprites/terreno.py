"""Genera las hojas del terreno a 48 px por casilla (fase 11, plan en docs/fases/fase-11-suelo48.md).

Uso (desde la raíz del proyecto; necesita Python 3 con Pillow y numpy):
    python3 scripts/sprites/terreno.py            # todo
    python3 scripts/sprites/terreno.py biomas     # solo una parte (biomas, bordes, agua, objetos, pueblo)

Sale en art/terreno/ (ver su LEEME.txt): las hojas que leerá el juego y una `-vista.png` de cada
parte, teñida con data/palette.json, para revisarla. Módulos: terreno_lib.py (máscaras y tinte),
terreno_biomas.py, terreno_bordes.py (bordes y agua), terreno_objetos.py, terreno_pueblo.py.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from terreno_lib import T, color, grid, label, lone_share, save, sheet, up  # noqa: E402

# Color de cada bioma en las vistas: su rol de data/tileset.json.
FILL = {
    "lava": "biome.lava", "basalt": "biome.basalt", "graphite": "biome.graphite",
    "diamond": "biome.diamond", "metal": "biome.metal", "moon_ice": "biome.moon_ice",
    "ice_crack": "biome.ice_crack", "regolith": "biome.regolith", "moon_crater": "biome.moon_crater",
    "crater_rim": "biome.crater_rim", "sulfur": "biome.sulfur", "open_water": "water.deep",
    "pit": "biome.pit", "volcano": "biome.volcano", "crater": "biome.crater", "sea_ice": "biome.ice",
    "deep_sea": "water.deep", "sea": "water.coast", "snow": "biome.snow", "mountain": "relief.mountain",
    "desert": "biome.desert", "dry": "biome.dry", "beach": "biome.beach", "forest": "biome.forest",
    "grass": "biome.grass", "rock": "biome.rock",
}


def biomas():
    import terreno_biomas as tb
    cells = []
    views = []
    worst = 0.0
    for b, _ in tb.BIOMAS:
        masks = [tb.mask(b, v) for v in range(tb.VARIANTES)]
        for m in masks:
            cells += m.images()
            worst = max(worst, lone_share(m))
        base = color(FILL[b])
        # 3 × 2 casillas con las variantes alternadas, para ver que repiten sin costura.
        from PIL import Image
        patch = Image.new("RGBA", (T * 3, T * 2))
        for j in range(2):
            for i in range(3):
                patch.alpha_composite(masks[(i + j * 2) % len(masks)].paint(base), (i * T, j * T))
        views.append(label(up(patch, 2), b))
    save(sheet(cells, tb.VARIANTES * 2, T, T), "biomas.png")
    save(grid(views, 4), "biomas-vista.png")
    print(f"biomas: {len(tb.BIOMAS)} × {tb.VARIANTES} variantes (texeles sueltos: {worst:.1%} como mucho)")


# ---------------------------------------------------------------- bordes y agua
# Mapa de ejemplo para la vista: ~ mar, g pasto, d arena, i mar helado, s nieve, p suelo de pueblo.
DEMO = [
    "~~~~~~~~~~~~~~",
    "~~~ggg~~~~~~~~",
    "~~gggggg~~~~~~",
    "~gggddggggsss~",
    "~ggdddgppggiii",
    "~~gffggppgg~ii",
    "~~~gfffggg~~~~",
    "~~~~~~gg~~~~~~",
    "~~~~~~~~~~~~~~",
]
DEMO_BIOME = {"~": "sea", "g": "grass", "d": "desert", "i": "sea_ice", "s": "snow", "p": "dry",
              "f": "forest"}
TOWN = (148, 112, 74)  # tono medio de la tierra de Tribus (buildings.json `grounds`)
SIDES = ((1, (0, -1)), (2, (1, 0)), (4, (0, 1)), (8, (-1, 0)))
# Columnas de esquina (16-19): diagonal y las dos vecinas que no deben tener «lo otro».
CORNERS = ((16, (1, -1)), (17, (1, 1)), (18, (-1, 1)), (19, (-1, -1)))


def tint(white, rgb):
    """Una máscara blanca teñida de un color."""
    import numpy as np
    from PIL import Image
    a = np.array(white)
    a[..., 0], a[..., 1], a[..., 2] = rgb
    return Image.fromarray(a, "RGBA")


def demo_map(edges, rims, waves, frame=0):
    """El mapa de ejemplo con los bordes puestos como los pondría el juego (tileLooks.ts), más las
    esquinas de dentro; lo que entra lleva la textura de su casilla, no un color liso."""
    import terreno_biomas as tb
    from PIL import Image
    from terreno_lib import shade
    rows = len(DEMO)
    cols = len(DEMO[0])
    out = Image.new("RGBA", (cols * T, rows * T))
    at = lambda i, j: DEMO[j][i] if 0 <= j < rows and 0 <= i < cols else "~"
    sea = lambda c: c in "~i"  # sin bordes propios
    water = color("water.coast")

    def ground(c, i, j):
        b = DEMO_BIOME[c]
        base = TOWN if c == "p" else color(FILL[b])
        t = tb.mask(b, (i * 7 + j * 3) % tb.VARIANTES).paint(base)
        if c == "~":
            t.alpha_composite(tint(waves[frame][0], shade(water, 0.8)))
            t.alpha_composite(tint(waves[frame][1], (255, 255, 255)))
        return t

    def columns(i, j, test):
        """Las columnas de la hoja que van en esta casilla: su máscara de lados y sus esquinas."""
        m = 0
        for bit, (di, dj) in SIDES:
            if test(at(i + di, j + dj)):
                m |= bit
        out = [m] if m else []
        for col, (di, dj) in CORNERS:
            if test(at(i + di, j + dj)) and not test(at(i + di, j)) and not test(at(i, j + dj)):
                out.append(col)
        return out

    for j in range(rows):
        for i in range(cols):
            c = at(i, j)
            tile = ground(c, i, j)
            if not sea(c):
                def put(row, cs, other, rim):
                    for col in cs:
                        tile.alpha_composite(tint(rims[row][col], rim))
                        tile.paste(other, (0, 0), edges[row][col])
                # Todas las parejas que tocan, de abajo arriba (el agua la última, con su espuma).
                own = shade(color(FILL[DEMO_BIOME[c]]), 0.75)
                if c == "g":
                    put(4, columns(i, j, lambda o: o == "p"), ground("p", i, j), shade(TOWN, 0.8))
                    put(2, columns(i, j, lambda o: o == "d"), ground("d", i, j),
                        shade(color("biome.desert"), 0.85))
                # Las copas del bosque entran en cualquier tierra vecina, encima de la arena.
                if c != "f":
                    put(5, columns(i, j, lambda o: o == "f"), ground("f", i, j),
                        shade(color("biome.forest"), 0.75))
                if c != "s":
                    put(1, columns(i, j, lambda o: o in "is"), ground("i", i, j), own)
                cw = columns(i, j, lambda o: o == "~")
                put(0, cw, ground("~", i, j), own)
                for col in cw:
                    tile.alpha_composite(edges[3][col])
            out.alpha_composite(tile, (i * T, j * T))
    return out


def bordes():
    import terreno_bordes as tbo
    from terreno_lib import grid, label, sheet
    edges, rims = [], []
    for r in range(len(tbo.PAREJAS)):
        pair = [tbo.edge(r, m) for m in range(tbo.COLUMNAS)]
        edges.append([p[0] for p in pair])
        rims.append([p[1] for p in pair])
    save(sheet([e for row in edges for e in row], tbo.COLUMNAS, T, T), "bordes.png")
    save(sheet([e for row in rims for e in row], tbo.COLUMNAS, T, T), "bordes-orilla.png")
    waves = [tbo.water(f).images() for f in range(tbo.FOTOGRAMAS)]
    # Vista: el mapa de ejemplo y debajo las 16 máscaras de cada fila sobre su pareja.
    tiles = []
    for r, (name, *_r) in enumerate(tbo.PAREJAS):
        for m in range(tbo.COLUMNAS):
            from PIL import Image
            t = Image.new("RGBA", (T, T), (*color("biome.grass"), 255))
            t.alpha_composite(tint(rims[r][m], (40, 40, 40)))
            t.alpha_composite(tint(edges[r][m], color("water.coast")))
            tiles.append(label(up(t, 2), f"{name} {m}"))
    save(up(demo_map(edges, rims, waves), 2), "bordes-vista.png")
    save(grid(tiles, tbo.COLUMNAS, gap=4), "bordes-mascaras.png")
    print(f"bordes: {len(tbo.PAREJAS)} filas × {tbo.COLUMNAS} columnas (16 máscaras y 4 esquinas), con orilla")
    return edges, rims, waves


def agua():
    import terreno_bordes as tbo
    from terreno_lib import shade, strip
    cells = []
    views = []
    water = color("water.coast")
    for f in range(tbo.FOTOGRAMAS):
        m = tbo.water(f)
        cells += m.images()
        from PIL import Image
        patch = Image.new("RGBA", (T * 3, T * 2))
        for j in range(2):
            for i in range(3):
                patch.alpha_composite(m.paint(water, dark=shade(water, 0.8), light=(255, 255, 255)), (i * T, j * T))
        views.append(up(patch, 2))
    save(sheet(cells, tbo.FOTOGRAMAS * 2, T, T), "agua.png")
    save(strip(views, gap=8), "agua-vista.png")
    print(f"agua: {tbo.FOTOGRAMAS} fotogramas")


# ---------------------------------------------------------------- objetos
# Sobre qué bioma se enseña cada objeto en la vista (el de data/tileset.json que lo usa).
ON = {"cactus": "desert", "cactus_small": "desert", "dead_tree": "dry", "rock": "rock",
      "rock_small": "rock", "mountain": "mountain", "mountain_snow": "snow", "crystal": "diamond",
      "dock": "beach", "boat": "sea", "crater": "crater", "volcano": "volcano", "pines": "forest",
      "tree_3": "forest", "ruin_1": "dry", "ruin_2": "dry"}


def objetos():
    import terreno_biomas as tb
    import terreno_objetos as to
    from PIL import Image
    from terreno_lib import OUTLINE, PALETTE, ROOT, hexc
    choza = Image.open(os.path.join(ROOT, "art", "edificios", "humanos", "choza.png"))
    views = []
    for name, fn in to.OBJETOS:
        im = fn().image()
        assert im.width <= T and im.height <= T, f"{name} no cabe en una casilla"
        allowed = {hexc(c) for c in PALETTE["colors"].values()} | {OUTLINE}
        bad = {px[:3] for px in im.getdata() if px[3] and px[:3] not in allowed}
        assert not bad, f"{name} usa colores fuera de la paleta: {sorted(bad)[:4]}"
        save(im, "objetos", f"{name}.png")
        b = ON.get(name, "grass")
        cell = Image.new("RGBA", (T * 2, T))
        for i in range(2):
            cell.alpha_composite(tb.mask(b, i).paint(color(FILL[b])), (i * T, 0))
        cell.alpha_composite(im, ((T - im.width) // 2, T - im.height - 2))
        cell.alpha_composite(choza, (T + (T - choza.width) // 2, T - choza.height - 4))
        views.append(label(up(cell, 3), name))
    save(grid(views, 4), "objetos-vista.png")
    print(f"objetos: {len(to.OBJETOS)} dibujos (con la choza de Tribus al lado, para la escala)")


# ---------------------------------------------------------------- pueblo
def pueblo():
    import terreno_pueblo as tp
    import terreno_pueblo_vista as tv
    from PIL import Image
    from terreno_lib import SUB, tones
    cells = []
    for name, _ in tp.SUELOS:
        for v in range(tp.VARIANTES):
            cells += tp.suelo(name, v).images()
    save(sheet(cells, tp.VARIANTES * 2, T, T), "pueblo", "suelos.png")
    calles = [tp.calle(m) for m in range(16)]
    save(sheet([c[0] for c in calles] + [c[1] for c in calles], 16, SUB, SUB), "pueblo", "calles.png")
    piezas = [tp.pieza(k, col, v) for k, *_ in tp.PIEZAS for v in range(tp.VARIANTES_PIEZA)
              for col in range(20)]
    save(sheet(piezas, 20, SUB, SUB), "pueblo", "bordes.png")
    save(sheet(tp.plaza().images(), 2, 4 * SUB, 4 * SUB), "pueblo", "plaza.png")
    save(tp.fogata(), "pueblo", "fogata.png")
    shadows = [tp.sombra(w) for w in range(1, 13)] + [tp.sombra(w, prop=True) for w in range(1, 4)]
    cw = max(i.width for i in shadows)
    save(sheet(shadows, 1, cw, 6), "pueblo", "sombras.png")
    for pid, im in tp.props():
        save(im, "pueblo", "objetos", f"{pid}.png")
    # Vista: los suelos teñidos (gris de prueba) y un trozo de pueblo por etapa.
    floors = []
    for name, _ in tp.SUELOS:
        patch = Image.new("RGBA", (T * 2, T))
        for i in range(2):
            patch.alpha_composite(tp.suelo(name, i).paint((138, 132, 124)), (i * T, 0))
        floors.append(label(up(patch, 2), name))
    towns = [label(up(tv.render(st), 3), st) for st in tv.STAGES]
    save(grid(floors, 6), "pueblo-suelos-vista.png")
    save(grid(towns, 3), "pueblo-vista.png")
    print(f"pueblo: {len(tp.SUELOS)} suelos, 16 calles, {len(piezas)} piezas de borde, plaza, fogata, "
          f"{len(shadows)} sombras y los objetos de buildings.json")
    _ = tones


PARTES = {"biomas": biomas, "bordes": bordes, "agua": agua, "objetos": objetos, "pueblo": pueblo}

if __name__ == "__main__":
    for p in sys.argv[1:] or list(PARTES):
        PARTES[p]()
