# Aula abierta (copia pública del curso)

Copia neutral del aula para compartir con un enlace. Se genera sola en cada publicación de GitHub Pages y queda en `…/aula-abierta/index.html`.

## Qué es
- La misma interfaz y el mismo contenido del curso (módulos, presentaciones, videos, lecturas, datos abiertos, quizzes y práctica de código en R y Python).
- No hay cuentas ni servidor. Al abrirla se crea un visitante local, solo en el navegador: los quizzes y la práctica se guardan ahí y no se envían a ninguna parte.
- Es independiente del aula con matrícula: no usa Firebase y no toca notas ni datos de estudiantes.

## Qué no incluye
Foros, calendario, calificaciones, perfil, panel docente, perfil del docente, carpetas de Drive, enlaces a Moodle, actividades y entregas, guía del trabajo final, descargas de las presentaciones (.pdf y .pptx) y el taller de contrataciones públicas.
Las diapositivas se publican con el encabezado institucional reemplazado por «Curso abierto · Visualización de Datos».

## Cómo se genera
```bash
python tools/build_aula.py          # aula completa en site/aula
python tools/build_aula_abierta.py  # copia pública en site/aula-abierta
```
`tools/build_aula_abierta.py` termina con error si queda texto institucional en la copia (se ejecuta en `pages.yml`, antes de publicar).
En `aula/aula.js` la copia se activa con `config.publica` (solo la define este generador); el aula real no cambia.

## Límites conocidos
- Se mantienen las fuentes de datos (por ejemplo DNIT, MAG, DNCP) como atribución de los datasets.
- Los enlaces a Colab, a los `.Rmd` y a los datasets apuntan al repositorio, cuya URL lleva el nombre `curso_visualiza_datos_UNC`; la URL de la propia aula abierta también lo lleva. Para que ni la URL lo muestre hace falta un repositorio con otro nombre.
- Los archivos fuente del repositorio (`.Rmd`, notebooks) conservan sus encabezados originales.
