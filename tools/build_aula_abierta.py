"""Genera site/aula-abierta/: una copia pública y neutral del aula, pensada para compartir un enlace.

- Sin Firebase, sin cuentas reales y sin datos de estudiantes: el visitante es local (modo demo del navegador),
  con quizzes y práctica de código que viven solo en su navegador.
- Sin nombres de instituciones en las páginas, las diapositivas ni los textos; sin Drive, Moodle, foros,
  calendario, calificaciones ni descargas de las presentaciones originales.
- Sin instituciones ni personas reales: fuentes de datos, prensa y autores citados se reemplazan por nombres genéricos;
  sin enlaces al repositorio original ni a sitios institucionales.

Uso: python tools/build_aula_abierta.py   (después de tools/build_aula.py)
Termina con error si queda texto institucional visible en la copia.
"""
import json
import re
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from neutral_abierta import AUTORES, BANNER, PROHIBIDO, TITULO, URL_PROHIBIDA, neutro, neutro_json, neutro_propio  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
SRC = RAIZ / "site" / "aula"
DST = RAIZ / "site" / "aula-abierta"
if not SRC.exists():
    sys.exit("Falta site/aula: ejecutá antes tools/build_aula.py")
if DST.exists():
    shutil.rmtree(DST)
shutil.copytree(SRC, DST)
NO_DISPONIBLE = "../no-disponible"  # el saneador de aula.js quita los enlaces que apuntan fuera de la copia


def reescribir(ruta: Path, f=neutro):
    t = ruta.read_text(encoding="utf-8")
    n = f(t)
    if n != t:
        ruta.write_text(n, encoding="utf-8")


def depurar(o):
    """Quita referencias a autores y reemplaza enlaces a instituciones o al repositorio original."""
    if isinstance(o, str):
        return NO_DISPONIBLE if URL_PROHIBIDA.search(o) and re.match(r"https?://|\.\./", o) else o
    if isinstance(o, list):
        res = []
        for x in o:
            if isinstance(x, dict) and "t" in x and ("u" in x or "id" in x) and AUTORES.search(str(x.get("t", "")) + " " + str(x.get("nota", ""))):
                continue
            res.append(depurar(x))
        return res
    if isinstance(o, dict):
        return {k: depurar(v) for k, v in o.items()}
    return o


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
datos = neutro_json(depurar(datos))
datos["config"]["raw"] = "."  # los datasets sintéticos se descargan de la propia copia (carpeta datos/)
ruta_data.write_text("window.CURSO=" + json.dumps(datos, ensure_ascii=False) + ";", encoding="utf-8")

# ---------------------------------------------------------------- datasets sintéticos de descarga directa
(DST / "datos").mkdir(exist_ok=True)
for archivo, _ in datos["datasets"]:
    shutil.copy(RAIZ / "datos" / archivo, DST / "datos" / archivo)

# ---------------------------------------------------------------- archivos y carpetas que no van
shutil.rmtree(DST / "recursos" / "dncp", ignore_errors=True)
for p in list(DST.rglob("*.pdf")) + list(DST.rglob("*.pptx")):
    p.unlink()

# ---------------------------------------------------------------- reescritura de texto
ENLACE_INST = re.compile(r'<a\b[^>]*href="[^"]*(?:\.gov\.py|\.edu\.py|worldbank|diegomezapy|curso_visualiza_datos)[^"]*"[^>]*>(.*?)</a>', re.S | re.I)
for patron in ("index.html", "practicas/*.js", "tareas/*.html", "media/*/slides.json"):
    for f in DST.glob(patron):
        reescribir(f)
for f in DST.glob("tareas/*.html"):
    reescribir(f, lambda t: ENLACE_INST.sub(r"\1", t))
reescribir(DST / "aula.js", neutro_propio)  # código: solo la institución del curso
reescribir(DST / "aula.js", lambda t: t.replace('u.hostname === "diegomezapy.github.io" && u.pathname === "/curso_visualiza_datos_UNC/aula/index.html"', 'false')
           .replace("Visualizacion de Datos UNC", "Visualizacion de Datos")
           .replace("cd curso_visualiza_datos_UNC", "cd aula-visualizacion-datos")
           .replace("con acceso institucional FACET para", "para"))

idx = DST / "index.html"
h = idx.read_text(encoding="utf-8")
h = re.sub(r'<div class="side-foot">.*?</div>', "", h, flags=re.S)
idx.write_text(h, encoding="utf-8")

# ---------------------------------------------------------------- diapositivas neutralizadas (aula/media_abierta, ver tools/slides_abiertas.py)
ORIGEN = RAIZ / "aula" / "media_abierta"
for carpeta in sorted(ORIGEN.glob("*")):
    destino = DST / "media" / carpeta.name / "diapositivas"
    if not destino.exists():
        sys.exit(f"Falta {destino}: las diapositivas neutralizadas no coinciden con el aula")
    shutil.rmtree(destino)
    shutil.copytree(carpeta / "diapositivas", destino)

# ---------------------------------------------------------------- verificación
CLAVES_NEUTRAS = re.compile(r"moodle_curso|clases_moodle")  # nombres de campos, no texto visible
hallazgos = []
for f in DST.rglob("*"):
    if not f.is_file() or f.suffix.lower() not in {".js", ".mjs", ".html", ".json", ".md", ".css", ".csv", ".txt", ".py", ".r", ".rmd"}:
        continue
    if f.name == "aula.js":
        continue  # el código incluye vistas inalcanzables en esta copia; se comprueba el texto que se muestra (ver pruebas de navegador)
    t = CLAVES_NEUTRAS.sub("", f.read_text(encoding="utf-8", errors="ignore"))
    for m in PROHIBIDO.finditer(t):
        a = max(0, m.start() - 50)
        hallazgos.append(f"{f.relative_to(DST)}: …{t[a:m.end() + 50]!r}")
for m in re.finditer(r"diegomezapy|facet-unc|curso_visualiza|\bUNC\b|MICD|FACET", (DST / "aula.js").read_text(encoding="utf-8")):
    hallazgos.append(f"aula.js: …{m.group(0)!r}")
print("aula abierta generada en", DST)
if hallazgos:
    print(f"ATENCIÓN: {len(hallazgos)} hallazgo(s) de texto institucional:")
    for x in hallazgos[:40]:
        print("  ", x)
    sys.exit(1)
print("verificación de texto: sin menciones institucionales")
