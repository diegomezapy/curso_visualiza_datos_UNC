fuentes <- c(
  adjudicaciones = "https://www.contrataciones.gov.py/images/opendata-v3/final/ocds/2025/awa-masivo.zip",
  contratos = "https://www.contrataciones.gov.py/images/opendata-v3/final/ocds/2025/con-masivo.zip"
)
archivos <- list(
  adjudicaciones = c("records.csv", "awards.csv", "awa_suppliers.csv"),
  contratos = c("contracts.csv", "con_imp_transactions.csv")
)

for (nombre in names(fuentes)) {
  destino <- paste0(nombre, "_2025.zip")
  if (!file.exists(destino)) {
    download.file(fuentes[[nombre]], destino, mode = "wb", quiet = FALSE)
  }
  disponibles <- unzip(destino, list = TRUE)$Name
  stopifnot(all(archivos[[nombre]] %in% disponibles))
  unzip(destino, files = archivos[[nombre]], overwrite = TRUE)
}

stopifnot(all(file.exists(unlist(archivos, use.names = FALSE))))
invisible(normalizePath(unlist(archivos, use.names = FALSE)))
