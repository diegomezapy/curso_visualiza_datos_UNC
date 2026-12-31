"""Reglas de neutralización de la copia pública (aula abierta): sin instituciones ni personas reales.
Las usan `build_aula_abierta.py` (data.js, slides.json, prácticas, tareas) y `slides_abiertas.py` (diapositivas).
Se mantienen nombres de herramientas (Python, R, Plotly, Google Earth Engine…): no son instituciones ni personas."""
import re

TITULO = "Curso abierto"
BANNER = "CURSO ABIERTO · VISUALIZACIÓN DE DATOS"

# Orden importa: primero las frases largas y las citas, al final los nombres sueltos.
REGLAS_PROPIAS = [
    # --- institución propia del curso
    (r"Aula virtual · Visualización de Datos UNC", "Aula abierta · Visualización de Datos"),
    (r"MICD\s*·\s*FACET\s*[–-]\s*UNC", TITULO),
    (r"Maestría en Ingeniería y Ciencia de Datos\s*·\s*FACET\s*[–-]\s*UNC", TITULO),
    (r"MAESTRÍA EN INGENIERÍA Y CIENCIA DE DATOS\s*·\s*FACET\s*[–-]\s*UNC", BANNER),
    (r"MAESTRÍA EN INGENIERÍA Y CIENCIA DE DATOS", BANNER),
    (r"Facultad de Ciencias Exactas y Tecnológicas\s*·\s*Maestría en Ingeniería y Ciencia de Datos", "Práctica guiada"),
    (r"Universidad Nacional de Concepción", TITULO + " de Visualización de Datos"),
    (r"\(FACET-UNC\)", ""),
    (r"FACET\s*[–-]\s*UNC ·", "Curso abierto ·"),
    (r"FACET\s*[–-]\s*UNC", ""),
    (r"\bMICD\b", "el curso"),
    (r" · Maestría en Periodismo y Comunicación Digital", ""),
]

REGLAS_TERCEROS = [
    # --- instituciones y organismos (nombre completo y sigla)
    (r"Dirección Nacional de Contrataciones Públicas(?: \(DNCP\))?", "una entidad de contrataciones públicas"),
    (r"Instituto Nacional de Estadística(?: \(INE\))?", "un organismo estadístico"),
    (r"INE Paraguay · un organismo estadístico", "Organismo estadístico nacional"),
    (r"Banco Central del Paraguay(?: \(BCP\))?", "un banco central"),
    (r"Ministerio de Economía y Finanzas(?: \(MEF\))?", "un ministerio de economía"),
    (r"Secretaría de la Función Pública(?: \(SFP\))?", "un organismo de función pública"),
    (r"Encuesta Permanente de Hogares Continua(?: \((?:EPHC|INE)\))?", "Encuesta de hogares"),
    (r"microdato público de la EPHC anual (\d{4})[–-](\d{4}) del INE", r"microdato público de una encuesta de hogares anual \1–\2"),
    (r"\bBanco Mundial · Indicadores de desarrollo \(WDI\)", "Organismo multilateral · Indicadores de desarrollo"),
    (r"\(Banco Mundial\)", ""),
    (r"\bBanco Mundial\b", "un organismo multilateral"),
    (r"\bWDI\b", "indicadores de desarrollo"),
    (r"Censo Agropecuario Nacional (\d{4})\s*\(MAG\)", r"Censo agropecuario nacional \1"),
    (r"MAG \(\d{4}\)\. Censo Agropecuario Nacional", "Censo agropecuario nacional"),
    (r"datos oficiales del MAG", "datos oficiales de un censo agropecuario"),
    (r"Fuente: MAG, Censo Agropecuario Nacional", "Fuente: censo agropecuario nacional"),
    (r"\bdel MAG\b", "del ministerio agropecuario"),
    (r"\bMAG\b", "el ministerio agropecuario"),
    (r"\s*\(DNIT\)", ""),
    (r"\s*\(DNCP\)", ""),
    (r"\s*\(INE\)", ""),
    (r"\s*\(SFP\)", ""),
    (r"\s*\(MEF\)", ""),
    (r"\s*\(BCP\)", ""),
    (r"\bbase de datos abiertos de aduanas\b", "base de datos abiertos de aduanas"),
    (r"\bde la DNIT\b", "de la autoridad tributaria"),
    (r"\bla DNIT\b", "la autoridad tributaria"),
    (r"\bDNIT\b", "una autoridad tributaria"),
    (r"\bde la DNCP\b", "de la entidad de contrataciones"),
    (r"\bDNCP\b", "una entidad de contrataciones públicas"),
    (r"\bdel INE\b", "de un organismo estadístico"),
    (r"\bel INE\b", "un organismo estadístico"),
    (r"\bINE\b", "un organismo estadístico"),
    (r"\bBCP\b", "un banco central"),
    (r"\bSFP\b", "un organismo de función pública"),
    (r"\bMEF\b", "un ministerio de economía"),
    (r"la EPHC", "la encuesta de hogares"),
    (r"\bEPHC\b", "encuesta de hogares"),
    (r"\bOCDS\b", "estándar abierto de contrataciones"),
    (r"\bOCDS\b", "estándar abierto de contrataciones"),
    # --- prensa
    (r"Última Hora", "Diario A"),
    (r"ABC Color", "Diario B"),
    (r"La Nación", "Diario C"),
    # --- autores citados
    (r"\s*\(Cleveland\s*(?:&|y|-)\s*McGill\)", ""),
    (r"jerarquía perceptiva de Cleveland\s*[-–&]\s*McGill", "jerarquía perceptiva clásica"),
    (r"jerarquía de Cleveland\s*[-–&]\s*McGill", "jerarquía perceptiva clásica"),
    (r"Cleveland\s*(?:&|y|-)\s*McGill", "la jerarquía perceptiva clásica"),
    (r"\s*\(Anscombe\)", " (cuarteto clásico)"),
    (r"[Cc]uarteto de Anscombe", "cuarteto estadístico clásico"),
    (r"Ver Anscombe y Datasaurus", "Ver el cuarteto clásico y Datasaurus"),
    (r"\bAnscombe\b", "cuarteto clásico"),
    (r"data-ink ratio de Tufte", "data-ink ratio"),
    (r"\s*\(Tufte\)", ""),
    (r"\bTufte\b", "la teoría clásica"),
    (r"Paleta de Okabe[-–]Ito", "Paleta apta para daltonismo"),
    (r"paletas seguras \(Okabe[-–]Ito, viridis\)", "paletas seguras (aptas para daltonismo, viridis)"),
    (r"\s*\(Okabe[-–]Ito\)", ""),
    (r"Okabe\s*(?:&|y|-)\s*Ito", "paleta apta para daltonismo"),
    (r"Referencia: mastering-shiny\.org \(Wickham\)", "Referencia: libro abierto sobre Shiny"),
    (r"\s*Few \(2013\) y Wickham, Mastering Shiny\.", ""),
    (r"\s*\(Few, 2013\)", ""),
    (r"Few, S\. \(2013\)\. Information Dashboard Design\.[^\"]*", "Referencia: libro de diseño de tableros (2013)."),
    (r"Cleveland, W\. y McGill, R\. \(1984\)\. Graphical perception\.[^\"]*", "Referencia: estudio clásico de percepción gráfica (1984)."),
    (r"Shneiderman, B\. \(1996\)\. The eyes have it[^\"]*", "Referencia: principio clásico de visualización interactiva (1996)."),
    (r"mantra de Shneiderman", "mantra de la visualización interactiva"),
    (r"Basado en Few \(2013\) y en", "Basado en"),
    (r"Dirección Nacional de Ingresos Tributarios(?: \(absorbió a la Aduana\))?", "una autoridad tributaria"),
    (r"datos\.sfp\.gov\.py", "el portal de datos abiertos"),
    (r"\bSENACSA\b", "un organismo sanitario"),
    (r"\bSITUFIN\b", "el sistema de información fiscal"),
    (r"datos del SICCA", "datos de su sistema de información"),
    (r"Red Zachary Karate Club", "Red de un club deportivo"),
    (r"Red Les Misérables", "Red de personajes de una novela"),
]

# Lo que no debe quedar en ningún texto visible de la copia pública.
PROHIBIDO = re.compile(
    r"\bFACET\b(?![a-záéíóúñ_])|Universidad|Facultad|Maestr[ií]a|MAESTR[ÍI]A|\bMICD\b|Moodle|Diego|Meza|facet-unc|\bUNC\b|diegomezapy|"
    r"\bDNIT\b|\bDNCP\b|\bINE\b|\bMAG\b|\bBCP\b|\bMEF\b|\bSFP\b|\bEPHC\b|Banco Mundial|Banco Central|Última Hora|ABC Color|La Nación|"
    r"Ministerio|Secretar[ií]a de la Función|Instituto Nacional|Dirección Nacional|"
    r"Cleveland|McGill|Tufte|Wickham|Wilke|Cairo\b|Anscombe|Okabe|\bFew\b|Shneiderman|Knaflic|Munzner|Healy|Tukey|Bertin|Minard|Nightingale|Rosling|"
    r"\.gov\.py|\.edu\.py|worldbank|datos\.sfp|SENACSA|SITUFIN|SICCA|Zachary|Royal Statistical|\bUOC\b|\bEOI\b|Allaire|Grolemund")


REGLAS = REGLAS_PROPIAS + REGLAS_TERCEROS
# Enlaces a sitios de instituciones o al repositorio original: la copia pública no los ofrece.
URL_PROHIBIDA = re.compile(r"\.gov\.py|\.edu\.py|worldbank|diegomezapy|curso_visualiza_datos|facet-unc|moodle", re.I)
# Autores citados en lecturas/videos: se quita la referencia completa.
AUTORES = re.compile(r"Wilke|Cairo\b|\bFew\b|Okabe|Tufte|Wickham|Knaflic|Healy|Munzner|Shneiderman|Tukey|Cleveland|Rosling|Berinato|Kirk\b|"
                     r"Xie\b|Allaire|Grolemund|\bUOC\b|\bEOI\b|\bUCH\b|Royal Statistical|SENACSA|SITUFIN|Ministerio|DNIT|DNCP|\bINE\b|\bMAG\b|Banco Mundial|Banco Central|Universidad|Facultad")


def neutro_propio(t: str) -> str:
    """Solo la institución del curso (para archivos de código, donde las reglas amplias podrían tocar identificadores)."""
    for pat, rep in REGLAS_PROPIAS:
        t = re.sub(pat, rep, t)
    return t


def neutro(t: str) -> str:
    for pat, rep in REGLAS:
        t = re.sub(pat, rep, t)
    return t


def neutro_json(o):
    """Aplica `neutro` a todas las cadenas de una estructura JSON."""
    if isinstance(o, str):
        return neutro(o)
    if isinstance(o, list):
        return [neutro_json(x) for x in o]
    if isinstance(o, dict):
        return {k: neutro_json(v) for k, v in o.items()}
    return o
