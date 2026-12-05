suppressPackageStartupMessages(library(data.table))

r <- fread("records.csv")
a <- fread("awards.csv")
s <- fread("awa_suppliers.csv")
c <- fread("contracts.csv")
t <- fread("con_imp_transactions.csv")

setnames(r,
  c("compiledRelease/id", "compiledRelease/buyer/name",
    "compiledRelease/tender/mainProcurementCategory",
    "compiledRelease/tender/procurementMethodDetails",
    "compiledRelease/tender/numberOfTenderers"),
  c("proceso_id", "entidad", "categoria", "modalidad", "oferentes"))
setnames(a,
  c("compiledRelease/id", "compiledRelease/awards/0/id",
    "compiledRelease/awards/0/date", "compiledRelease/awards/0/value/amount",
    "compiledRelease/awards/0/value/currency", "compiledRelease/awards/0/status"),
  c("proceso_id", "adjudicacion_id", "fecha", "monto", "moneda", "estado"))
setnames(s,
  c("compiledRelease/id", "compiledRelease/awards/0/id",
    "compiledRelease/awards/0/suppliers/0/id"),
  c("proceso_id", "adjudicacion_id", "proveedor_id"))
setnames(c,
  c("compiledRelease/id", "compiledRelease/contracts/0/id",
    "compiledRelease/contracts/0/awardID",
    "compiledRelease/contracts/0/value/amount",
    "compiledRelease/contracts/0/value/currency"),
  c("proceso_id", "contrato_id", "adjudicacion_id",
    "monto_contrato", "moneda_contrato"))
setnames(t,
  c("compiledRelease/id", "compiledRelease/contracts/0/id",
    "compiledRelease/contracts/0/implementation/transactions/0/id",
    "compiledRelease/contracts/0/implementation/transactions/0/value/amount",
    "compiledRelease/contracts/0/implementation/transactions/0/value/currency"),
  c("proceso_id", "contrato_id", "transaccion_id",
    "monto_transaccion", "moneda_transaccion"))

# Cada fuente auxiliar se resume antes de unirla con adjudicaciones.
s <- s[!is.na(adjudicacion_id) & nzchar(adjudicacion_id)]
proveedores <- s[, .(
  proveedores = uniqueN(proveedor_id[!is.na(proveedor_id) & nzchar(proveedor_id)])
), by = .(proceso_id, adjudicacion_id)]

t[, monto_transaccion := as.numeric(monto_transaccion)]
t <- t[!is.na(contrato_id) & nzchar(contrato_id) &
         moneda_transaccion == "PYG" & is.finite(monto_transaccion) &
         monto_transaccion > 0]
transacciones <- t[, .(
  transacciones = uniqueN(transaccion_id),
  valor_transacciones_pyg = sum(monto_transaccion)
), by = .(proceso_id, contrato_id)]

c <- c[!is.na(contrato_id) & nzchar(contrato_id) &
         !is.na(adjudicacion_id) & nzchar(adjudicacion_id)]
stopifnot(!anyDuplicated(c[, .(proceso_id, contrato_id)]))
c[, monto_contrato := as.numeric(monto_contrato)]
c <- merge(c, transacciones, by = c("proceso_id", "contrato_id"),
           all.x = TRUE)
contratos <- c[, .(
  contratos = uniqueN(contrato_id),
  valor_contratos_pyg = sum(fifelse(moneda_contrato == "PYG" &
                                      is.finite(monto_contrato) &
                                      monto_contrato > 0,
                                    monto_contrato, 0)),
  transacciones = sum(fcoalesce(transacciones, 0L)),
  valor_transacciones_pyg = sum(fcoalesce(valor_transacciones_pyg, 0))
), by = .(proceso_id, adjudicacion_id)]

a[, monto := as.numeric(monto)]
a <- a[estado %in% c("active", "closed") & moneda == "PYG" &
         is.finite(monto) & monto > 0]
r <- unique(r[, .(proceso_id, entidad, categoria, modalidad, oferentes)])
stopifnot(!anyDuplicated(r$proceso_id))
d <- merge(a, r, by = "proceso_id", all.x = TRUE)
d <- d[!is.na(entidad) & nzchar(entidad) &
         !is.na(categoria) & nzchar(categoria) &
         !is.na(modalidad) & nzchar(modalidad)]
stopifnot(nrow(d) == 12739L, !anyDuplicated(d$adjudicacion_id))

d <- merge(d, proveedores, by = c("proceso_id", "adjudicacion_id"),
           all.x = TRUE)
d <- merge(d, contratos, by = c("proceso_id", "adjudicacion_id"),
           all.x = TRUE)
stopifnot(nrow(d) == 12739L, !anyDuplicated(d$adjudicacion_id))
d[, `:=`(
  proveedores = fcoalesce(proveedores, 0L),
  contratos = fcoalesce(contratos, 0L),
  valor_contratos_pyg = fcoalesce(valor_contratos_pyg, 0),
  transacciones = fcoalesce(transacciones, 0L),
  valor_transacciones_pyg = fcoalesce(valor_transacciones_pyg, 0)
)]
d[, log_monto := log10(monto)]
d[, `:=`(
  n_grupo = .N,
  z = (log_monto - median(log_monto)) / mad(log_monto)
), by = .(categoria, modalidad)]
d[, evaluable := n_grupo >= 50 & is.finite(z)]
d[, alerta := evaluable & z > 3]
d[, categoria := fcase(categoria == "goods", "Bienes",
                       categoria == "services", "Servicios",
                       categoria == "works", "Obras",
                       default = categoria)]
d[, fecha := as.IDate(substr(fecha, 1L, 10L))]
d[, mes := fifelse(!is.na(fecha), format(fecha, "%Y-%m"), NA_character_)]
d[, caso_id := sprintf("A%05d", seq_len(.N))]

modelo <- d[, .(
  caso_id, entidad, categoria, modalidad, fecha, mes,
  monto_adjudicado_pyg = monto, log10_monto = log_monto,
  oferentes, proveedores, contratos, valor_contratos_pyg,
  transacciones, valor_transacciones_pyg,
  n_grupo, z_robusto = z,
  evaluable = fifelse(evaluable, "Sí", "No"),
  alerta = fifelse(alerta, "Sí", "No")
)]
stopifnot(nrow(modelo) == 12739L,
          modelo[evaluable == "Sí", .N] == 12389L,
          modelo[alerta == "Sí", .N] == 58L,
          !anyNA(modelo$caso_id))
fwrite(modelo, "modelo_dncp_looker.csv", bom = TRUE, na = "")

cat(sprintf("Filas del modelo: %s\n", nrow(modelo)))
cat(sprintf("Evaluables: %s; alertas: %s\n",
            modelo[evaluable == "Sí", .N], modelo[alerta == "Sí", .N]))
cat(sprintf("Con proveedor: %s; con contrato: %s; con transacciones: %s\n",
            modelo[proveedores > 0, .N], modelo[contratos > 0, .N],
            modelo[transacciones > 0, .N]))
