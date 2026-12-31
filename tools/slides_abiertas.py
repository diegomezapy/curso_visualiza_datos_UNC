"""Regenera las diapositivas de la copia pública a partir de los .pptx del curso, con el texto neutralizado
(sin instituciones ni personas reales). Salida: aula/media_abierta/<deck>/diapositivas/NN.webp (se versiona; no requiere
LibreOffice en el servidor de publicación). Uso: python tools/slides_abiertas.py [deck ...]  (requiere soffice y pdftoppm)."""
import shutil, subprocess, sys, tempfile
from pathlib import Path
from pptx import Presentation
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, str(Path(__file__).resolve().parent))
from neutral_abierta import neutro

RAIZ = Path(__file__).resolve().parents[1]
MEDIA = RAIZ / "aula" / "media"
SALIDA = RAIZ / "aula" / "media_abierta"
A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"


def neutralizar_parte(raiz):
    n = 0
    for p in raiz.iter(A + "p"):
        runs = [r for r in p.iter(A + "r")]
        textos = [r.find(A + "t") for r in runs]
        textos = [t for t in textos if t is not None]
        if not textos:
            continue
        completo = "".join(t.text or "" for t in textos)
        nuevo = neutro(completo)
        if nuevo != completo:
            textos[0].text = nuevo
            for t in textos[1:]:
                t.text = ""
            n += 1
    return n


def figura_looker_neutra(tmp: Path):
    """Regenera las maquetas de Looker con el título sin nombre de institución y devuelve {sha1_original: bytes_nuevos}."""
    import hashlib
    ruta = RAIZ / "tools" / "looker_figuras.py"
    src = ruta.read_text(encoding="utf-8")
    src = src.replace("Censo Agropecuario Nacional 2022 · MAG", "Censo agropecuario nacional 2022")
    src = src.replace('OUT = M / "figuras"; OUT.mkdir(exist_ok=True)', f'OUT = Path({str(tmp)!r})')
    exec(compile(src, str(ruta), "exec"), {"__file__": str(ruta), "__name__": "__figuras__"})
    orig = MEDIA / "unidad5_looker" / "fuentes" / "figuras"
    return {hashlib.sha1(f.read_bytes()).hexdigest(): (tmp / f.name).read_bytes() for f in orig.glob("l*.png") if (tmp / f.name).exists()}


def figuras_ggplot_neutras():
    """Las figuras finales de ggplot2 llevan «Fuente: INE, EPHC anual.» dentro de la imagen: se reemplaza el pie."""
    import hashlib, io
    from PIL import ImageDraw, ImageFont
    import numpy as np
    orig = MEDIA / "unidad2_ggplot" / "fuentes" / "figuras"
    res = {}
    for nombre in ("p11", "p12"):
        f = orig / f"{nombre}.png"
        im = Image.open(f).convert("RGB")
        a = np.array(im).sum(axis=2) < 600
        h, w = a.shape
        ys, xs = np.where(a[h - 40:, :])
        y0, y1, x0, x1 = ys.min() + h - 40 - 3, ys.max() + h - 40 + 3, xs.min() - 3, xs.max() + 3
        d = ImageDraw.Draw(im)
        d.rectangle((x0, y0, x1, y1), fill=(255, 255, 255))
        fuente = None
        for ruta in ("/usr/share/fonts/opentype/inter/Inter-Regular.otf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
            try:
                fuente = ImageFont.truetype(ruta, 17); break
            except OSError:
                pass
        fuente = fuente or ImageFont.load_default(size=17)
        texto = "Fuente: encuesta de hogares."
        ancho = d.textlength(texto, font=fuente)
        d.text((x1 - 3 - ancho, y0 + 3), texto, font=fuente, fill=(60, 60, 60))
        b = io.BytesIO(); im.save(b, "PNG")
        res[hashlib.sha1(f.read_bytes()).hexdigest()] = b.getvalue()
    return res


def _png(im):
    import io
    b = io.BytesIO(); im.save(b, "PNG"); return b.getvalue()


def capturas_shiny_neutras():
    """Las capturas de la app Shiny llevan «· DNIT» en el título de la página: se borra esa parte de la imagen."""
    import hashlib
    import numpy as np
    res = {}
    for f in sorted((MEDIA / "unidad5_tablero_shiny" / "fuentes" / "capturas").glob("v*.png")):
        im = Image.open(f).convert("RGB")
        banda = np.array(im.convert("L"))[28:70, 0:900] < 150
        cols = np.where(banda.any(axis=0))[0]
        if len(cols) == 0 or banda.shape[0] == 0:
            continue
        # palabras = grupos de columnas separados por huecos de 9 px o más; el título es «Importaciones de electrónica · DNIT»
        corte = np.where(np.diff(cols) >= 9)[0]
        grupos = np.split(cols, corte + 1)
        if len(grupos) != 5 or cols.min() < 30 or cols.max() > 700:
            continue
        x0 = int(grupos[3][0]) - 4
        ImageDraw.Draw(im).rectangle((x0, 24, int(grupos[4][-1]) + 6, 74), fill=(255, 255, 255))
        res[hashlib.sha1(f.read_bytes()).hexdigest()] = _png(im)
    return res


def captura_earth_engine_neutra():
    """La primera captura del editor de Earth Engine muestra el comentario inicial del script con el nombre de la institución."""
    import hashlib
    f = MEDIA / "unidad7_earth_engine" / "fuentes" / "recortes" / "02_area_filtros_codigo.png"
    im = Image.open(f).convert("RGB")
    d = ImageDraw.Draw(im)
    fondo = im.getpixel((905, 68))
    d.rectangle((118, 54, 880, 84), fill=fondo)
    fuente = None
    for ruta in ("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",):
        try:
            fuente = ImageFont.truetype(ruta, 26); break
        except OSError:
            pass
    fuente = fuente or ImageFont.load_default(size=26)
    d.text((121, 55), "Curso abierto · Visualización de datos · Unidad 7"[0:0] + "/ Curso abierto · Visualización de datos · Unidad 7", font=fuente, fill=(73, 128, 40))
    return {hashlib.sha1(f.read_bytes()).hexdigest(): _png(im)}


def quitar_logo(prs):
    """Elimina el escudo institucional (imagen escudo_unc.png) de las diapositivas."""
    import hashlib
    logo = hashlib.sha1((MEDIA / "unidad7_earth_engine" / "fuentes" / "escudo_unc.png").read_bytes()).hexdigest()
    n = 0
    for s in prs.slides:
        for sh in list(s.shapes):
            if sh.shape_type == 13 and hashlib.sha1(sh.image.blob).hexdigest() == logo:
                sh._element.getparent().remove(sh._element); n += 1
    return n


def cambiar_figuras(prs, mapa):
    import hashlib
    n = 0
    for s in prs.slides:
        for rel in s.part.rels.values():
            if "image" in rel.reltype:
                h = hashlib.sha1(rel.target_part.blob).hexdigest()
                if h in mapa and mapa[h] != rel.target_part.blob:
                    rel.target_part._blob = mapa[h]; n += 1
    return n


def procesar(deck: str):
    pptx = MEDIA / deck / "presentacion.pptx"
    prs = Presentation(str(pptx))
    cambios = 0
    if deck == "unidad5_tablero_shiny":
        cambios += cambiar_figuras(prs, capturas_shiny_neutras())
    if deck == "unidad7_earth_engine":
        cambios += cambiar_figuras(prs, captura_earth_engine_neutra()) + quitar_logo(prs)
    if deck == "unidad2_ggplot":
        cambios += cambiar_figuras(prs, figuras_ggplot_neutras())
    if deck == "unidad5_looker":
        with tempfile.TemporaryDirectory() as tf:
            cambios += cambiar_figuras(prs, figura_looker_neutra(Path(tf)))
    for s in prs.slides:
        cambios += neutralizar_parte(s._element)
        if s.has_notes_slide:
            cambios += neutralizar_parte(s.notes_slide._element)
    with tempfile.TemporaryDirectory() as t:
        t = Path(t)
        prs.save(str(t / "neutro.pptx"))
        subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", str(t), str(t / "neutro.pptx")], check=True, capture_output=True, timeout=900)
        subprocess.run(["pdftoppm", "-r", "110", "-png", str(t / "neutro.pdf"), str(t / "s")], check=True)
        dst = SALIDA / deck / "diapositivas"
        shutil.rmtree(dst, ignore_errors=True)
        dst.mkdir(parents=True)
        for i, p in enumerate(sorted(t.glob("s-*.png")), 1):
            Image.open(p).convert("RGB").save(dst / f"{i:02d}.webp", "WEBP", quality=82, method=6)
    print(deck, "párrafos cambiados:", cambios, "diapositivas:", len(list(dst.glob("*.webp"))))


if __name__ == "__main__":
    decks = sys.argv[1:] or sorted(p.parent.name for p in MEDIA.glob("*/presentacion.pptx"))
    for d in decks:
        procesar(d)
