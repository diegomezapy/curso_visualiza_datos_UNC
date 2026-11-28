/* Cada ejecución ocurre en un worker. El aula puede terminarlo si hay un bucle. */
let motor;
let cargando;
async function obtenerMotor() {
  if (!cargando) cargando = import("https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs")
    .then(({ loadPyodide }) => loadPyodide())
    .catch(error => { cargando = null; throw error; });
  motor = await cargando;
  return motor;
}

self.onmessage = async ({ data }) => {
  const { id, codigo, csv, grafico } = data;
  let globales;
  const lineas = [];
  let caracteres = 0;
  const agregar = linea => {
    if (caracteres >= 40000) return;
    const texto = String(linea);
    lineas.push(texto.slice(0, 40000 - caracteres));
    caracteres += texto.length + 1;
  };
  try {
    const py = await obtenerMotor();
    if (csv != null) py.FS.writeFile("datos.csv", csv, { encoding: "utf8" });
    if (grafico) await py.loadPackage("matplotlib");
    await py.loadPackagesFromImports(codigo);
    py.setStdout({ batched: agregar });
    py.setStderr({ batched: agregar });
    globales = py.globals.get("dict")();
    let error = null;
    try { await py.runPythonAsync(codigo, { globals: globales }); }
    catch (fallo) { error = String(fallo?.message || fallo).slice(0, 1200); }
    const respuestaPresente = globales.has("respuesta");
    const objeto = respuestaPresente ? globales.get("respuesta") : null;
    const respuesta = objeto && typeof objeto.toJs === "function" ? objeto.toJs() : objeto;
    objeto?.destroy?.();
    let imagen = null;
    if (grafico) {
      try { imagen = await py.runPythonAsync(`import matplotlib.pyplot as plt\nimport io, base64\nfiguras = plt.get_fignums()\n_codigo_png = None\nif figuras:\n    bufer = io.BytesIO()\n    plt.figure(figuras[-1]).savefig(bufer, format="png", bbox_inches="tight")\n    plt.close("all")\n    _codigo_png = base64.b64encode(bufer.getvalue()).decode("ascii")\n_codigo_png`, { globals: globales }); }
      catch (fallo) { error ||= String(fallo?.message || fallo).slice(0, 1200); }
    }
    self.postMessage({ id, respuesta, respuestaPresente, imagen, salida: lineas.join("\n"), error });
  } catch (error) {
    self.postMessage({ id, error: String(error?.message || error).slice(0, 1200), salida: lineas.join("\n"), respuestaPresente: false });
  } finally {
    globales?.destroy?.();
  }
};
