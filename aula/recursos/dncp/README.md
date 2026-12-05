# Taller DNCP: uniones, anomalías y visualización

Material docente para Visualización de Datos, FACET-UNC. Los datos proceden de los archivos CSV comprimidos de 2025 publicados por la Dirección Nacional de Contrataciones Públicas. Consulta: 2026-12-05.

## Archivos

1. `descargar_datos.R`: descarga dos ZIP oficiales y extrae cinco tablas.
2. `preparar_modelo_looker.R`: une las tablas con `data.table`, verifica claves y exporta `modelo_dncp_looker.csv`.
3. `figuras_anomalias.R`: reproduce cinco figuras y una curva de concentración a partir de los CSV originales.
4. `modelo_dncp_looker.csv` y `modelo_dncp_looker.xlsx`: la misma tabla derivada, lista para importar en Data Studio, una fila por adjudicación.
5. `fig_*.png`: figuras verificadas del taller.
6. `Presentacion_DNCP_anomalias_UNC.pdf` y `.pptx`: presentación de 33 diapositivas para seguir y proyectar el ensayo en clase. El PPTX contiene imágenes de las diapositivas; los scripts R anteriores contienen el código editable y reproducible.

Ejecutar los tres scripts en ese orden en RStudio, con este directorio como carpeta de trabajo. Se requieren los paquetes `data.table` y `ggplot2`.

## Modelo de datos

| Archivo | Granularidad | Clave de unión |
| --- | --- | --- |
| `records.csv` | proceso | `compiledRelease/id` |
| `awards.csv` | adjudicación | ID del proceso e ID de adjudicación |
| `awa_suppliers.csv` | proveedor por adjudicación | ID del proceso e ID de adjudicación |
| `contracts.csv` | contrato | ID del proceso e ID de adjudicación; contrato como clave propia |
| `con_imp_transactions.csv` | transacción por contrato | ID del proceso e ID de contrato |

Las tablas de proveedores, contratos y transacciones se resumen **antes** de unirlas a la tabla de adjudicaciones. Así, las 12.739 filas del modelo final mantienen una adjudicación por fila. Entre ellas, 12.389 pertenecen a grupos de al menos 50 adjudicaciones y 58 superan el umbral estadístico del ejercicio.

El archivo 2025 contiene registros con fechas anteriores a 2025. También aparecen fechas imposibles o improbables, como años 0004, 2055 y 3333. El año identifica el paquete descargado; no debe interpretarse como un filtro de fecha de todos sus eventos. Antes de graficar una tendencia, auditar el rango y filtrar el periodo de interés. El tablero aplica `mes` que empieza por `2025` únicamente a su serie mensual.

## Propuesta de tablero

En Data Studio, cargar `modelo_dncp_looker.xlsx` mediante el conector **Microsoft Excel**, seleccionar `modelo_dncp` y usar la primera fila como encabezados. Configurar `fecha` como fecha; `monto_adjudicado_pyg`, `valor_contratos_pyg`, `oferentes`, `proveedores`, `contratos`, `transacciones`, `n_grupo` y `z_robusto` como números. El conector detectó `valor_transacciones_pyg` como texto en la importación; corregir su tipo antes de usarlo en métricas. `alerta` y `evaluable` son dimensiones de texto.

- Controles: categoría, modalidad, entidad, alerta y rango de fecha.
- Indicadores: número de adjudicaciones, suma de montos adjudicados, alertas y porcentaje de alertas entre evaluables.
- Figuras: distribución de montos en escala logarítmica, mapa de calor de alertas por modalidad y categoría, dispersión de oferentes y montos, ranking de casos atípicos.
- Tabla: caso, categoría, modalidad, entidad, monto, oferentes, contratos, transacciones y `z_robusto`.

`valor_transacciones_pyg` suma únicamente transacciones positivas registradas en guaraníes y vinculadas a contratos con ID de adjudicación. Puede estar incompleto; no equivale automáticamente al gasto ejecutado. Las alertas comparan `log10(monto)` mediante mediana y `mad()` dentro de cada categoría y modalidad. `z > 3` es un umbral didáctico y no constituye una calificación legal ni una prueba de irregularidad.

Fuentes oficiales: [Adjudicaciones](https://www.contrataciones.gov.py/datos/adjudicaciones), [Contratos](https://www.contrataciones.gov.py/datos/contratos), [estándar OCDS aplicado por DNCP](https://www.contrataciones.gov.py/datos/open-contracting-info).
