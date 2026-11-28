/* Soluciones de referencia calculadas sobre los datos de cada consigna. */

// Cada fila corresponde a un paso de la unidad; R y Python calculan el mismo resultado.
const UNIDADES = {
  1: [
    ["length(valores)", "len(valores)"],
    ["sum(valores)", "sum(valores)"],
    ["max(valores)", "max(valores)"],
    ["mean(valores)", "sum(valores) / len(valores)"],
    ["sort(valores)", "sorted(valores)"],
    ["median(valores)", "statistics.median(valores)"],
    ["sum(valores > median(valores))", "sum(v > statistics.median(valores) for v in valores)"],
    ["max(valores) - min(valores)", "max(valores) - min(valores)"],
    ["mean(valores[valores < max(valores)])", "sum(v for v in valores if v < max(valores)) / sum(v < max(valores) for v in valores)"],
    ["mean(valores) - median(valores)", "statistics.mean(valores) - statistics.median(valores)"]
  ],
  2: [
    ["length(categorias)", "len(categorias)"],
    ["sum(categorias == \"A\")", "categorias.count(\"A\")"],
    ["sum(categorias == \"B\")", "categorias.count(\"B\")"],
    ["sort(unique(categorias))", "sorted(set(categorias))"],
    ["sum(categorias == \"C\")", "categorias.count(\"C\")"],
    ["sum(categorias == \"B\") - sum(categorias == \"A\")", "categorias.count(\"B\") - categorias.count(\"A\")"],
    ["as.integer(table(factor(categorias, levels=c(\"A\",\"B\",\"C\"))))", "[categorias.count(x) for x in [\"A\",\"B\",\"C\"]]"],
    ["names(sort(table(categorias), decreasing=TRUE))", "sorted(set(categorias), key=lambda x: (-categorias.count(x), x))"],
    ["as.numeric(prop.table(table(categorias))[\"B\"] * 100)", "categorias.count(\"B\") / len(categorias) * 100"],
    ["names(which.max(conteos))", "max(conteos, key=conteos.get)"]
  ],
  3: [
    ["sum(valores)", "sum(valores.values())"],
    ["unname(valores[\"B\"] - valores[\"A\"])", "valores[\"B\"] - valores[\"A\"]"],
    ["mean(valores)", "sum(valores.values()) / len(valores)"],
    ["nrow(datos)", "len(datos)"],
    ["datos$valor[datos$categoria == \"A\"]", "int(next(f[\"valor\"] for f in datos if f[\"categoria\"] == \"A\"))"],
    ["datos$valor[datos$categoria == \"B\"]", "int(next(f[\"valor\"] for f in datos if f[\"categoria\"] == \"B\"))"],
    ["datos$valor[datos$categoria == \"B\"] / datos$valor[datos$categoria == \"A\"]", "int(next(f[\"valor\"] for f in datos if f[\"categoria\"] == \"B\")) / int(next(f[\"valor\"] for f in datos if f[\"categoria\"] == \"A\"))"],
    ["(datos$valor[datos$categoria == \"B\"] - 90) / (datos$valor[datos$categoria == \"A\"] - 90)", "(int(next(f[\"valor\"] for f in datos if f[\"categoria\"] == \"B\")) - 90) / (int(next(f[\"valor\"] for f in datos if f[\"categoria\"] == \"A\")) - 90)"],
    ["(datos$valor[datos$categoria == \"B\"] - datos$valor[datos$categoria == \"A\"]) / datos$valor[datos$categoria == \"A\"] * 100", "(int(next(f[\"valor\"] for f in datos if f[\"categoria\"] == \"B\")) / int(next(f[\"valor\"] for f in datos if f[\"categoria\"] == \"A\")) - 1) * 100"],
    ["(datos$valor[datos$categoria == \"B\"] - 95) / (datos$valor[datos$categoria == \"A\"] - 95)", "(int(next(f[\"valor\"] for f in datos if f[\"categoria\"] == \"B\")) - 95) / (int(next(f[\"valor\"] for f in datos if f[\"categoria\"] == \"A\")) - 95)"]
  ],
  4: [
    ["sum(antes)", "sum(antes.values())"],
    ["sum(despues)", "sum(despues.values())"],
    ["sum(despues) - sum(antes)", "sum(despues.values()) - sum(antes.values())"],
    ["unname(despues[\"A\"] - antes[\"A\"])", "despues[\"A\"] - antes[\"A\"]"],
    ["nrow(datos)", "len(datos)"],
    ["datos$despues - datos$antes", "[int(f[\"despues\"]) - int(f[\"antes\"]) for f in datos]"],
    ["datos$sector[which.max(datos$antes)]", "max(datos, key=lambda f: int(f[\"antes\"]))[\"sector\"]"],
    ["sum(datos$despues)", "sum(int(f[\"despues\"]) for f in datos)"],
    ["(datos$despues[datos$sector == \"B\"] - datos$antes[datos$sector == \"B\"]) / sum(datos$despues - datos$antes) * 100", "next((int(f[\"despues\"]) - int(f[\"antes\"])) for f in datos if f[\"sector\"] == \"B\") / sum(int(f[\"despues\"]) - int(f[\"antes\"]) for f in datos) * 100"],
    ["datos$sector[which.max(aumento)]", "datos[aumento.index(max(aumento))][\"sector\"]"]
  ],
  5: [
    ["sum(ventas_2024)", "sum(ventas_2024.values())"],
    ["sum(ventas_2025)", "sum(ventas_2025.values())"],
    ["sum(ventas_2025) - sum(ventas_2024)", "sum(ventas_2025.values()) - sum(ventas_2024.values())"],
    ["(sum(ventas_2025) - sum(ventas_2024)) / sum(ventas_2024) * 100", "(sum(ventas_2025.values()) - sum(ventas_2024.values())) / sum(ventas_2024.values()) * 100"],
    ["nrow(datos)", "len(datos)"],
    ["subset(datos, anio == 2024 & sucursal == \"Norte\")$ventas", "int(next(f[\"ventas\"] for f in datos if int(f[\"anio\"]) == 2024 and f[\"sucursal\"] == \"Norte\"))"],
    ["subset(datos, anio == 2025)$sucursal[which.max(subset(datos, anio == 2025)$ventas)]", "max((f for f in datos if int(f[\"anio\"]) == 2025), key=lambda f: int(f[\"ventas\"]))[\"sucursal\"]"],
    ["subset(datos, anio == 2024 & sucursal == \"Sur\")$ventas", "int(next(f[\"ventas\"] for f in datos if int(f[\"anio\"]) == 2024 and f[\"sucursal\"] == \"Sur\"))"],
    ["sum(subset(datos, anio == 2025)$ventas)", "sum(int(f[\"ventas\"]) for f in datos if int(f[\"anio\"]) == 2025)"],
    ["sum(filtrado$ventas)", "sum(int(f[\"ventas\"]) for f in filtrado)"]
  ],
  6: [
    ["ventas[1] - costos[1]", "ventas[0] - costos[0]"],
    ["(ventas[1] - costos[1]) / ventas[1] * 100", "(ventas[0] - costos[0]) / ventas[0] * 100"],
    ["ventas[2] - costos[2]", "ventas[1] - costos[1]"],
    ["(ventas[2] - costos[2]) / ventas[2] * 100", "(ventas[1] - costos[1]) / ventas[1] * 100"],
    ["(ventas - costos) / ventas * 100", "[(v - c) / v * 100 for v, c in zip(ventas, costos)]"],
    ["mean((ventas - costos) / ventas * 100)", "sum((v - c) / v * 100 for v, c in zip(ventas, costos)) / len(ventas)"],
    ["max((ventas - costos) / ventas * 100)", "max((v - c) / v * 100 for v, c in zip(ventas, costos))"],
    ["mean(costos)", "sum(costos) / len(costos)"],
    ["(80 - 60) / 80 * 100", "(80 - 60) / 80 * 100"],
    ["c(margen(120, 90), margen(200, 100))", "[margen(120, 90), margen(200, 100)]"]
  ],
  7: [
    ["unname(casos[\"A\"])", "casos[\"A\"]"],
    ["unname(casos[\"B\"])", "casos[\"B\"]"],
    ["names(which.max(casos))", "max(casos, key=casos.get)"],
    ["unname(poblacion[c(\"A\", \"B\")])", "[poblacion[\"A\"], poblacion[\"B\"]]"],
    ["nrow(datos)", "len(datos)"],
    ["datos$casos[datos$territorio == \"A\"] / datos$poblacion[datos$territorio == \"A\"] * 100000", "int(next(f[\"casos\"] for f in datos if f[\"territorio\"] == \"A\")) / int(next(f[\"poblacion\"] for f in datos if f[\"territorio\"] == \"A\")) * 100000"],
    ["datos$territorio[which.max(datos$casos)]", "max(datos, key=lambda f: int(f[\"casos\"]))[\"territorio\"]"],
    ["datos$territorio[which.max(datos$casos / datos$poblacion)]", "max(datos, key=lambda f: int(f[\"casos\"]) / int(f[\"poblacion\"]))[\"territorio\"]"],
    ["datos$casos[datos$territorio == \"B\"] / datos$poblacion[datos$territorio == \"B\"] * 100000", "int(next(f[\"casos\"] for f in datos if f[\"territorio\"] == \"B\")) / int(next(f[\"poblacion\"] for f in datos if f[\"territorio\"] == \"B\")) * 100000"],
    ["datos$territorio[which.max(tasa)]", "max(zip(datos, tasa), key=lambda par: par[1])[0][\"territorio\"]"]
  ],
  8: [
    ["sum(norte_antes)", "sum(norte_antes)"],
    ["sum(norte_despues)", "sum(norte_despues)"],
    ["sum(sur_antes)", "sum(sur_antes)"],
    ["sum(sur_despues)", "sum(sur_despues)"],
    ["nrow(datos)", "len(datos)"],
    ["sum(subset(datos, grupo == \"Norte\")$despues - subset(datos, grupo == \"Norte\")$antes)", "sum(int(f[\"despues\"]) - int(f[\"antes\"]) for f in datos if f[\"grupo\"] == \"Norte\")"],
    ["subset(datos, grupo == \"Norte\")$despues[1] - subset(datos, grupo == \"Norte\")$antes[1]", "next(int(f[\"despues\"]) - int(f[\"antes\"]) for f in datos if f[\"grupo\"] == \"Norte\" and int(f[\"periodo\"]) == 1)"],
    ["with(subset(datos, grupo == \"Sur\"), despues - antes)", "[int(f[\"despues\"]) - int(f[\"antes\"]) for f in datos if f[\"grupo\"] == \"Sur\"]"],
    ["sapply(c(\"Norte\", \"Sur\"), function(g) { d <- subset(datos, grupo == g); (sum(d$despues) - sum(d$antes)) / sum(d$antes) * 100 })", "[(sum(int(f[\"despues\"]) for f in datos if f[\"grupo\"] == g) - sum(int(f[\"antes\"]) for f in datos if f[\"grupo\"] == g)) / sum(int(f[\"antes\"]) for f in datos if f[\"grupo\"] == g) * 100 for g in [\"Norte\", \"Sur\"]]"],
    ["grupos[which.max(cambio)]", "max(cambio, key=cambio.get)"]
  ]
};

const TALLER = [
  ["sum(valores)", "sum(valores)"],
  ["length(muestra)", "len(muestra)"],
  ["sum(datos$ventas)", "sum(int(f[\"ventas\"]) for f in datos)"],
  ["nrow(datos)", "len(x)"],
  ["names(which.max(tapply(datos$y, datos$grupo, mean)))", "max(set(grupo), key=lambda g: sum(v for v, etiqueta in zip(y, grupo) if etiqueta == g) / grupo.count(g))"],
  ["unname(coef(modelo)[2])", "pendiente"],
  ["datos$mes[which.max(datos$ventas)]", "int(max(datos, key=lambda f: int(f[\"ventas\"]))[\"mes\"])"],
  ["datos$distrito[which.max(datos$valor)]", "max(datos, key=lambda f: float(f[\"valor\"]))[\"distrito\"]"],
  ["sum(tail(datos$conteo, 2))", "sum(conteos[-2:])"],
  ["length(unique(datos$grupo))", "len(grupo)"],
  ["max(datos$y)", "max(y)"],
  ["names(which.max(tapply(datos$valor, datos$grupo, function(v) tail(v, 1) - head(v, 1))))", "max(cambios, key=cambios.get)"]
];

function activarGrafico(codigo) {
  const lineas = codigo.split("\n");
  let enGrafico = false;
  return lineas.flatMap(linea => {
    if (/^# (?:TODO:|Descomentá)/.test(linea)) { enGrafico = true; return []; }
    if (/^# (?:p <-|print\(p\)|plot\(|barplot\(|hist\(|plt\.|fig,|for |import matplotlib|par\(|barras <-|text\(|legend\(|departamentos =|distritos =|matriz =)/.test(linea)) enGrafico = true;
    return [enGrafico && linea.startsWith("# ") ? linea.slice(2) : linea];
  }).join("\n");
}

function completarPlantilla(reto, lang, expresion) {
  let codigo = reto.codigo[lang];
  if (reto.n === 1 && [6, 7].includes(reto.paso) && lang === "python") codigo = `import statistics\n${codigo}`;
  if (reto.n === 6 && reto.paso === 9) {
    codigo = lang === "r"
      ? codigo.replace("respuesta <- NA", "margen <- function(ventas, costo) (ventas - costo) / ventas * 100\nrespuesta <- NA")
      : codigo.replace("respuesta = None", "def margen(ventas, costo):\n    return (ventas - costo) / ventas * 100\nrespuesta = None");
    expresion = "margen(80, 60)";
  }
  if (reto.n === 10 && reto.paso === 6 && lang === "python") {
    codigo = codigo.replace("pendiente, intercepto = statistics.linear_regression(x, y)", "x_media = statistics.mean(x)\ny_media = statistics.mean(y)\npendiente = sum((a - x_media) * (b - y_media) for a, b in zip(x, y)) / sum((a - x_media) ** 2 for a in x)\nintercepto = y_media - pendiente * x_media");
  }
  if (reto.n === 10 && reto.paso === 12 && lang === "python") {
    codigo = codigo.replace("respuesta = None", "cambios = {}\nfor grupo in sorted({fila[\"grupo\"] for fila in datos}):\n    filas = sorted((fila for fila in datos if fila[\"grupo\"] == grupo), key=lambda fila: int(fila[\"periodo\"]))\n    cambios[grupo] = int(filas[-1][\"valor\"]) - int(filas[0][\"valor\"])\nrespuesta = None");
  }
  if (reto.n === 6 && reto.paso === 10) {
    codigo = lang === "r"
      ? codigo.replace("NA_real_  # Reemplazá por la fórmula.", "(ventas - costo) / ventas * 100")
      : codigo.replace("return None  # Reemplazá por la fórmula.", "return (ventas - costo) / ventas * 100");
  }
  const patron = lang === "r" ? /^respuesta\s*<-\s*NA(?:_[a-z]+_?)?.*$/m : /^respuesta\s*=\s*None.*$/m;
  const asignacion = lang === "r" ? `respuesta <- ${expresion}` : `respuesta = ${expresion}`;
  if (patron.test(codigo)) codigo = codigo.replace(patron, asignacion);
  else if (reto.n === 6 && reto.paso === 10) {
    // La respuesta ya usa la función completada en el ejemplo original.
  } else throw new Error(`Plantilla sin respuesta pendiente: ${reto.id} (${lang}).`);
  if (reto.grafico) codigo = activarGrafico(codigo);
  if (reto.n === 6 && reto.paso === 9) {
    // El bloque gráfico original repite la definición; la solución la coloca antes de calcular.
    codigo = lang === "r"
      ? codigo.replace("\nmargen <- function(ventas, costo) (ventas - costo) / ventas * 100\nbarplot", "\nbarplot")
      : codigo.replace("\ndef margen(ventas, costo): return (ventas-costo)/ventas*100\nplt.bar", "\nplt.bar");
  }
  return codigo;
}

export function solucionDe(reto, lang) {
  if (!reto || !["r", "python"].includes(lang)) throw new Error("Reto o lenguaje no válido.");
  const tabla = reto.n >= 9 ? TALLER : UNIDADES[reto.n];
  const expresion = tabla?.[reto.paso - 1]?.[lang === "r" ? 0 : 1];
  if (!expresion) throw new Error(`No hay solución para ${reto.id} (${lang}).`);
  return completarPlantilla(reto, lang, expresion);
}
