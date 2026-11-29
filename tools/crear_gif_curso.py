"""Compone un GIF breve con capturas y figuras propias del curso, sin estudiantes.

Uso: python tools/crear_gif_curso.py
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps


ROOT = Path(__file__).resolve().parents[1]
MEDIA = ROOT / "aula" / "media"
DESTINO = MEDIA / "curso_en_accion.gif"
TAMANO = (960, 540)
FONDO = "#0c1529"
BLANCO = "#f7fbff"
ACENTO = "#6ee7c8"

ESCENAS = [
    ("unidad2_ggplot/diapositivas/01.webp", "De los datos a las preguntas"),
    ("../recursos/simulacion_r/slide-02.png", "Simulaciones para aprender R"),
    ("../recursos/simulacion_r/slide-10.png", "Explorar distribuciones y comparar grupos"),
    ("unidad2_ggplot/fuentes/figuras/f_facetas.png", "ggplot2: construir una figura capa por capa"),
    ("unidad2_ggplot/fuentes/figuras/f_piramide.png", "Elegir una visualización que comunique"),
    ("unidad5_dashboards/fuentes/figuras/i1.png", "Tableros con datos reales"),
    ("unidad5_dashboards/fuentes/figuras/d1.png", "Series y comparaciones interactivas"),
    ("unidad5_tablero_shiny/fuentes/capturas/v4.png", "Shiny: crear experiencias con R"),
    ("unidad5_looker/fuentes/figuras/l7.png", "Looker Studio: explorar y compartir"),
    ("unidad7_earth_engine/fuentes/recortes/08_color_natural_mapa.png", "Mapas para comprender el territorio"),
]


def fuente(puntos: int, negrita: bool = False) -> ImageFont.FreeTypeFont:
    nombres = (
        ["/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]
        if negrita else
        ["/System/Library/Fonts/Supplemental/Arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]
    )
    for nombre in nombres:
        if Path(nombre).exists():
            return ImageFont.truetype(nombre, puntos)
    return ImageFont.load_default()


def portada(titulo: str, subtitulo: str) -> Image.Image:
    im = Image.new("RGB", TAMANO, FONDO)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((48, 45, 912, 495), radius=32, outline="#2e466b", width=2)
    d.rounded_rectangle((75, 74, 224, 111), radius=18, fill=ACENTO)
    d.text((95, 80), "AULA UNC", font=fuente(20, True), fill=FONDO)
    d.text((78, 194), titulo, font=fuente(50, True), fill=BLANCO)
    d.text((80, 278), subtitulo, font=fuente(26), fill="#d7e3f4")
    d.rounded_rectangle((80, 420, 460, 430), radius=5, fill=ACENTO)
    return im


def escena(ruta: Path, titulo: str, indice: int) -> Image.Image:
    with Image.open(ruta) as original:
        contenido = ImageOps.contain(original.convert("RGB"), (884, 420), Image.Resampling.LANCZOS)
    im = Image.new("RGB", TAMANO, FONDO)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((24, 20, 936, 460), radius=14, fill="#e8eef5")
    x = (960 - contenido.width) // 2
    y = 27 + (426 - contenido.height) // 2
    im.paste(contenido, (x, y))
    d.rectangle((0, 462, 960, 540), fill=FONDO)
    d.text((31, 481), titulo, font=fuente(26, True), fill=BLANCO)
    d.text((850, 486), f"{indice:02d}/10", font=fuente(16), fill=ACENTO)
    return im


def main() -> None:
    rutas = [(MEDIA / relativa, titulo) for relativa, titulo in ESCENAS]
    faltantes = [str(ruta) for ruta, _ in rutas if not ruta.is_file()]
    if faltantes:
        raise FileNotFoundError("Faltan imágenes del curso: " + ", ".join(faltantes))
    cuadros = [portada("Visualización de datos", "Del primer gráfico al tablero interactivo")]
    cuadros.extend(escena(ruta, titulo, i) for i, (ruta, titulo) in enumerate(rutas, 1))
    cuadros.append(portada("Aprender haciendo", "R, Python, dashboards y mapas en un aula interactiva"))
    paleta = [cuadro.quantize(colors=96, method=Image.Quantize.MEDIANCUT) for cuadro in cuadros]
    paleta[0].save(
        DESTINO,
        save_all=True,
        append_images=paleta[1:],
        duration=[1600] + [1900] * len(ESCENAS) + [2200],
        loop=0,
        optimize=True,
        disposal=2,
    )


if __name__ == "__main__":
    main()
