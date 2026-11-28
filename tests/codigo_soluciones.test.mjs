import test from "node:test";
import assert from "node:assert/strict";
import { RETOS_CODIGO } from "../aula/codigo-retos.mjs";
import { RETOS_TALLERES } from "../aula/codigo-talleres.mjs";
import { solucionDe } from "../aula/codigo-soluciones.mjs";
import { codigoHtml } from "../aula/codigo.mjs";

test("cada práctica ofrece código de referencia ejecutable en su lenguaje", () => {
  let variantes = 0;
  for (const reto of [...RETOS_CODIGO, ...RETOS_TALLERES]) {
    for (const lang of reto.n === 9 ? ["r"] : reto.n === 10 ? ["python"] : ["r", "python"]) {
      const codigo = solucionDe(reto, lang);
      const asignacion = codigo.split("\n").find(linea => /^respuesta\s*(?:<-|=)/.test(linea));
      assert.ok(asignacion, `${reto.id} ${lang}: falta respuesta`);
      assert.doesNotMatch(asignacion, /^respuesta\s*(?:<-|=)\s*(?:NA(?:_[a-z]+_?)?|None)\b/, `${reto.id} ${lang}: respuesta pendiente`);
      assert.doesNotMatch(codigo, /^# TODO:/m, `${reto.id} ${lang}: gráfico pendiente`);
      variantes++;
    }
  }
  assert.equal(variantes, 184);
});

test("la solución completa se ofrece separada de las pistas", () => {
  const html = codigoHtml(9, {}, "test-soluciones");
  assert.match(html, /data-codigo-hint/);
  assert.match(html, /data-codigo-solution/);
  assert.match(html, /data-codigo-solution-panel hidden/);
  assert.match(html, /Solución de referencia · R/);
  assert.match(html, /respuesta &lt;- sum\(valores\)/);
});
