suppressPackageStartupMessages(library(data.table))
suppressPackageStartupMessages(library(ggplot2))

r <- fread("records.csv")
a <- fread("awards.csv")
setnames(r,
  c("compiledRelease/id", "compiledRelease/buyer/name",
    "compiledRelease/tender/mainProcurementCategory",
    "compiledRelease/tender/procurementMethodDetails",
    "compiledRelease/tender/numberOfTenderers"),
  c("id", "entidad", "categoria", "modalidad", "oferentes"))
setnames(a,
  c("compiledRelease/id", "compiledRelease/awards/0/value/amount",
    "compiledRelease/awards/0/value/currency",
    "compiledRelease/awards/0/status"),
  c("id", "monto", "moneda", "estado"))
a[, monto := as.numeric(monto)]
a <- a[estado %in% c("active", "closed") & moneda == "PYG" &
         is.finite(monto) & monto > 0]
d <- merge(a, unique(r[, .(id, entidad)]), by = "id", all.x = TRUE)
d <- d[!is.na(entidad) & nzchar(entidad)]
d <- merge(d, unique(r[, .(id, categoria, modalidad, oferentes)]),
           by = "id", all.x = TRUE)
d <- d[!is.na(categoria) & nzchar(categoria) &
         !is.na(modalidad) & nzchar(modalidad)]
d[, log_monto := log10(monto)]
d[, `:=`(
  n_grupo = .N,
  z = (log_monto - median(log_monto)) / mad(log_monto)
), by = .(categoria, modalidad)]
d[, alerta := n_grupo >= 50 & is.finite(z) & z > 3]
stopifnot(nrow(d) == 12739L,
          nrow(d[n_grupo >= 50]) == 12389L,
          nrow(d[alerta == TRUE]) == 58L)

d[, categoria_es := factor(categoria,
  levels = c("goods", "services", "works"),
  labels = c("Bienes", "Servicios", "Obras"))]
pal <- c("Bienes" = "#087C97", "Servicios" = "#63A99F",
         "Obras" = "#E8795B")
theme_doc <- theme_minimal(base_size = 16) +
  theme(plot.title = element_blank(),
        plot.subtitle = element_blank(),
        panel.grid.minor = element_blank(),
        panel.grid.major.x = element_line(color = "#E2EAF0"),
        panel.grid.major.y = element_blank(),
        axis.title = element_text(color = "#142C46", face = "bold"),
        axis.text = element_text(color = "#233F56"),
        legend.title = element_blank(),
        plot.margin = margin(12, 20, 14, 16))
guardar <- function(p, nombre) {
  ggsave(nombre, plot = p + theme_doc, width = 11.4,
         height = 4.3, units = "in", dpi = 160, bg = "#F8FAFC")
}
etiqueta_monto <- function(x) {
  ifelse(x < 1e9,
         paste0(format(round(x / 1e6), big.mark = ".",
                       decimal.mark = ",", scientific = FALSE,
                       trim = TRUE), " M"),
         paste0(format(round(x / 1e9), big.mark = ".",
                       decimal.mark = ",", scientific = FALSE,
                       trim = TRUE), " mil M"))
}

p_violin <- ggplot(d, aes(categoria_es, monto, fill = categoria_es)) +
  geom_violin(trim = FALSE, alpha = .75, color = "#3C5A6E", linewidth = .35) +
  geom_boxplot(width = .13, outlier.shape = NA, fill = "white",
               alpha = .85, linewidth = .45) +
  scale_fill_manual(values = pal, guide = "none") +
  scale_y_log10(breaks = c(1e6, 1e8, 1e10, 1e12),
                labels = etiqueta_monto) +
  labs(x = "Categoría de contratación", y = "Monto adjudicado (Gs, escala logarítmica)")
guardar(p_violin, "fig_violin_montos.png")

e <- d[n_grupo >= 50 & !is.na(oferentes) & oferentes >= 0]
p_scatter <- ggplot(e[alerta == FALSE], aes(oferentes, monto)) +
  geom_jitter(position = position_jitter(width = .22, height = 0, seed = 17),
              color = "#087C97", alpha = .12, size = 1.1) +
  geom_point(data = e[alerta == TRUE],
             aes(oferentes, monto), color = "#D95F43",
             size = 2.4, alpha = .92) +
  scale_y_log10(breaks = c(1e6, 1e8, 1e10, 1e12),
                labels = etiqueta_monto) +
  scale_x_continuous(breaks = c(0, 1, 2, 5, 10, 15, 20)) +
  coord_cartesian(xlim = c(0, 23)) +
  labs(x = "Número de oferentes registrados", y = "Monto adjudicado (Gs, escala logarítmica)")
guardar(p_scatter, "fig_scatter_oferentes.png")

h <- d[n_grupo >= 50, .(n = .N, alertas = sum(alerta),
                          tasa = 100 * mean(alerta)),
       by = .(categoria_es, modalidad)]
h[, modalidad := factor(modalidad,
  levels = rev(h[, .(n = sum(n)), by = modalidad][order(n)]$modalidad))]
h[, etiqueta := sprintf("%s%%\n(n=%s)",
                      formatC(tasa, format = "f", digits = 1,
                              decimal.mark = ","),
                      format(n, big.mark = ".", decimal.mark = ","))]
p_heat <- ggplot(h, aes(categoria_es, modalidad, fill = tasa)) +
  geom_tile(color = "#F8FAFC", linewidth = 1.5) +
  geom_text(aes(label = etiqueta), size = 3.8, color = "#142C46",
            lineheight = .95) +
  scale_fill_gradient(low = "#E7F3F2", high = "#E8795B",
                      limits = c(0, 6), name = "Alertas (%)") +
  labs(x = "Categoría", y = "Modalidad") +
  theme(legend.position = "right", axis.text.y = element_text(size = 10))
guardar(p_heat, "fig_mapa_calor_modalidad.png")

top <- d[alerta == TRUE][order(-z), head(.SD, 5), by = categoria_es]
top[, caso := paste0(as.character(categoria_es), " ", seq_len(.N)),
    by = categoria_es]
top[, caso := factor(caso, levels = top[order(z)]$caso)]
p_rank <- ggplot(top, aes(z, caso, color = categoria_es)) +
  geom_vline(xintercept = 3, color = "#64778A", linetype = "dashed") +
  geom_segment(aes(x = 3, xend = z, yend = caso), linewidth = 1) +
  geom_point(size = 3.6) +
  scale_color_manual(values = pal) +
  scale_x_continuous(limits = c(2.9, 5.8), breaks = seq(3, 5.5, .5)) +
  labs(x = "Distancia robusta respecto a pares (z)", y = NULL)
guardar(p_rank, "fig_ranking_alertas.png")

casos <- d[alerta == TRUE][order(-z), .SD[1], by = categoria_es]
perfiles <- d[n_grupo >= 50 & modalidad == "Licitación Pública Nacional"]
perfiles <- perfiles[categoria_es %in% casos$categoria_es]
p_perfiles <- ggplot(perfiles, aes(log_monto)) +
  geom_density(fill = "#8DC7C3", color = "#087C97", alpha = .55,
               linewidth = .7) +
  geom_vline(data = casos, aes(xintercept = log_monto),
             color = "#D95F43", linewidth = 1.3) +
  facet_wrap(~ categoria_es, nrow = 1, scales = "free_y") +
  scale_x_continuous(breaks = c(6, 8, 10, 12),
    labels = c("10⁶", "10⁸", "10¹⁰", "10¹²")) +
  labs(x = "Monto adjudicado (Gs, escala logarítmica)",
       y = "Densidad entre pares") +
  theme(axis.text.x = element_text(size = 12),
        strip.text = element_text(face = "bold", size = 16,
                                  color = "#142C46"))
guardar(p_perfiles, "fig_perfiles_casos.png")

lor <- d[n_grupo >= 50][order(monto), .(monto)]
lor[, `:=`(p = seq_len(.N) / .N, q = cumsum(monto) / sum(monto))]
fwrite(lor[seq(1L, .N, length.out = 101L), .(p, q)], "lorenz_101.csv")
stopifnot(abs(lor[.N]$q - 1) < 1e-10)
