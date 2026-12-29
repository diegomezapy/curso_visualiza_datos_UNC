"""Genera el GIF de redes sociales sobre el aula virtual (1080x1080).

Uso:  python3 tools/gif_aula_redes.py <carpeta_capturas> <carpeta_salida>

Las capturas del aula se toman en modo invitado (sin datos de estudiantes) y las
diapositivas salen de aula/media/*/diapositivas. Todo el contenido es público.
Escribe los cuadros PNG en <salida>/frames; el ensamblado a GIF/MP4 se hace con ffmpeg.
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
MEDIA = RAIZ / "aula" / "media"
CAP = Path(sys.argv[1])
SAL = Path(sys.argv[2])
FR = SAL / "frames"
FR.mkdir(parents=True, exist_ok=True)
for f in FR.glob("*.png"):
    f.unlink()

W = H = 1080
FPS = 10
BG = (11, 46, 74)
BG2 = (16, 62, 98)
AZUL = (30, 144, 214)
TEAL = (43, 196, 168)
NARANJA = (245, 158, 11)
BLANCO = (255, 255, 255)
MUTED = (159, 182, 201)
TARJETA = (244, 247, 250)
OSCURO = (13, 27, 42)

FD = "/usr/share/fonts/opentype/inter/"


def fuente(peso, tam):
    return ImageFont.truetype(f"{FD}Inter-{peso}.otf", tam)


MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"


def ease(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3


def ap(i, ini, dur=4):
    """progreso 0..1 de una aparición que empieza en el cuadro `ini`."""
    return ease((i - ini) / dur)


def texto(img, xy, s, f, fill, anchor="la", alpha=1.0, dy=0):
    capa = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    x, y = xy
    d.text((x, y + dy), s, font=f, fill=fill + (int(255 * alpha),), anchor=anchor)
    img.alpha_composite(capa)


def rrect(img, box, r, fill, alpha=1.0, outline=None, width=2):
    capa = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    d.rounded_rectangle(box, r, fill=fill + (int(255 * alpha),),
                        outline=(outline + (int(255 * alpha),)) if outline else None, width=width)
    img.alpha_composite(capa)


def pegar(img, im, xy, alpha=1.0):
    if alpha >= 0.999:
        img.alpha_composite(im.convert("RGBA"), (int(xy[0]), int(xy[1])))
        return
    im = im.convert("RGBA")
    a = im.getchannel("A").point(lambda v: int(v * alpha))
    im.putalpha(a)
    img.alpha_composite(im, (int(xy[0]), int(xy[1])))


def navegador(ancho, shot, recorte=None, alto=None):
    """Ventana de navegador con la captura dentro."""
    im = Image.open(shot).convert("RGB")
    if recorte:
        im = im.crop(recorte)
    barra = 46
    esc = (ancho - 20) / im.width
    im = im.resize((ancho - 20, int(im.height * esc)), Image.LANCZOS)
    if alto:
        im = im.crop((0, 0, im.width, alto))
    h = im.height + barra + 12
    v = Image.new("RGBA", (ancho, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(v)
    d.rounded_rectangle((0, 0, ancho - 1, h - 1), 22, fill=(226, 232, 240, 255))
    for k, c in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]):
        d.ellipse((20 + k * 28, 15, 36 + k * 28, 31), fill=c)
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width - 1, im.height - 1), 12, fill=255)
    v.paste(im, (10, barra), mask)
    return v


def fondo():
    img = Image.new("RGBA", (W, H), BG + (255,))
    d = ImageDraw.Draw(img)
    # bandas suaves en la esquina para dar profundidad (pocos colores: comprime bien)
    d.ellipse((-260, -300, 520, 480), fill=BG2 + (255,))
    d.ellipse((700, 760, 1300, 1360), fill=BG2 + (255,))
    return img


def puntos(img, escena, total=8):
    d = ImageDraw.Draw(img)
    x0 = W // 2 - (total * 26) // 2
    for k in range(total):
        c = TEAL if k == escena else (60, 94, 124)
        d.ellipse((x0 + k * 26, 1034, x0 + k * 26 + 12, 1046), fill=c)


def chip(img, xy, s, color=AZUL, alpha=1.0, tam=30):
    f = fuente("SemiBold", tam)
    tw = int(ImageDraw.Draw(img).textlength(s, font=f))
    x, y = xy
    rrect(img, (x, y, x + tw + 44, y + tam + 26), (tam + 26) // 2, color, alpha)
    texto(img, (x + 22, y + (tam + 26) // 2), s, f, BLANCO, "lm", alpha)
    return tw + 44


# --------------------------------------------------------------- escenas
def esc1(i, n):
    img = fondo()
    f1 = fuente("Bold", 54)
    f2 = fuente("ExtraBold", 88)
    a = ap(i, 0, 5)
    texto(img, (90, 220), "ANTES", fuente("Bold", 34), MUTED, "la", a)
    lineas = ["Licencias.", "Servidores.", "Presupuesto."]
    for k, s in enumerate(lineas):
        p = ap(i, 4 + k * 4, 4)
        texto(img, (90, 290 + k * 78), s, f1, (210, 222, 233), "la", p, dy=(1 - p) * 24)
        # tachado animado
        t = max(0.0, min(1.0, (i - (16 + k * 3)) / 6))
        if t > 0:
            tw = ImageDraw.Draw(img).textlength(s, font=f1)
            d = ImageDraw.Draw(img)
            d.line((86, 290 + k * 78 + 40, 86 + tw * t + 8, 290 + k * 78 + 40), fill=NARANJA, width=7)
    p = ap(i, 24, 6)
    texto(img, (90, 590), "AHORA", fuente("Bold", 34), TEAL, "la", p)
    p = ap(i, 28, 6)
    texto(img, (90, 650), "1 docente", f2, BLANCO, "la", p, dy=(1 - p) * 30)
    p = ap(i, 32, 6)
    texto(img, (90, 760), "+ IA + herramientas", f2, TEAL, "la", p, dy=(1 - p) * 30)
    p = ap(i, 40, 6)
    texto(img, (90, 870), "gratuitas", f2, TEAL, "la", p, dy=(1 - p) * 30)
    puntos(img, 0)
    return img


def esc2(i, n):
    img = fondo()
    texto(img, (W // 2, 120), "Un aula virtual propia", fuente("ExtraBold", 66), BLANCO, "ma", ap(i, 0, 5))
    texto(img, (W // 2, 205), "Código abierto, publicada en GitHub Pages", fuente("Medium", 34), MUTED, "ma", ap(i, 3, 5))
    p = ap(i, 5, 7)
    v = navegador(940, CAP / "inicio.png", (0, 0, 1280, 800))
    pegar(img, v, (70, 300 + (1 - p) * 90 + 0), p)
    if i > 24:
        x = 70
        for k, (t, c) in enumerate([("Foros", TEAL), ("Quizzes", AZUL), ("Datos abiertos", NARANJA), ("Tutor", TEAL)]):
            x += chip(img, (x, 940), t, c, ap(i, 24 + 3 * k, 4)) + 16
    puntos(img, 1)
    return img


def esc3(i, n):
    img = fondo()
    texto(img, (W // 2, 100), "8 módulos, 8 foros,", fuente("ExtraBold", 66), BLANCO, "ma", ap(i, 0, 5))
    texto(img, (W // 2, 180), "quizzes con puntaje automático", fuente("ExtraBold", 54), TEAL, "ma", ap(i, 3, 5))
    p1 = ap(i, 6, 7)
    v1 = navegador(700, CAP / "sesion5.png", (0, 0, 1280, 700))
    pegar(img, v1, (50 - (1 - p1) * 120, 300), p1)
    p2 = ap(i, 14, 7)
    v2 = navegador(700, CAP / "foros.png", (0, 0, 1280, 700))
    pegar(img, v2, (330 + (1 - p2) * 120, 540), p2)
    puntos(img, 2)
    return img


SLIDES = [
    ("unidad5_looker", 9, "Looker Studio · ranking por departamento"),
    ("unidad5_dashboards", 5, "Diseño de tableros · jerarquía visual"),
    ("unidad5_dashboards", 9, "Plotly + Python · treemap de origen"),
]


def esc4(i, n):
    img = fondo()
    texto(img, (W // 2, 100), "Presentaciones y tableros", fuente("ExtraBold", 66), BLANCO, "ma", ap(i, 0, 5))
    texto(img, (W // 2, 185), "con datos abiertos reales de Paraguay", fuente("Medium", 40), MUTED, "ma", ap(i, 3, 5))
    seg = 14
    k = min(len(SLIDES) - 1, i // seg)
    carpeta, num, rotulo = SLIDES[k]
    im = Image.open(MEDIA / carpeta / "diapositivas" / f"{num:02d}.webp").convert("RGB")
    im = im.crop((0, 0, im.width, 778))  # sin el pie con la fuente (nombra instituciones)
    im = im.resize((940, int(940 * im.height / im.width)), Image.LANCZOS)
    v = Image.new("RGBA", (960, im.height + 20), (0, 0, 0, 0))
    ImageDraw.Draw(v).rounded_rectangle((0, 0, 959, im.height + 19), 18, fill=(226, 232, 240, 255))
    v.paste(im, (10, 10))
    t = (i - k * seg) / 4
    p = ease(t)
    pegar(img, v, (60, 270 + (1 - p) * 40), p)
    chip(img, (60, 270 + im.height + 50), rotulo, [AZUL, TEAL, NARANJA][k], p)
    puntos(img, 3)
    return img


CODIGO = [
    ("library(reticulate)", (130, 200, 255)),
    ('py_install(c("pandas", "plotly"))', (255, 255, 255)),
    ("", None),
    ("```{python}", (160, 170, 180)),
    ("fig = px.treemap(cubo, path=['pais'], ...)", (150, 230, 160)),
    ("fig.show()", (150, 230, 160)),
    ("```", (160, 170, 180)),
]


def esc5(i, n):
    img = fondo()
    texto(img, (W // 2, 100), "Python y R, juntos", fuente("ExtraBold", 66), BLANCO, "ma", ap(i, 0, 5))
    texto(img, (W // 2, 185), "en el mismo curso y en el mismo editor", fuente("Medium", 38), MUTED, "ma", ap(i, 3, 5))
    p = ap(i, 3, 5)
    rrect(img, (60, 250, 1020, 540), 20, OSCURO, p)
    f = ImageFont.truetype(MONO, 28)
    total = sum(len(s) for s, _ in CODIGO)
    escritos = int(max(0, (i - 6)) * 6)
    y = 268
    cont = 0
    for s, c in CODIGO:
        if c is not None and escritos > cont:
            parte = s[: max(0, escritos - cont)]
            texto(img, (95, y), parte, f, c, "la")
        cont += len(s)
        y += 36
    if escritos < total and (i // 3) % 2 == 0:
        ImageDraw.Draw(img).rectangle((95 + 12, 268 + 36 * 6 + 4, 95 + 30, 268 + 36 * 6 + 30), fill=(255, 255, 255))
    if i > 20:
        q = ap(i, 20, 6)
        im = Image.open(MEDIA / "unidad5_looker" / "diapositivas" / "09.webp").convert("RGB").crop((700, 130, 1430, 590))
        im = im.resize((560, int(560 * im.height / im.width)), Image.LANCZOS)
        v = Image.new("RGBA", (580, im.height + 20), (0, 0, 0, 0))
        ImageDraw.Draw(v).rounded_rectangle((0, 0, 579, im.height + 19), 18, fill=(226, 232, 240, 255))
        v.paste(im, (10, 10))
        pegar(img, v, (250, 575 + (1 - q) * 50), q)
        chip(img, (60, 700), "pandas", AZUL, q, 28)
        chip(img, (60, 780), "plotly", TEAL, q, 28)
        chip(img, (60, 860), "RStudio", NARANJA, q, 28)
    puntos(img, 4)
    return img


def flecha(img, a, b, color, alpha=1.0, grosor=6):
    capa = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    d.line((a, b), fill=color + (int(255 * alpha),), width=grosor)
    ang = math.atan2(b[1] - a[1], b[0] - a[0])
    for s in (-0.5, 0.5):
        d.line((b, (b[0] - 26 * math.cos(ang + s), b[1] - 26 * math.sin(ang + s))),
               fill=color + (int(255 * alpha),), width=grosor)
    img.alpha_composite(capa)


def nodo(img, box, titulo, sub, color, alpha):
    rrect(img, box, 24, TARJETA, alpha)
    x0, y0, x1, y1 = box
    rrect(img, (x0, y0, x0 + 12, y1), 6, color, alpha)
    texto(img, ((x0 + x1) // 2 + 6, y0 + 36), titulo, fuente("Bold", 34), OSCURO, "ma", alpha)
    texto(img, ((x0 + x1) // 2 + 6, y0 + 86), sub, fuente("Medium", 23), (71, 85, 105), "ma", alpha)


def esc6(i, n):
    img = fondo()
    texto(img, (W // 2, 90), "Todo conectado", fuente("ExtraBold", 66), BLANCO, "ma", ap(i, 0, 5))
    texto(img, (W // 2, 172), "sin escribir un backend propio", fuente("Medium", 38), MUTED, "ma", ap(i, 3, 5))
    cx, cy = 540, 600
    centro = (cx - 230, cy - 75, cx + 230, cy + 75)
    # nodos periféricos
    nodos = [
        ((70, 270, 470, 390), "Estudiantes", "ingresan con Google o correo", TEAL, (470, 360), (400, 520)),
        ((610, 270, 1010, 390), "Firebase", "cuentas, foros y notas", NARANJA, (680, 520), (610, 360)),
        ((70, 800, 470, 920), "Apps Script + Drive", "entregas y asistencia", AZUL, (420, 680), (470, 800)),
        ((610, 800, 1010, 920), "Gmail", "resumen semanal por correo", TEAL, (660, 680), (610, 800)),
    ]
    pc = ap(i, 6, 6)
    nodo(img, centro, "Aula en GitHub Pages", "sitio estático gratuito", AZUL, pc)
    for k, (box, t, s, c, a, b) in enumerate(nodos):
        q = ap(i, 14 + k * 8, 6)
        nodo(img, box, t, s, c, q)
        if q > 0.6:
            flecha(img, a, b, (200, 215, 230), q, 5)
    if i > 52:
        chip(img, (270, 950), "Moodle: copia exportada de las notas", (60, 94, 124), ap(i, 52, 5), 26)
    puntos(img, 5)
    return img


TILES = [
    ("GitHub Pages", "el aula, en línea", AZUL),
    ("Firebase", "plan gratuito", NARANJA),
    ("Apps Script", "automatización", TEAL),
    ("Google Drive", "entregas y datos", AZUL),
    ("Looker Studio", "tableros", NARANJA),
    ("RPubs · Shiny", "publicación en R", TEAL),
    ("Python y R", "análisis y código", AZUL),
    ("IA", "asistente de desarrollo", NARANJA),
]


def esc7(i, n):
    img = fondo()
    texto(img, (W // 2, 90), "La pila completa", fuente("ExtraBold", 66), BLANCO, "ma", ap(i, 0, 5))
    for k, (t, s, c) in enumerate(TILES):
        col, fila = k % 2, k // 2
        x = 60 + col * 490
        y = 220 + fila * 140
        q = ap(i, 5 + k * 3, 5)
        rrect(img, (x, y, x + 470, y + 118), 22, TARJETA, q)
        rrect(img, (x, y, x + 14, y + 118), 7, c, q)
        texto(img, (x + 44, y + 36), t, fuente("Bold", 36), OSCURO, "lm", q)
        texto(img, (x + 44, y + 80), s, fuente("Medium", 26), (71, 85, 105), "lm", q)
    q = ap(i, 34, 6)
    rrect(img, (60, 800, 1020, 960), 28, TEAL, q)
    texto(img, (W // 2, 850), "Infraestructura de costo cero", fuente("ExtraBold", 52), OSCURO, "ma", q)
    texto(img, (W // 2, 915), "con los planes gratuitos de cada servicio", fuente("Medium", 30), OSCURO, "ma", q)
    puntos(img, 6)
    return img


def esc8(i, n):
    img = fondo()
    texto(img, (W // 2, 210), "Hoy la barrera", fuente("ExtraBold", 80), BLANCO, "ma", ap(i, 0, 6), dy=(1 - ap(i, 0, 6)) * 30)
    texto(img, (W // 2, 310), "ya no es el presupuesto.", fuente("ExtraBold", 80), BLANCO, "ma", ap(i, 5, 6), dy=(1 - ap(i, 5, 6)) * 30)
    texto(img, (W // 2, 470), "Es la idea.", fuente("ExtraBold", 110), TEAL, "ma", ap(i, 12, 6), dy=(1 - ap(i, 12, 6)) * 30)
    q = ap(i, 20, 6)
    rrect(img, (90, 690, 990, 900), 26, (22, 72, 112), q)
    texto(img, (W // 2, 735), "Aula virtual · Visualización de Datos", fuente("Bold", 38), BLANCO, "ma", q)
    texto(img, (W // 2, 790), "Código abierto · publicado en GitHub Pages", fuente("Medium", 27), MUTED, "ma", q)
    texto(img, (W // 2, 850), "Hecho con IA y herramientas gratuitas", fuente("SemiBold", 28), TEAL, "ma", q)
    q = ap(i, 28, 6)
    texto(img, (W // 2, 960), "#EducaciónAbierta  #IA  #OpenSource  #DataViz", fuente("Medium", 29), MUTED, "ma", q)
    puntos(img, 7)
    return img


ESCENAS = [(esc1, 52), (esc2, 36), (esc3, 34), (esc4, 44), (esc5, 40), (esc6, 60), (esc7, 44), (esc8, 40)]

if __name__ == "__main__":
    k = 0
    for fn, n in ESCENAS:
        for i in range(n):
            fn(i, n).convert("RGB").save(FR / f"f{k:04d}.png")
            k += 1
    print("cuadros:", k, "duración s:", k / FPS)
