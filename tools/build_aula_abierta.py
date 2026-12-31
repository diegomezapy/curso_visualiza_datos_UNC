"""Genera site/aula-abierta/: una copia pública y neutral del aula, pensada para compartir un enlace.

- Sin Firebase, sin cuentas reales y sin datos de estudiantes: el visitante es local (modo demo del navegador),
  con quizzes y práctica de código que viven solo en su navegador.
- Sin nombres de instituciones en las páginas, las diapositivas ni los textos; sin Drive, Moodle, foros,
  calendario, calificaciones ni descargas de las presentaciones originales.
- Se conservan las fuentes de datos (atribución) y los enlaces a Colab y al repositorio (cuya URL lleva el nombre del repositorio).

Uso: python tools/build_aula_abierta.py   (después de tools/build_aula.py)
Termina con error si queda texto institucional visible en la copia.
"""
import json
import re
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parents[1]
SRC = RAIZ / "site" / "aula"
DST = RAIZ / "site" / "aula-abierta"
if not SRC.exists():
    sys.exit("Falta site/aula: ejecutá antes tools/build_aula.py")
if DST.exists():
    shutil.rmtree(DST)
shutil.copytree(SRC, DST)

TITULO = "Curso abierto"
BANNER = "CURSO ABIERTO · VISUALIZACIÓN DE DATOS"

# ---------------------------------------------------------------- texto
REGLAS = [
    (r"Aula virtual · Visualización de Datos UNC", "Aula abierta · Visualización de Datos"),
    (r"MICD\s*·\s*FACET\s*[–-]\s*UNC", TITULO),
    (r"Maestría en Ingeniería y Ciencia de Datos\s*·\s*FACET\s*[–-]\s*UNC", TITULO),
    (r"MAESTRÍA EN INGENIERÍA Y CIENCIA DE DATOS\s*·\s*FACET\s*[–-]\s*UNC", BANNER),
    (r"MAESTRÍA EN INGENIERÍA Y CIENCIA DE DATOS", BANNER),
    (r"Facultad de Ciencias Exactas y Tecnológicas\s*·\s*Maestría en Ingeniería y Ciencia de Datos", "Práctica guiada"),
    (r"Universidad Nacional de Concepción", TITULO + " de Visualización de Datos"),
    (r"\(FACET-UNC\)", ""),
    (r"FACET\s*[–-]\s*UNC", ""),
    (r"\bMICD\b", "el curso"),
    (r" · Maestría en Periodismo y Comunicación Digital", ""),
]


def neutral(t: str) -> str:
    for pat, rep in REGLAS:
        t = re.sub(pat, rep, t)
    return t


def reescribir(ruta: Path):
    t = ruta.read_text(encoding="utf-8")
    n = neutral(t)
    if n != t:
        ruta.write_text(n, encoding="utf-8")


# ---------------------------------------------------------------- datos (data.js)
ruta_data = DST / "data.js"
crudo = ruta_data.read_text(encoding="utf-8")
datos = json.loads(crudo[len("window.CURSO="):].rstrip().rstrip(";"))

cfg = datos["config"]
cfg.pop("firebase", None)
cfg["publica"] = True
cfg["programa"] = TITULO
cfg["semestre"] = ""
cfg["moodle_curso"] = ""
cfg["contacto_docente"] = ""
cfg["formulario_entregas"] = ""
cfg["fechas"] = {}
cfg["agenda"] = {"endpoint": ""}
cfg.pop("dncp", None)
cfg["demo"] = {"docentes": []}
cfg["drive"] = {"raiz": "", "programa": "", "datos": "", "entregas": "", "trabajo_practico": "", "integrador": "",
                "sesiones": {str(n): "" for n in range(1, 9)}}
datos["clases_moodle"] = []
datos["agenda_base"] = {"eventos": [], "nota": ""}
datos["materiales"] = []
datos["tutor"] = {}  # perfil y afiliaciones del docente: no van en la copia pública
for s in datos["sesiones"]:
    s["recursos"] = [r for r in s.get("recursos", []) if r.get("k") != "drive" and not str(r.get("u", "")).startswith("../")]
    for m in s.get("media") or []:
        m["pdf"] = m["base"].rsplit("/", 1)[0] + "/presentacion.pdf"
        m["pptx"] = m["base"].rsplit("/", 1)[0] + "/presentacion.pptx"
ruta_data.write_text("window.CURSO=" + json.dumps(datos, ensure_ascii=False) + ";", encoding="utf-8")

# ---------------------------------------------------------------- archivos y carpetas que no van
shutil.rmtree(DST / "recursos" / "dncp", ignore_errors=True)
for p in list(DST.rglob("*.pdf")) + list(DST.rglob("*.pptx")):
    p.unlink()

# ---------------------------------------------------------------- reescritura de texto
for patron in ("data.js", "index.html", "aula.js", "practicas/*.js", "tareas/*.html", "media/*/slides.json"):
    for f in DST.glob(patron):
        reescribir(f)

idx = DST / "index.html"
h = idx.read_text(encoding="utf-8")
h = re.sub(r'<div class="side-foot">.*?</div>', "", h, flags=re.S)
idx.write_text(h, encoding="utf-8")

# ---------------------------------------------------------------- imágenes de las diapositivas
FUENTES = ["/usr/share/fonts/opentype/inter/Inter-SemiBold.otf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]


def fuente(tam):
    """Primera tipografía disponible; en el runner de GitHub no está Inter, así que cae en DejaVu o en la que trae Pillow."""
    for ruta in FUENTES:
        try:
            return ImageFont.truetype(ruta, tam)
        except OSError:
            continue
    return ImageFont.load_default(size=tam)


for deck in ("unidad1", "unidad2_eleccion", "unidad2_ggplot", "unidad5_dashboards", "unidad5_tablero_shiny", "unidad5_looker"):
    f = DST / "media" / deck / "diapositivas" / "01.webp"
    im = Image.open(f).convert("RGB")
    w, hh = im.size
    d = ImageDraw.Draw(im)
    if deck == "unidad1":
        x0, y0, x1, y1 = 112, 152, 640, 182
        tam = 20
        d.rectangle((x0, y0, x1, y1), fill=im.getpixel((x1 + 40, (y0 + y1) // 2)))
        tx, ty = 121, 156
    else:
        x0, y0, x1, y1 = 70, 142, 640, 172
        tam = 19
        d.rectangle((x0, y0, x1, y1), fill=im.getpixel((x1 + 40, (y0 + y1) // 2)))
        tx, ty = 78, 146
    d.text((tx, ty), BANNER, font=fuente(tam), fill=(8, 118, 164))
    im.save(f, "WEBP", quality=92)

for f in sorted((DST / "media" / "unidad7_earth_engine" / "diapositivas").glob("*.webp")):
    im = Image.open(f).convert("RGB")
    d = ImageDraw.Draw(im)
    d.rectangle((60, 15, 1000, 100), fill=(255, 255, 255))
    d.text((78, 44), "Curso abierto · Visualización de Datos", font=fuente(30), fill=(40, 48, 58))
    im.save(f, "WEBP", quality=92)

# ---------------------------------------------------------------- verificación
PROHIBIDO = re.compile(r"\bFACET\b(?![a-záéíóúñ_])|Universidad|Facultad|Maestr[ií]a|MAESTR[ÍI]A|\bMICD\b|Moodle|Diego Meza|facet-unc|\bUNC\b", re.S)
CLAVES_NEUTRAS = re.compile(r"moodle_curso|clases_moodle")  # nombres de campos, no texto visible
URL_REPO = re.compile(r"https?://[^\s\"'<>)]*curso_visualiza_datos_UNC[^\s\"'<>)]*")
hallazgos = []
for f in DST.rglob("*"):
    if not f.is_file() or f.suffix.lower() not in {".js", ".mjs", ".html", ".json", ".md", ".css", ".csv", ".txt"}:
        continue
    if f.name == "aula.js":
        continue  # el código incluye vistas inalcanzables en esta copia; se comprueba el texto que se muestra (ver pruebas de navegador)
    t = CLAVES_NEUTRAS.sub("", URL_REPO.sub("", f.read_text(encoding="utf-8", errors="ignore")))
    for m in PROHIBIDO.finditer(t):
        a = max(0, m.start() - 50)
        hallazgos.append(f"{f.relative_to(DST)}: …{t[a:m.end() + 50]!r}")
print("aula abierta generada en", DST)
if hallazgos:
    print(f"ATENCIÓN: {len(hallazgos)} hallazgo(s) de texto institucional:")
    for x in hallazgos[:40]:
        print("  ", x)
    sys.exit(1)
print("verificación de texto: sin menciones institucionales")
