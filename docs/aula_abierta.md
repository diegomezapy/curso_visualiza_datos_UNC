# Aula abierta (copia pública del curso)

Copia neutral del aula para compartir con un enlace. Se genera sola en cada publicación de GitHub Pages y queda en `…/aula-abierta/index.html`.

## Qué es
- La misma interfaz y el mismo contenido del curso (módulos, presentaciones, videos, lecturas, quizzes y práctica de código en R y Python).
- No hay cuentas ni servidor. Al abrirla se crea un visitante local, solo en el navegador: los quizzes y la práctica se guardan ahí y no se envían a ninguna parte.
- Es independiente del aula con matrícula: no usa Firebase y no toca notas ni datos de estudiantes.

## Sin instituciones ni personas reales
- Textos: las instituciones (la propia, organismos públicos, bancos, ministerios, diarios) y los autores citados se reemplazan por expresiones genéricas («un organismo estadístico», «una autoridad tributaria», «jerarquía perceptiva clásica»…). Las reglas están en `tools/neutral_abierta.py`.
- Diapositivas: se regeneran desde los `.pptx` con el texto neutralizado (`tools/slides_abiertas.py`), se retocan las capturas y figuras que llevan nombres dentro de la imagen y se quita el escudo. La salida se versiona en `aula/media_abierta/`, así el servidor de publicación no necesita LibreOffice.
- Lecturas y videos que nombran autores o instituciones se quitan; los enlaces a sitios institucionales y al repositorio original no se ofrecen.
- Se mantienen nombres de herramientas (Python, R, Plotly, Google Earth Engine, Looker Studio…), de lugares y de países.

## Qué no incluye
Foros, calendario, calificaciones, perfil, panel docente, perfil del docente, catálogo de datos abiertos, carpetas de Drive, enlaces a Moodle, actividades y entregas, guía del trabajo final, descargas de las presentaciones (.pdf y .pptx) y el taller de contrataciones públicas.

## Cómo se genera
```bash
python tools/build_aula.py          # aula completa en site/aula
python tools/build_aula_abierta.py  # copia pública en site/aula-abierta
python tools/slides_abiertas.py     # solo si cambian los .pptx (requiere LibreOffice y pdftoppm)
```
`tools/build_aula_abierta.py` termina con error si queda texto institucional o de autores en la copia (se ejecuta en `pages.yml`; si falla, la copia se descarta y el sitio principal se publica igual).
En `aula/aula.js` la copia se activa con `config.publica` (solo la define este generador); el aula real no cambia.

## Límites conocidos
- Los videos de YouTube son de terceros: al reproducirlos se ve el canal que los publicó.
- Algunos gráficos muestran nombres de aduanas y puertos de los datos de ejemplo, y las instrucciones de Earth Engine usan el identificador de colección `COPERNICUS/S2_SR_HARMONIZED`.
- El repositorio original (y su nombre) siguen siendo públicos; para que ni la dirección lo muestre hace falta publicar la copia en un repositorio aparte.
