"""Genera los sprites de edificios y personas de la superficie viva (fase 11) en art/.

Uso (desde la raíz del proyecto; necesita Python 3 con Pillow):
    python3 scripts/sprites/generar.py            # todo
    python3 scripts/sprites/generar.py humanos    # solo una especie (humanos, reptilianos, insectoides, altos-blancos, grises)

Cada especie tiene sus edificios en pequeño (art/edificios/<especie>/) y en detalle para el zoom
cercano (art/edificios/<especie>-detalle/), más una vista de cada carpeta sobre pasto. Las
personas van en art/personajes/. Los dibujos a mano de los que salen están en art/manuales/.

Módulos: draw.py (lienzo pequeño, choza, casa, salón), modern.py (vidrio, torre, gemelas, cúpula),
steam.py (caldera, taller), inter.py (aguja, cilindro), people.py y people_hd.py (personas humanas), grises_personas.py (personas grises),
insectoides_personas.py (personas insectoides), reptilianos_personas.py (personas reptilianas),
altos_blancos_personas.py (personas altas blancas),
hd_lib.py (lienzo en detalle y texturas), hd_a/b/c.py (edificios humanos en detalle),
reptilianos.py (edificios reptilianos, pequeño y detalle desde el mismo dibujo).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from PIL import Image  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
EDIF = os.path.join(ROOT, "art", "edificios")
PERS = os.path.join(ROOT, "art", "personajes")
GRASS = (92, 150, 70, 255)


def img(x):
    return x if isinstance(x, Image.Image) else x.image()


def save_all(folder, items):
    os.makedirs(folder, exist_ok=True)
    out = []
    for name, sprite in items:
        im = img(sprite)
        im.save(os.path.join(folder, f"{name}.png"))
        out.append((name, im))
    return out


def strip(ims, gap=6, pad=4, extra=8):
    W = sum(i.width for i in ims) + gap * (len(ims) + 1)
    H = max(i.height for i in ims) + extra
    p = Image.new("RGBA", (W, H), GRASS)
    x = gap
    for i in ims:
        p.alpha_composite(i, (x, H - i.height - pad))
        x += i.width + gap
    return p


def stack(rows):
    W = max(r.width for r in rows)
    out = Image.new("RGBA", (W, sum(r.height for r in rows)), GRASS)
    y = 0
    for r in rows:
        out.alpha_composite(r, (0, y))
        y += r.height
    return out


def up(im, k):
    return im.resize((im.width * k, im.height * k), Image.NEAREST)


# ---------------------------------------------------------------- humanos
def humanos():
    import draw, modern, steam, inter, people, people_hd, hd_a, hd_b, hd_c
    small = save_all(os.path.join(EDIF, "humanos"), [
        ("choza", draw.choza()), ("casa", draw.casa()), ("salon", draw.salon()),
        ("caldera", steam.caldera()), ("taller", steam.taller()),
        ("vidrio", modern.vidrio()), ("torre", modern.torre()), ("gemelas", modern.gemelas()),
        ("aguja", inter.aguja()), ("cilindro", inter.cilindro()), ("cupula", modern.cupula()),
    ])
    up(strip([i for _, i in small]), 3).save(os.path.join(EDIF, "humanos-vista.png"))

    big = save_all(os.path.join(EDIF, "humanos-detalle"), [
        ("choza", hd_a.choza()), ("casa", hd_a.casa()), ("salon", hd_a.salon()),
        ("caldera", hd_b.caldera()), ("taller", hd_b.taller()),
        ("vidrio", hd_b.vidrio()), ("torre", hd_b.torre()), ("gemelas", hd_c.gemelas()),
        ("aguja", hd_c.aguja()), ("cilindro", hd_c.cilindro()), ("cupula", hd_c.cupula()),
    ])

    ppl = save_all(os.path.join(PERS, "humanos"), [
        (n, people.sprite(t)) for n, t in (("tribu", people.TRIBU), ("metales", people.METALES),
                                           ("industrial", people.INDUSTRIAL), ("electronica", people.ELECTRONICA),
                                           ("atomo", people.ATOMO), ("espacial", people.ESPACIAL),
                                           ("galactica", people.GALACTICA))
    ])
    ppl_hd = save_all(os.path.join(PERS, "humanos-detalle"), [
        ("tribu", people_hd.tribu()), ("metales", people_hd.metales()),
        ("industrial", people_hd.industrial()), ("electronica", people_hd.electronica()),
        ("atomo", people_hd.atomo()), ("espacial", people_hd.espacial()),
        ("galactica", people_hd.galactica()),
    ])

    # vistas: edificio en detalle con la persona de su etapa; persona junto a su edificio
    by = dict(big)
    who = {"choza": "tribu", "casa": "metales", "taller": "industrial", "vidrio": "electronica", "torre": "atomo", "gemelas": "espacial", "cupula": "galactica"}
    phd = dict(ppl_hd)
    rows = [[], []]
    for i, (n, im) in enumerate(big):
        r = rows[0] if i < 6 else rows[1]
        r.append(im)
        if n in who:
            r.append(phd[who[n]])
    up(stack([strip(r, gap=8, pad=5, extra=10) for r in rows]), 2).save(os.path.join(EDIF, "humanos-detalle-vista.png"))

    sb = dict(small)
    pl = dict(ppl)
    items = []
    for b, p in who.items():
        items += [sb[b], pl[p]]
    up(strip(items, gap=4, pad=3), 6).save(os.path.join(PERS, "humanos-vista.png"))
    pairs = []
    for (n, a), (_, b) in zip(ppl, ppl_hd):
        pairs += [up(a, 2), b]
    up(strip(pairs, gap=6, pad=4), 6).save(os.path.join(PERS, "humanos-detalle-vista.png"))
    _ = by
    print(f"humanos: 11 edificios y {len(ppl)} personas, en pequeño y en detalle")


# ---------------------------------------------------------------- reptilianos
def reptilianos():
    import reptilianos as rp
    small = save_all(os.path.join(EDIF, "reptilianos"), [(n, f(k=1)) for n, f in rp.EDIFICIOS])
    big = save_all(os.path.join(EDIF, "reptilianos-detalle"), [(n, f(k=3)) for n, f in rp.EDIFICIOS])
    up(strip([i for _, i in small]), 3).save(os.path.join(EDIF, "reptilianos-vista.png"))
    up(strip([i for _, i in big], gap=8, pad=5, extra=10), 2).save(os.path.join(EDIF, "reptilianos-detalle-vista.png"))
    import reptilianos_personas as rpp
    ppl = save_all(os.path.join(PERS, "reptilianos"), [(n, f()) for n, f in rpp.PEQUENOS])
    ppl_hd = save_all(os.path.join(PERS, "reptilianos-detalle"), [(n, f()) for n, f in rpp.DETALLE])
    who = {"madriguera": "tribu", "escalones": "metales", "forja": "industrial", "bunker": "electronica",
           "reactor": "atomo", "vertebras": "espacial", "crater": "galactica"}
    sb, pl = dict(small), dict(ppl)
    items = []
    for b, p in who.items():
        items += [sb[b], pl[p]]
    up(strip(items, gap=4, pad=3), 6).save(os.path.join(PERS, "reptilianos-vista.png"))
    pairs = []
    for (_, a), (_, b) in zip(ppl, ppl_hd):
        pairs += [up(a, 2), b]
    up(strip(pairs, gap=6, pad=4), 6).save(os.path.join(PERS, "reptilianos-detalle-vista.png"))
    print(f"reptilianos: {len(small)} edificios y {len(ppl)} personas, en pequeño y en detalle")


# ---------------------------------------------------------------- insectoides
def insectoides():
    import insectoides as ins
    small = save_all(os.path.join(EDIF, "insectoides"), [(n, f(k=1)) for n, f in ins.EDIFICIOS])
    big = save_all(os.path.join(EDIF, "insectoides-detalle"), [(n, f(k=3)) for n, f in ins.EDIFICIOS])
    up(strip([i for _, i in small]), 3).save(os.path.join(EDIF, "insectoides-vista.png"))
    up(strip([i for _, i in big], gap=8, pad=5, extra=10), 2).save(os.path.join(EDIF, "insectoides-detalle-vista.png"))
    import insectoides_personas as ip
    ppl = save_all(os.path.join(PERS, "insectoides"), [(n, f()) for n, f in ip.PEQUENOS])
    ppl_hd = save_all(os.path.join(PERS, "insectoides-detalle"), [(n, f()) for n, f in ip.DETALLE])
    who = {"termitero": "tribu", "panal": "metales", "colmena": "industrial", "prismas": "electronica",
           "huevo": "atomo", "nave": "espacial", "geodesica": "galactica"}
    sb, pl = dict(small), dict(ppl)
    items = []
    for b, p in who.items():
        items += [sb[b], pl[p]]
    up(strip(items, gap=4, pad=3), 6).save(os.path.join(PERS, "insectoides-vista.png"))
    pairs = []
    for (_, a), (_, b) in zip(ppl, ppl_hd):
        pairs += [up(a, 2), b]
    up(strip(pairs, gap=6, pad=4), 6).save(os.path.join(PERS, "insectoides-detalle-vista.png"))
    print(f"insectoides: {len(small)} edificios y {len(ppl)} personas, en pequeño y en detalle")


# ---------------------------------------------------------------- altos blancos
def altos_blancos():
    import altos_blancos as ab
    small = save_all(os.path.join(EDIF, "altos-blancos"), [(n, f(k=1)) for n, f in ab.EDIFICIOS])
    big = save_all(os.path.join(EDIF, "altos-blancos-detalle"), [(n, f(k=3)) for n, f in ab.EDIFICIOS])
    up(strip([i for _, i in small]), 3).save(os.path.join(EDIF, "altos-blancos-vista.png"))
    up(strip([i for _, i in big], gap=8, pad=5, extra=10), 2).save(os.path.join(EDIF, "altos-blancos-detalle-vista.png"))
    import altos_blancos_personas as abp
    ppl = save_all(os.path.join(PERS, "altos-blancos"), [(n, f()) for n, f in abp.PEQUENOS])
    ppl_hd = save_all(os.path.join(PERS, "altos-blancos-detalle"), [(n, f()) for n, f in abp.DETALLE])
    who = {"tienda": "tribu", "torre-almenada": "metales", "torre-vapor": "industrial", "obelisco": "electronica",
           "aguja-anillos": "atomo", "torre-anillos": "espacial", "ciudad-flotante": "galactica"}
    sb, pl = dict(small), dict(ppl)
    items = []
    for b, p in who.items():
        items += [sb[b], pl[p]]
    up(strip(items, gap=4, pad=3), 6).save(os.path.join(PERS, "altos-blancos-vista.png"))
    pairs = []
    for (_, a), (_, b) in zip(ppl, ppl_hd):
        pairs += [up(a, 2), b]
    up(strip(pairs, gap=6, pad=4), 6).save(os.path.join(PERS, "altos-blancos-detalle-vista.png"))
    print(f"altos blancos: {len(small)} edificios y {len(ppl)} personas, en pequeño y en detalle")


# ---------------------------------------------------------------- grises
def grises():
    import grises as gr
    small = save_all(os.path.join(EDIF, "grises"), [(n, f(k=1)) for n, f in gr.EDIFICIOS])
    big = save_all(os.path.join(EDIF, "grises-detalle"), [(n, f(k=3)) for n, f in gr.EDIFICIOS])
    up(strip([i for _, i in small]), 3).save(os.path.join(EDIF, "grises-vista.png"))
    up(strip([i for _, i in big], gap=8, pad=5, extra=10), 2).save(os.path.join(EDIF, "grises-detalle-vista.png"))
    import grises_personas as gp
    ppl = save_all(os.path.join(PERS, "grises"), [(n, f()) for n, f in gp.PEQUENOS])
    ppl_hd = save_all(os.path.join(PERS, "grises-detalle"), [(n, f()) for n, f in gp.DETALLE])
    who = {"cueva": "tribu", "burbujas": "metales", "tanques": "industrial", "bulbo": "electronica",
           "cupula-ojos": "atomo", "platillo-patas": "espacial", "escotillas": "galactica"}
    sb, pl = dict(small), dict(ppl)
    items = []
    for b, p in who.items():
        items += [sb[b], pl[p]]
    up(strip(items, gap=4, pad=3), 6).save(os.path.join(PERS, "grises-vista.png"))
    pairs = []
    for (_, a), (_, b) in zip(ppl, ppl_hd):
        pairs += [up(a, 2), b]
    up(strip(pairs, gap=6, pad=4), 6).save(os.path.join(PERS, "grises-detalle-vista.png"))
    print(f"grises: {len(small)} edificios y {len(ppl)} personas, en pequeño y en detalle")


ESPECIES = {"humanos": humanos, "reptilianos": reptilianos, "insectoides": insectoides,
            "altos-blancos": altos_blancos, "grises": grises}

if __name__ == "__main__":
    pedidas = sys.argv[1:] or list(ESPECIES)
    for e in pedidas:
        ESPECIES[e]()
