/* Aula virtual · Visualización de Datos (FACET-UNC).
   Autenticación y datos: Firebase (Auth + Firestore) o modo demo local (ver backend.js). */
import { crearBackend, msgError } from "./backend.js";
import { heroHtml, afterRender, initFx } from "./fx.js";
import { iniciarVis, cargarVis, aplicarNav, aplicarMain, botonEdicion, rutaOculta } from "./visibilidad.js";
import { csvPlanilla, tablaRegistros, tablaQuizzes, tablaAutoevaluaciones, tablaEntregasS3, tablaDefensas } from "./planillas.mjs";
import { xlsxPlanilla, XLSX_MIME } from "./xlsx.mjs";
import { semanaDe, resumirParticipacion } from "./seguimiento.mjs";
import { codigoHtml, enlazarCodigo, codigoProgreso, cancelarCodigo, limpiarCodigoSesion } from "./codigo.mjs";
import { calcularNota, puntajeCuestionarios } from "./evaluacion.mjs";
(async () => {
"use strict";
const D = window.CURSO, C = D.config;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const empty = () => ({ perfil: {}, done: {}, quiz: {}, auto: {}, oficial: {}, enlaces: {}, codigo: {} });
let S = empty(), USER = null, PERFIL = null, ES_DOC = false, ocupado = false, B;
/* Versión abierta (build público): sin cuentas reales ni servidor; un visitante local con quizzes y práctica que viven solo en el navegador. */
const PUB = !!C.publica;
const PUB_BLOQ = ["foros", "foro", "perfil", "notas", "clases", "docente", "acceso", "registro", "dncp", "calendario", "tutor", "datos"];
const PUB_NAV = ["/foros", "/foro/prensa", "/calendario", "/clases", "/dncp", "/perfil", "/notas", "/docente", "/acceso", "/registro", "/tutor", "/datos"];
const KINV = "cvd_invitado", RUTAS_INV = ["", "sesion", "recursos", "calendario", "tutor", "datos", "dncp", "foro", "foros"];
let INV = false; try { INV = sessionStorage.getItem(KINV) === "1"; } catch {}
const setInv = v => { INV = !!v; try { v ? sessionStorage.setItem(KINV, "1") : sessionStorage.removeItem(KINV); } catch {} };
let tmr;
const persist = () => { if (!USER || !PERFIL || PERFIL.matriculaActiva === false) return; clearTimeout(tmr); tmr = setTimeout(flush, 500); };
const flush = () => { clearTimeout(tmr); if (USER && PERFIL && PERFIL.matriculaActiva !== false) B.guardarProgreso(USER.uid, { done: S.done, quiz: S.quiz, auto: S.auto, enlaces: S.enlaces, codigo: S.codigo }).catch(e => aviso(msgError(e), "bad")); };
addEventListener("pagehide", flush);
addEventListener("pagehide", cancelarCodigo);
function aviso(msg, tipo = "ok") { const t = $("#toast"); t.textContent = msg; t.className = "show " + tipo; clearTimeout(aviso.t); aviso.t = setTimeout(() => t.className = "", 4500); }
const drive = id => `https://drive.google.com/drive/folders/${id}`;
const nombreCompleto = p => `${p.nombres || ""} ${p.apellidos || ""}`.trim();
const slug = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");
const fmt = (x, d = 1) => Number.isFinite(x) ? x.toFixed(d).replace(/\.0+$/, "") : "–";
const ACTS = D.sesiones.flatMap(s => s.actividades.map(a => ({ ...a, n: s.n })));
const FOROS = D.foros || [];
const foroInfo = n => FOROS.find(f => f.n === n);
const foroRuta = n => n === 3 ? "#/foro/prensa" : `#/foro/${n}`;
const foroNumero = parte => parte === "prensa" ? 3 : /^[1-8]$/.test(parte || "") ? Number(parte) : 0;
const actById = id => ACTS.find(a => a.id === id);
const LVL = ["", "Insuficiente", "En desarrollo", "Logrado", "Sobresaliente"];

/* ---------- cálculos compartidos (alumno y docente) ---------- */
function teoria(quiz) {
  return puntajeCuestionarios(quiz, Object.keys(D.quizzes));
}
function calcular(quiz, oficial) {
  return calcularNota(quiz, oficial, Object.keys(D.quizzes));
}
function autoPct(auto, act) {
  const r = D.rubricas[act.rubrica]; if (!r || !auto?.[act.id]) return null;
  const tot = r.criterios.reduce((s, c) => s + c.w, 0);
  return r.criterios.reduce((s, c, i) => s + ((auto[act.id][i] || 0) / 4) * c.w, 0) / tot;
}
function progSes(s, st = S) {
  const qids = s.quizIds || (s.quiz ? [String(s.n)] : []);
  const practicasCodigo = codigoProgreso(st.codigo, s.n);
  const items = s.actividades.length + qids.length + practicasCodigo.items;
  let done = s.actividades.filter(a => st.done[a.id]).length;
  done += qids.filter(id => (st.quiz[id]?.mejor ?? -1) >= 60).length;
  done += practicasCodigo.done;
  return { done, items, pct: items ? done / items : 0 };
}
const progTotal = (st = S) => { let d = 0, i = 0; D.sesiones.forEach(s => { const p = progSes(s, st); d += p.done; i += p.items; }); return i ? d / i : 0; };
function descargar(nombre, texto, mime = "application/json") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([texto], { type: /^(text\/|application\/json)/.test(mime) ? mime + ";charset=utf-8" : mime })); a.download = nombre;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const bar = (p, cls = "") => `<div class="bar ${cls}" role="progressbar" aria-valuenow="${Math.round(p * 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.round(p * 100)}%"></i></div>`;

/* ---------- navegación ---------- */
function navHtml(ruta) {
  const it = (h, t, extra = "") => PUB && PUB_NAV.includes(h) ? "" : `<a href="#${h}" ${ruta === h ? 'aria-current="page"' : ""}><span>${t}</span>${PUB ? "" : extra}</a>`;
  if (!USER) {
    let g = it("/", "🏠 Inicio") + it("/foros", "💬 Foros por unidad", '<span class="dot">8 foros</span>') + it("/foro/prensa", "📰 Foro de prensa", '<span class="dot">Unidad 3</span>') + it("/calendario", "📅 Calendario") + it("/datos", "🗺️ Datos abiertos") + it("/dncp", "🔎 Taller DNCP") + it("/tutor", "👤 El tutor") + it("/recursos", "📚 Recursos") + `<div class="grp">Módulos</div>`;
    D.sesiones.forEach(s => { g += it(`/sesion/${s.n}`, `${s.n}. ${esc(s.corto)}`); });
    g += it("/practica/r", "9. Prácticas guiadas R") + it("/practica/python", "10. Prácticas guiadas Python");
    g += `<div class="grp">Cuenta</div>` + it("/acceso", "🔑 Ingresar o crear cuenta");
    $("#nav").innerHTML = g; $("#user").textContent = "Ingresar"; $("#user").setAttribute("href", "#/acceso"); aplicarNav(); return;
  }
  let h = it("/", "🏠 Inicio") + it("/foros", "💬 Foros por unidad", '<span class="dot">8 foros</span>') + it("/foro/prensa", "📰 Foro de prensa", '<span class="dot">Unidad 3</span>') + it("/calendario", "📅 Calendario") + it("/clases", "🎥 Clases grabadas") + it("/datos", "🗺️ Datos abiertos") + it("/dncp", "🔎 Taller DNCP") + it("/tutor", "👤 El tutor") + it("/notas", "📊 Mis notas") + it("/recursos", "📚 Recursos") + `<div class="grp">Módulos</div>`;
  D.sesiones.forEach(s => { const p = progSes(s); h += it(`/sesion/${s.n}`, `${s.n}. ${esc(s.corto)}`, `<span class="dot">${p.pct >= 1 ? "✅" : Math.round(p.pct * 100) + "%"}</span>`); });
  for (const [numero, lenguaje] of [[9, "R"], [10, "Python"]]) {
    const p = codigoProgreso(S.codigo, numero);
    h += it(`/practica/${lenguaje.toLowerCase()}`, `${numero}. Prácticas guiadas ${lenguaje}`, `<span class="dot">${p.done}/${p.items}</span>`);
  }
  if (!PUB) h += `<div class="grp">Cuenta</div>` + it("/perfil", "👤 Mi perfil") + (ES_DOC ? it("/docente", "🧑‍🏫 Panel docente") : "");
  $("#nav").innerHTML = h;
  $("#user").textContent = PERFIL ? (PERFIL.nombres || "").split(" ")[0] : "Ingresar"; $("#user").setAttribute("href", "#/perfil");
  aplicarNav();
}
function sincronizarMenu() {
  const menu = $("#menu"), side = $("#side");
  const abierto = side.classList.contains("open");
  side.inert = document.body.classList.contains("guest") || (matchMedia("(max-width: 820px)").matches && !abierto);
  menu.setAttribute("aria-expanded", String(abierto));
  menu.setAttribute("aria-label", abierto ? "Cerrar menú" : "Abrir menú");
}

/* ---------- vistas ---------- */
function proximosHtml() {
  if (!AGENDA || !AGENDA.eventos?.length) return "";
  const ev = AGENDA.eventos.filter(e => new Date(e.fin_iso) >= new Date()).slice(0, 3); if (!ev.length) return "";
  return `<h2>📅 Próximos eventos</h2><div class="card"><ul class="res">${ev.map(e => { const t = TIPO_EV[e.tipo] || TIPO_EV.otro; return `<li><span class="ico">${t[0]}</span><span><a ${attrsEvento(e)}><b>${esc(e.titulo)}</b></a><br><span class="muted">${esc(fmtF(e))} · ${esc(horarioEvento(e))}</span> · <a href="#/calendario/${encodeURIComponent(e.id)}">Detalles</a></span></li>`; }).join("")}</ul><a href="#/calendario">Ver el calendario completo →</a></div>`;
}
function bloqueTrabajoPractico(ubicacion) {
  const tituloId = `tp-titulo-${ubicacion}`;
  return `<section class="card tp-bloque" aria-labelledby="${tituloId}">
    <span class="tag">Trabajo práctico final · 30 %</span>
    <h2 id="${tituloId}">📋 Guía de elaboración, entrega y defensa</h2>
    <div class="tp-grid">
      <div><strong>Investigá y documentá</strong><p>Elegí una pregunta y una base real. Prepará un documento de 6 a 10 páginas, el código reproducible y un tablero o reporte con hallazgos y fuentes.</p></div>
      <div><strong>Entregá en tu carpeta</strong><p>Creá una subcarpeta propia en el Drive de trabajos prácticos. Depositá allí bases, documento, código y tablero; después pegá el enlace de tu subcarpeta en la actividad de la unidad 8.</p></div>
      <div><strong>Presentá y defendé</strong><p>Modalidad excepcional: video grabado de hasta 15 minutos (10 de exposición y 5 de defensa). Entrega hasta el viernes 18/12/2026 a las 23:59, hora de Paraguay. La rúbrica del trabajo asigna 18 puntos al producto y 12 a la defensa.</p></div>
    </div>
    <div class="row tp-acciones"><a class="btn" href="../docs/proyecto_integrador.html">Leer guía y criterios →</a><a class="btn sec" href="#/sesion/8">Ir a la actividad →</a><a class="btn sec" data-solo-reg target="_blank" rel="noopener noreferrer" href="${drive(C.drive.trabajo_practico)}">Abrir Drive de trabajos prácticos ↗</a></div>
    <p class="muted tp-pesos">Evaluación del curso: cuestionarios 25 %, foros 25 %, trabajo final 30 % y edición conjunta de documentos y tableros 20 %.</p>
  </section>`;
}
function bloqueDNCP() {
  return `<section class="card dncp-bloque" aria-labelledby="dncp-titulo">
    <span class="tag">Taller visual con datos públicos · sin nota</span>
    <h2 id="dncp-titulo">🔎 ¿Dónde aparecen montos atípicos en las contrataciones?</h2>
    <p>Uní cinco tablas de la DNCP con R y <code>data.table</code>. Explorá distribuciones, mapas de calor y casos comparados con sus pares. El modelo conserva una fila por adjudicación.</p>
    <div class="row"><a class="btn" href="#/dncp">Abrir el taller y los archivos →</a><a class="btn sec" href="recursos/dncp/Presentacion_DNCP_anomalias_UNC.pdf" target="_blank" rel="noopener">Ver presentación · 33 diapositivas ↗</a><a class="btn sec" href="recursos/dncp/modelo_dncp_looker.csv" download>Descargar modelo CSV</a></div>
  </section>`;
}
function vInicio() {
  const reg = PERFIL?.nombres;
  const sig = D.sesiones.find(s => progSes(s).pct < 1);
  const c = calcular(S.quiz, S.oficial);
  return `${heroHtml(progTotal(), esc((reg || "").split(" ")[0]))}
  <p class="sub">${esc(C.curso)} · ${esc(C.programa)} · ${esc(C.semestre)}</p>
  <div class="card foro-promo"><div><span class="tag">Ocho unidades · ocho debates</span><h2>💬 Foros de discusión</h2><p>En cada unidad, defendé una decisión con evidencia y poné a prueba una propuesta de otra persona.</p></div><a class="btn" href="#/foros">Explorar los foros →</a></div>
  <section class="card note"><h2>📢 Aviso del 14/12/2026 · Defensa final grabada</h2><p>En coordinación con la Maestría y ante las dificultades de servicios básicos y conectividad, la presentación sincrónica se sustituye excepcionalmente por un video individual. Entregá hasta el <b>viernes 18/12/2026 a las 23:59 (Paraguay)</b>. Si persisten las dificultades, comunicá tu situación al docente. Se mantienen los 18 puntos del producto y los 12 de la defensa.</p><a class="btn" href="#/sesion/8">Ir a la Unidad 8 y entregar el video →</a></section>
  ${bloqueTrabajoPractico("inicio")}
  ${bloqueDNCP()}
  <div class="kpis">
    <div class="card"><div class="muted">Avance de las ocho unidades</div><div class="big">${Math.round(progTotal() * 100)}%</div>${bar(progTotal())}</div>
    <div class="card"><div class="muted">Cuestionarios / 25</div><div class="big">${fmt(c.cuestionarios)}</div><div class="muted">mejores 6 de ${Object.keys(D.quizzes).length} cuestionarios</div></div>
    <div class="card"><div class="muted">Puntos registrados / 100</div><div class="big">${fmt(c.total)}</div><div class="muted">${c.completo ? `Escala sugerida: ${c.escala}` : "Faltan componentes por calificar"}</div></div>
  </div>
  ${sig ? `<h2>Próximo paso</h2><a class="card link" href="#/sesion/${sig.n}"><span class="tag">Módulo ${sig.n}</span><h3>${esc(sig.titulo)}</h3><p class="muted" style="margin:.3rem 0 0">${esc(sig.resumen)}</p></a>` : `<div class="card"><b>¡Completaste las ocho unidades de contenido!</b> Podés seguir con los talleres 9 y 10 o descargar tu reporte en <a href="#/notas">Mis notas</a>.</div>`}
  ${proximosHtml()}
  <h2>Módulos</h2><div class="grid">${D.sesiones.map(s => { const p = progSes(s); return `<a class="card link" href="#/sesion/${s.n}">
    <div class="row" style="justify-content:space-between"><span class="tag">${s.unidad} · Sesión ${s.n}</span>${p.pct >= 1 ? '<span class="tag ok">Completo</span>' : ""}</div>
    <h3 style="margin-top:.5rem">${esc(s.titulo)}</h3>${bar(p.pct, p.pct >= 1 ? "ok" : "")}<span class="muted">${p.done}/${p.items} actividades${C.fechas?.[s.n] ? " · " + esc(C.fechas[s.n]) : ""}</span></a>`; }).join("")}
    ${[[9,"R"],[10,"Python"]].map(([numero,lenguaje]) => { const p = codigoProgreso(S.codigo, numero); return `<a class="card link" href="#/practica/${lenguaje.toLowerCase()}"><span class="tag">Módulo ${numero} · Taller</span><h3 style="margin-top:.5rem">Prácticas guiadas de ${lenguaje}</h3>${bar(p.items ? p.done / p.items : 0)}<span class="muted">${p.done}/${p.items} pasos</span></a>`; }).join("")}</div>
  <h2>Cómo funciona esta aula</h2>
  <div class="card"><ol style="margin:0;padding-left:1.2rem">
   <li><b>Estudiá</b> cada módulo: guía, lecturas y laboratorio (se abre en Google Colab sin instalar nada).</li>
   <li><b>Practicá</b> con el quiz autocorregido y marcá tus actividades.</li>
   <li><b>Entregá</b> tus trabajos en la carpeta de Drive con el nombre sugerido (o por formulario si el docente lo habilita).</li>
   <li><b>Consultá tus notas</b> en <a href="#/notas">Mis notas</a>: el docente carga las calificaciones oficiales y se actualizan acá.</li></ol>
   <p class="muted" style="margin-bottom:0">Tu progreso se guarda en tu cuenta: podés continuar desde cualquier dispositivo.</p></div>`;
}

const ytUrl = v => v.tipo === "playlist" ? `https://www.youtube.com/playlist?list=${v.id}` : `https://www.youtube.com/watch?v=${v.id}`;
const LEC_ICO = { pdf: "📄", libro: "📘", "artículo": "🧾", web: "🔗", datos: "🗂" };
const RE_ENL = { video: /^https:\/\/(?:drive\.google\.com\/file\/d\/[A-Za-z0-9_-]+(?:\/[^\s]*)?|(?:www\.)?youtube\.com\/watch\?[^\s]+|youtu\.be\/[A-Za-z0-9_-]+(?:\?[^\s]*)?)$/i, rpubs: /^https:\/\/(www\.)?rpubs\.com\/.+/i, colab: /^https:\/\/(colab\.research\.google\.com|drive\.google\.com|colab\.google)\/.+/i, trabajo: /^https:\/\/(rpubs\.com|www\.rpubs\.com|drive\.google\.com|docs\.google\.com)\/.+/i, tp_carpeta: /^https:\/\/drive\.google\.com\/drive\/folders\/[A-Za-z0-9_-]+(?:[?#].*)?$/i, coed: /^https:\/\/(docs\.google\.com|drive\.google\.com|lookerstudio\.google\.com)\/.+/i };
const ENL_TXT = { video: ["🎥 Enlace de tu video (Drive o YouTube no listado)", "https://drive.google.com/file/d/.../view"], rpubs: ["📊 Enlace de tu publicación en RPubs", "https://rpubs.com/tu_usuario/titulo"], colab: ["🐍 Enlace de tu Colab (compartido: cualquiera con el enlace, Lector)", "https://colab.research.google.com/drive/..."], trabajo: ["📄 Enlace a tu trabajo en RPubs o PDF en Google Drive", "https://rpubs.com/tu_usuario/titulo"], tp_carpeta: ["📁 Enlace a tu subcarpeta de trabajo final en Drive", "https://drive.google.com/drive/folders/..."], coed: ["🤝 Enlace al documento o tablero editado conjuntamente", "https://docs.google.com/..."] };
function videosHtml(s) {
  if (!s.videos?.length) return "";
  const vistos = s.videos.filter(v => S.done["vid_" + v.id]).length;
  return `<h2>🎬 Videos <span class="muted" style="font-weight:400;font-size:.9rem">· vistos ${vistos}/${s.videos.length}</span></h2>
  <p class="muted" style="margin-top:0">Selección en español. Marcá los que ya viste. Si alguno no se reproduce acá, usá “Abrir en YouTube”.</p>
  <div class="vgrid">${s.videos.map(v => `<div class="vcard"><div class="vbox" id="vb_${v.id}"><button class="vthumb ${v.tipo === "playlist" ? "pl" : ""}" data-play="${v.id}" data-tipo="${v.tipo}" data-t="${esc(v.t)}" aria-label="Reproducir: ${esc(v.t)}" ${v.tipo === "playlist" ? "" : `style="background-image:url(https://i.ytimg.com/vi/${v.id}/hqdefault.jpg)"`}><span>${v.tipo === "playlist" ? "▶ Lista de reproducción" : "▶"}</span></button></div>
   <div class="vinfo"><b>${esc(v.t)}</b>${v.nota ? `<div class="muted">${esc(v.nota)}</div>` : ""}
   <div class="row" style="justify-content:space-between;margin-top:.3rem"><label class="chk2"><input type="checkbox" data-vis="${v.id}" ${S.done["vid_" + v.id] ? "checked" : ""}> Visto</label><a target="_blank" rel="noopener" href="${ytUrl(v)}">Abrir en YouTube ↗</a></div></div></div>`).join("")}</div>`;
}
function lecturasHtml(s) {
  if (!s.lecturas?.length) return "";
  return `<h2>📚 Lecturas y documentos</h2><div class="card"><ul class="res">${s.lecturas.map(l => `<li><span class="ico">${LEC_ICO[l.tipo] || "🔗"}</span><span><a target="_blank" rel="noopener" href="${esc(l.u)}">${esc(l.t)}</a> <span class="tag">${esc(l.idioma)}</span>${l.nota ? ` <span class="muted">· ${esc(l.nota)}</span>` : ""}</span></li>`).join("")}</ul></div>`;
}
function enlacesHtml(a) {
  if (!a.ent?.length) return "";
  const e = S.enlaces[a.id] || {};
  return `<div style="margin-top:.6rem"><b style="font-size:.9rem">Entrega por enlace</b>${a.ent.map(t => `<label for="enl_${a.id}_${t}" style="font-weight:400">${ENL_TXT[t][0]} ${e[t] ? "✅" : ""}</label><input type="url" id="enl_${a.id}_${t}" data-enl="${a.id}" data-t="${t}" placeholder="${ENL_TXT[t][1]}" value="${esc(e[t] || "")}">`).join("")}
  <p class="muted" style="margin:.3rem 0 0">${a.id === "s8_pres" ? "Compartí el video con el docente (lector) o en YouTube no listado. Verificá que se pueda abrir. El enlace se guarda de manera independiente del producto final." : a.id === "s8_inf" ? "Pegá el enlace de tu propia subcarpeta. Al guardarlo, la actividad se marca como entregada; el docente verificará los archivos y asignará la nota. No subas datos personales." : a.id === "s8_coed" ? "Compartí un documento o tablero con historial de cambios visible. El docente verificará los aportes y asignará la nota." : "Al guardar todos los enlaces requeridos, la actividad se marca como entregada en esta aula. Si compartís un PDF en Drive, concedé acceso de lectura al docente. RPubs es público: no incluyas datos personales."}</p></div>`;
}
function rutaDatosHtml(s) {
  if (s.n !== 1 || PUB) return "";
  const dg = C.diagnostico || {}, tablero = dg.tablero_url || "../diagnostico/tablero.html", looker = dg.looker_url || "", embed = dg.looker_embed || "";
  const colab = (s.recursos.find(r => r.k === "colab" && /lab00/.test(r.u)) || {}).u, rmd = (s.recursos.find(r => r.k === "rmd" && /00_diagnostico/.test(r.u)) || {}).u;
  const via = (ico, t, d, a) => `<div class="card" style="margin:0"><div style="font-size:1.6rem">${ico}</div><h3>${t}</h3><p class="muted" style="margin:.2rem 0 .6rem">${d}</p>${a}</div>`;
  return `<h2>📈 Del dato a la visualización: cuatro vías para los mismos datos</h2>
  <p class="muted" style="margin-top:0">Después del <b>diagnóstico</b>, los datos viajan: <b>cuestionario → Google Apps Script → hoja de Google Sheets</b>, y de ahí salen cuatro formas de mostrarlos. Elegí la que mejor sirve a tu audiencia.</p>
  <div class="grid">
   ${via("⚡", "Tablero en vivo", "Apps Script · se actualiza con cada respuesta, con filtros interactivos.", `<a class="btn" target="_blank" rel="noopener" href="${esc(tablero)}">Abrir el tablero</a>`)}
   ${via("📊", "Looker Studio", "Informe de Google conectado a la misma hoja (arrastrar y soltar).", looker ? `<a class="btn" target="_blank" rel="noopener" href="${esc(looker)}">Abrir en Looker Studio</a>` : `<span class="muted">El docente publicará el enlace aquí.</span>`)}
   ${via("📘", "R → RPubs", "Informe reproducible en R Markdown, publicado como página web.", rmd ? `<a class="btn" target="_blank" rel="noopener" href="${esc(rmd)}">Abrir el .Rmd</a>` : "")}
   ${via("🐍", "Python → Colab", "Notebook con matplotlib y plotly; compartís el enlace.", colab ? `<a class="btn" target="_blank" rel="noopener" href="${esc(colab)}">Abrir en Colab</a>` : "")}
  </div>
  ${embed ? `<details style="margin-top:.8rem"><summary><b>Ver el informe de Looker Studio aquí mismo</b></summary><iframe src="${esc(embed)}" style="width:100%;height:600px;border:1px solid var(--bd);border-radius:8px;margin-top:.5rem" loading="lazy" allowfullscreen sandbox="allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups"></iframe></details>` : ""}`;
}
/* ---------- presentación e infografía (Unidad 1) ---------- */
function mediaHtml(s) {
  const ms = (Array.isArray(s.media) ? s.media : [s.media]).filter(Boolean);
  return ms.map((m, i) => deckHtml(s, m, i)).join("");
}
function deckHtml(s, m, i) {
  const sl = m.slides, inf = m.infografia, k = i ? `media_ppt_${s.n}_${i}` : "media_ppt_" + s.n;
  const A = x => i ? `class="${x}"` : `class="${x}" id="${x}"`;   // el primer visor conserva los id de siempre
  return `<h2 id="${i ? "deck" + (i + 1) : "deck"}">📑 ${esc(m.titulo || "Presentación de la unidad")} <span class="muted" style="font-weight:400;font-size:.9rem">· ${sl.length} diapositivas</span></h2>
  <div class="card deck" data-i="${i}" data-n="${sl.length}" tabindex="0" aria-label="Visor de la presentación. Usá las flechas del teclado para avanzar.">
   <div class="deck-stage"><button type="button" class="deck-nav dprev" ${i ? "" : 'id="dprev"'} aria-label="Diapositiva anterior">‹</button>
    <img ${A("dimg")} src="${esc(m.base)}/${esc(sl[0].img)}" alt="${esc(sl[0].titulo)}" width="1280" height="720"><button type="button" class="deck-nav dnext" ${i ? "" : 'id="dnext"'} aria-label="Diapositiva siguiente">›</button></div>
   <div class="deck-bar"><b ${A("dtit")}>${esc(sl[0].titulo)}</b><span ${A("dcount").replace('class="dcount"', 'class="muted dcount"')}>1 / ${sl.length}</span></div>
   <input type="range" ${A("drange")} min="1" max="${sl.length}" value="1" aria-label="Ir a la diapositiva">
   <div class="row" style="margin-top:.5rem"><button class="btn sec sm dfs" ${i ? "" : 'id="dfs"'} type="button">⛶ Pantalla completa</button><a class="btn sec sm" href="${esc(m.pdf)}" target="_blank" rel="noopener">⬇ PDF</a><a class="btn sec sm" href="${esc(m.pptx)}" download>⬇ PowerPoint</a>
    <label class="chk2" style="margin-left:auto"><input type="checkbox" data-act="${k}" ${S.done[k] ? "checked" : ""}> Ya estudié la presentación</label></div>
   <details style="margin-top:.5rem"><summary>Texto de esta diapositiva</summary><div ${A("dtxt").replace('class="dtxt"', 'class="muted dtxt"')}></div></details>
   <details><summary>Ver todas las diapositivas</summary><div class="deck-thumbs">${sl.map((x, j) => `<button type="button" class="deck-th" data-go="${j + 1}" aria-label="Ir a: ${esc(x.titulo)}"><img src="${esc(m.base)}/${esc(x.img)}" alt="" loading="lazy" width="160" height="90"><span>${x.n}. ${esc(x.titulo)}</span></button>`).join("")}</div></details>
  </div>
  ${quizzesHtml(s, "media", i)}
  ${inf ? `<h2>🗺️ Infografía</h2><figure class="card info"><button type="button" class="info-b" ${i ? "" : 'id="infb"'} aria-label="Ampliar la infografía"><img src="${esc(inf.src)}" alt="${esc(inf.alt)}" loading="lazy"></button>
   <figcaption class="muted">Tocá la imagen para ampliarla. <a href="${esc(inf.src)}" download>⬇ Descargar</a></figcaption>
   <details><summary>Descripción en texto</summary><p class="muted">${esc(inf.descripcion)}</p></details></figure>` : ""}`;
}
function bindMedia() {
  const sn = +location.hash.split("/")[2], ses = D.sesiones.find(x => x.n === sn); if (!ses?.media) return;
  const ms = (Array.isArray(ses.media) ? ses.media : [ses.media]).filter(Boolean);
  $$(".deck").forEach(d => bindDeck(d, ms[+d.dataset.i || 0]));
}
function bindDeck(d, m) {
  if (!m) return;
  const q = sel => d.querySelector(sel), sl = m.slides; let i = 1;
  const ir = n => { i = Math.max(1, Math.min(sl.length, n)); const x = sl[i - 1]; const img = q(".dimg"); img.src = `${m.base}/${x.img}`; img.alt = x.titulo;
    q(".dtit").textContent = x.titulo; q(".dcount").textContent = `${i} / ${sl.length}`; q(".drange").value = i;
    q(".dtxt").innerHTML = x.texto.length ? "<ul>" + x.texto.map(t => `<li>${esc(t)}</li>`).join("") + "</ul>" : "Esta diapositiva es solo visual.";
    [i, i + 1].forEach(k => { if (sl[k]) new Image().src = `${m.base}/${sl[k].img}`; }); };
  q(".dprev").addEventListener("click", () => ir(i - 1)); q(".dnext").addEventListener("click", () => ir(i + 1));
  q(".drange").addEventListener("input", e => ir(+e.target.value));
  d.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => { ir(+b.dataset.go); d.scrollIntoView({ behavior: "smooth", block: "start" }); }));
  d.addEventListener("keydown", e => { if (e.key === "ArrowRight") { ir(i + 1); e.preventDefault(); } else if (e.key === "ArrowLeft") { ir(i - 1); e.preventDefault(); } });
  q(".dfs").addEventListener("click", () => { const st = q(".deck-stage"); if (document.fullscreenElement) document.exitFullscreen(); else st.requestFullscreen?.(); });
  ir(1);
  $("#infb")?.addEventListener("click", () => {
    const lb = document.createElement("div"); lb.className = "lb"; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-label", "Infografía ampliada");
    lb.innerHTML = `<button type="button" class="lb-x" aria-label="Cerrar">✕</button><img src="${esc(m.infografia.src)}" alt="${esc(m.infografia.alt)}">`;
    const cerrar = () => { lb.parentNode?.removeChild(lb); document.removeEventListener("keydown", tecla); }, tecla = e => { if (e.key === "Escape") cerrar(); };
    lb.addEventListener("click", e => { if (e.target === lb || e.target.classList.contains("lb-x")) cerrar(); });
    document.addEventListener("keydown", tecla); document.body.appendChild(lb); lb.querySelector(".lb-x").focus();
  });
}
function quizCard(id) {
  const Q = D.quizzes[id], qq = S.quiz[id];
  return `<div class="card quizcard"><div class="row" style="justify-content:space-between"><div><b>${Q.nota ? `Quiz ${esc(Q.etiqueta)} · ` : ""}${esc(Q.titulo)}</b><div class="muted">${Q.preguntas.length} preguntas · ${Q.nota ? esc(Q.nota) + " · " : ""}retroalimentación inmediata · reintentos ilimitados (cuenta tu mejor resultado)</div>
    ${qq ? `<div class="muted">Mejor: <b>${qq.mejor}%</b> · Intentos: ${qq.intentos.length}</div>` : ""}</div><a class="btn" href="#/quiz/${id}">${qq ? "Reintentar" : "Comenzar quiz"}</a></div></div>`;
}
// ubic: "media" (pegado a la presentación), "practica" (pegado a las actividades) o "final" (quizzes de teoría, al final de la sesión).
function quizzesHtml(s, ubic, deck = 0) {
  const ids = (s.quizIds || []).filter(id => (D.quizzes[id].ubicacion || "final") === ubic && (ubic !== "media" || (D.quizzes[id].deck || 0) === deck)); if (!ids.length) return "";
  return ubic !== "final" ? ids.map(quizCard).join("") : `<h2>🧠 ${ids.length > 1 ? "Quizzes" : "Quiz"} de teoría</h2>${ids.map(quizCard).join("")}`;
}
function vSesion(n) {
  const s = D.sesiones.find(x => x.n === n); if (!s) return vInicio();
  const p = progSes(s), prev = D.sesiones.find(x => x.n === n - 1), next = D.sesiones.find(x => x.n === n + 1);
  const ico = { guia: "📖", colab: "🐍", codigo: "💻", drive: "📁", pdf: "📄", rmd: "📊", descarga: "⬇️", web: "🌐" };
  const q = S.quiz[n];
  const entregaNombre = id => PERFIL ? `S${n}_${id}_${`${slug(PERFIL.apellidos)}_${slug(PERFIL.nombres)}`}` : id;
  return `<span class="tag">${s.unidad} · Sesión ${s.n}</span>${s.n === 8 ? ' <span class="tag warn">Redes opcional</span>' : ""}
  <h1>${esc(s.titulo)}</h1><p class="sub">${esc(s.resumen)}${C.fechas?.[n] ? " · <b>" + esc(C.fechas[n]) + "</b>" : ""}</p>
  <div id="progreso_sesion_${n}">${bar(p.pct, p.pct >= 1 ? "ok" : "")}<span class="muted">${p.done}/${p.items} completado</span></div>
  ${n === 8 ? bloqueTrabajoPractico("sesion8") : ""}
  ${n === 5 ? bloqueDNCP() : ""}
  <h2>🎯 Objetivos</h2><div class="card"><ul style="margin:0;padding-left:1.2rem">${s.objetivos.map(o => `<li>${esc(o)}</li>`).join("")}</ul></div>
  <p><a class="btn sm" href="#/clases/s${n}">🎥 Ver clases grabadas de esta sesión</a></p>
  ${mediaHtml(s)}
  ${videosHtml(s)}${lecturasHtml(s)}
  <h2>🧰 Materiales de la sesión</h2><div class="card"><ul class="res">${s.recursos.map(r => `<li><span class="ico">${ico[r.k] || "🔗"}</span>${r.u ? `<a href="${esc(r.u)}" target="${r.k === "guia" ? "_self" : "_blank"}" rel="noopener">${esc(r.t)}</a>` : esc(r.t)}</li>`).join("")}</ul>
   <p class="muted" style="margin:.5rem 0 0">🐍 <b>Python</b> en Colab (<i>Entorno de ejecución → Ejecutar todas</i>) · 📊 <b>R</b> en RStudio: abrí el .Rmd, presioná <i>Knit</i> y publicá con <i>Publish → RPubs</i>. Datasets en <a href="#/recursos">Recursos</a>${PUB ? "" : '; guía en <a href="../materiales/pdf/00_guia_inicio.pdf" target="_blank">Guía de inicio (PDF)</a>'}.</p></div>
  <h2>✅ Actividades y entregas</h2>
  ${foroInfo(n) ? `<div class="card foro-promo"><div><span class="tag">Foro de la Unidad ${n}</span><h3>💬 ${esc(foroInfo(n).titulo)}</h3><p>${esc(foroInfo(n).situacion)}</p></div><a class="btn" href="${foroRuta(n)}">Participar en el foro →</a></div>` : ""}
  ${s.actividades.map(a => { const r = D.rubricas[a.rubrica]; const ap = autoPct(S.auto, a); return `<div class="card"><div class="act">
    <input type="checkbox" id="chk_${a.id}" data-act="${a.id}" ${a.id === "s8_pres" ? "disabled" : ""} ${(a.id === "s8_pres" ? S.enlaces.s8_pres?.video : S.done[a.id]) ? "checked" : ""} aria-label="Marcar como hecha">
    <div style="flex:1"><label for="chk_${a.id}" style="margin:0;font-weight:600">${esc(a.titulo)}</label>
    <div class="row" style="margin-top:.3rem">${a.pts ? `<span class="tag">${a.pts} pts</span>` : '<span class="tag warn">Hito sin nota</span>'}${a.rubrica ? `<span class="tag">Rúbrica ${a.rubrica}</span>` : ""}${(S.oficial[a.id] ?? "") !== "" ? `<span class="tag ok">Nota oficial: ${fmt(+S.oficial[a.id])}/${a.pts}</span>` : ""}</div>
    ${a.id === "s8_pres" ? `<div class="note"><b>Plazo: viernes 18/12/2026, 23:59 (Paraguay). Video individual, máximo 15 minutos.</b><p>Exponé en hasta 10 minutos la pregunta, objetivos, fuentes, preparación de datos, funcionamiento del tablero, resultados y limitaciones. Reservá hasta 5 minutos para responder:</p><ol><li>¿Cómo calculaste un indicador principal?</li><li>¿Por qué elegiste esos gráficos?</li><li>¿Qué cambia al aplicar diferentes filtros? Demostralo.</li><li>¿Qué limitaciones tienen los datos y qué conclusiones no pueden sostenerse?</li></ol><p>Grabá la pantalla con explicación oral. No se evalúa la producción audiovisual. Conservá la entrega original de bases, informe, código y tablero. Si no podés entregar por problemas de conectividad, avisá al docente.</p></div>` : ""}
    ${a.accion ? `<p style="margin:.6rem 0 0"><a class="btn" target="_blank" rel="noopener" href="${esc(a.accion.u)}">${esc(a.accion.t)} →</a></p>` : ""}
    ${a.entrega ? `<details style="margin-top:.6rem"><summary>Cómo entregar</summary><div style="padding:.4rem 0">
      <p style="margin:.3rem 0">Si entregás un archivo, nombralo: <code>${esc(entregaNombre(a.id))}.ext</code></p>
      <div class="row"><a class="btn sec" target="_blank" rel="noopener" href="${drive(a.id === "s8_inf" ? C.drive.trabajo_practico : C.drive.entregas)}">📁 Abrir carpeta de entregas (Drive)</a>
      ${C.formulario_entregas ? `<a class="btn" target="_blank" rel="noopener" href="${esc(C.formulario_entregas)}">📝 Entregar por formulario</a>` : ""}</div></div></details>` : ""}
    ${enlacesHtml(a)}
    ${r ? `<details style="margin-top:.4rem"><summary>Autoevaluación con rúbrica (${esc(r.titulo)})</summary><div style="padding:.5rem 0">
      <div class="tw"><table><thead><tr><th>Criterio</th><th>Peso</th><th>Tu nivel</th></tr></thead><tbody>${r.criterios.map((c, i) => `<tr><td>${esc(c.n)}</td><td>${c.w}%</td><td><select data-auto="${a.id}" data-i="${i}" aria-label="${esc(c.n)}"><option value="0">–</option>${[1, 2, 3, 4].map(v => `<option value="${v}" ${S.auto[a.id]?.[i] == v ? "selected" : ""}>${v} · ${LVL[v]}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table></div>
      <p class="muted" id="ap_${a.id}" style="margin:.4rem 0 0">${ap == null ? "Completá los niveles para ver tu autoestimación." : `Autoestimación: <b>${fmt(ap * a.pts)}/${a.pts}</b> pts (${fmt(ap * 100, 0)}%) — referencial; la nota oficial la asigna el docente.`}</p></div></details>` : ""}
    </div></div></div>`; }).join("")}
  ${codigoHtml(n, S.codigo, USER?.uid)}
  ${quizzesHtml(s, "practica")}
  ${USER ? rutaDatosHtml(s) : ""}
  ${(s.practicas_reales || []).length ? `<h2>🗺️ Práctica con datos reales</h2><div class="card">${s.practicas_reales.map(p => `<div class="row" style="justify-content:space-between;padding:.35rem 0;border-bottom:1px solid var(--bd)"><span><b>${esc(p.nombre)}</b><br><span class="muted">${esc(p.desc)}</span></span><span class="row"><a class="btn sec sm" target="_blank" rel="noopener" href="${esc(p.colab)}">🐍 Colab</a>${p.rmd ? `<a class="btn sec sm" target="_blank" rel="noopener" href="${esc(p.rmd)}">📊 R → RPubs</a>` : ""}</span></div>`).join("")}<p class="muted" style="margin:.5rem 0 0">Fuentes, estado y cuidados en <a href="#/datos">Datos abiertos</a>. Citá siempre la fuente y no publiques datos personales.</p></div>` : ""}
  ${quizzesHtml(s, "final")}
  ${s.extra?.length ? `<h2>💡 Para profundizar</h2><div class="card"><ul style="margin:0;padding-left:1.2rem">${s.extra.map(e => `<li>${esc(e)}</li>`).join("")}</ul></div>` : ""}
  <div class="row" data-novis style="justify-content:space-between;margin-top:1.5rem">${prev ? `<a class="btn sec" href="#/sesion/${prev.n}">← Sesión ${prev.n}</a>` : "<span></span>"}${next ? `<a class="btn sec" href="#/sesion/${next.n}">Sesión ${next.n} →</a>` : ""}</div>`;
}

/* ---------- foro de prensa (Unidad 3) ---------- */
const CASOS_PRENSA = { ultima_hora: "Última Hora · déficit fiscal", abc_color: "ABC Color · exportación de carne", comparacion: "Comparación de ambos casos" };
const IMAGENES_PRENSA = [
  { medio: "Última Hora", fecha: "17/11/2026", titulo: "Evolución del déficit fiscal de Paraguay", articulo: "https://www.ultimahora.com/deficit-fiscal-supera-los-usd-2-000-millones-con-gastos-creciendo-10-pero-ingresos-solo-1", imagen: "https://grupovierci.brightspotcdn.com/dims4/default/6c71763/2147483647/strip/true/crop/985x555%2B0%2B11/resize/1000x563%21/quality/90/?url=https%3A%2F%2Fk2-prod-grupo-vierci.s3.us-east-1.amazonaws.com%2Fbrightspot%2Fec%2Fed%2F21eae6b3481a908080da9cbc773f%2Fevolucion-del-deficit-fiscal-de-paraguay.png" },
  { medio: "ABC Color", fecha: "04/05/2026", titulo: "Exportación de carne bovina paraguaya en 2026", articulo: "https://www.abc.com.py/economia/2026/05/04/menos-exportacion-de-carne-pero-abril-logra-el-mejor-precio-por-tonelada-del-ano/", imagen: "https://www.abc.com.py/resizer/v2/LN35BOFBQVDYZJY5ENZZWODHKQ.jpg?auth=a81206651483ff4a69cbbb1212ae8434555e4005ddef1cd38bc6cf8419b6c800&smart=true&width=770" }
];
const imagenesPrensaHtml = () => `<div class="prensa-grid">${IMAGENES_PRENSA.map(c => `<figure class="card prensa-fig"><a href="${esc(c.articulo)}" target="_blank" rel="noopener noreferrer"><img src="${esc(c.imagen)}" alt="${esc(c.titulo)}. Imagen publicada por ${esc(c.medio)}" loading="lazy" referrerpolicy="no-referrer"></a><figcaption><b>${esc(c.medio)} · ${esc(c.fecha)}</b><br>${esc(c.titulo)}<br><a href="${esc(c.articulo)}" target="_blank" rel="noopener noreferrer">Leer la publicación y verificar el contexto ↗</a></figcaption></figure>`).join("")}</div>`;
const fechaForo = x => { const d = x?.toDate?.() || new Date(x || 0); return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("es-PY", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Asuncion" }).format(d); };
const textoForo = s => esc(s).replace(/\n/g, "<br>");
async function vForoPrensa() {
  let posts;
  try { posts = await B.listarForoPrensa(); } catch (e) { return `<h1>Foro de prensa paraguaya</h1><div class="card note" role="alert">No se pudieron cargar los mensajes: ${esc(msgError(e))}</div>`; }
  const temas = posts.filter(p => p.tipo === "tema").sort((a, b) => fechaMs(b.creado) - fechaMs(a.creado));
  const respuestas = posts.filter(p => p.tipo === "respuesta");
  const propio = temas.some(p => p.uid === USER.uid);
  return `<a href="#/foros">← Todos los foros</a> · <a href="#/sesion/3">Unidad 3</a><h1>💬 Foro: visualizaciones en la prensa paraguaya</h1>
  <p class="sub">Debatí con evidencia los gráficos de Última Hora y ABC Color. Leé la <a href="tareas/ejercicio_s3_prensa_paraguaya.html" target="_blank" rel="noopener">consigna y las fuentes</a> antes de publicar. Registrá el enlace a tu trabajo en la <a href="#/sesion/3">actividad S3 de la Unidad 3</a>.</p>
  <h2>Publicaciones para analizar</h2>${imagenesPrensaHtml()}
  <div class="card"><h2 style="margin-top:0">Preguntas para discutir</h2><ol><li>¿Qué interpretación sugiere la visualización y qué dato permite comprobarla?</li><li>¿Qué cambiarías en unidades, escala, período o distinción entre observaciones y proyecciones?</li><li>¿Cómo justificarías tu rediseño con la fuente primaria?</li></ol><p class="muted">Publicá un análisis inicial y respondé al menos a un compañero. Usá argumentos respetuosos; no compartas datos personales.</p></div>
  ${propio ? '<p class="note">Tu análisis inicial ya está publicado. Podés responder a otros mensajes.</p>' : `<form id="foroTema" class="card foro-form"><h2 style="margin-top:0">Publicar mi análisis</h2><label for="foroCaso">Publicación analizada</label><select id="foroCaso" required><option value="ultima_hora">Última Hora · déficit fiscal</option><option value="abc_color">ABC Color · exportación de carne</option><option value="comparacion">Comparación de ambos casos</option></select><label for="foroTitulo">Título</label><input id="foroTitulo" type="text" required minlength="8" maxlength="150"><label for="foroTexto">Análisis con evidencia</label><textarea id="foroTexto" required minlength="20" maxlength="5000" rows="7" placeholder="Describí el problema, citá un dato y explicá tu propuesta de rediseño."></textarea><div class="row"><button class="btn" type="submit">Publicar análisis</button><span class="muted">Una publicación inicial por persona.</span></div></form>`}
  <h2>Discusión <span class="muted">(${temas.length} análisis)</span></h2>
  ${temas.length ? temas.map(p => `<article class="card foro-tema" id="tema-${esc(p.id)}"><span class="tag">${esc(CASOS_PRENSA[p.caso] || "Caso")}</span><h3>${esc(p.titulo)}</h3><p class="muted">${esc(p.autor)} · ${esc(fechaForo(p.creado))}</p><div class="foro-texto">${textoForo(p.texto)}</div>${ES_DOC ? `<button type="button" class="btn sec sm" data-borrar-foro="${esc(p.id)}">Eliminar tema</button>` : ""}
    <div class="foro-respuestas"><h4>Respuestas</h4>${respuestas.filter(r => r.parentId === p.id).sort((a, b) => fechaMs(a.creado) - fechaMs(b.creado)).map(r => `<div class="foro-respuesta"><p class="muted">${esc(r.autor)} · ${esc(fechaForo(r.creado))}</p><div class="foro-texto">${textoForo(r.texto)}</div>${ES_DOC ? `<button type="button" class="btn sec sm" data-borrar-foro="${esc(r.id)}">Eliminar respuesta</button>` : ""}</div>`).join("") || '<p class="muted">Todavía no hay respuestas.</p>'}</div>
    <form class="foro-responder" data-parent="${esc(p.id)}"><label for="respuesta-${esc(p.id)}">Responder a este análisis</label><textarea id="respuesta-${esc(p.id)}" required minlength="20" maxlength="5000" rows="3" placeholder="Agregá una observación o una propuesta fundamentada."></textarea><button class="btn sm" type="submit">Publicar respuesta</button></form></article>`).join("") : '<p class="card muted">Todavía no hay análisis. Publicá el primero.</p>'}`;
}
const fechaMs = x => (x?.toDate?.() || new Date(x || 0)).getTime() || 0;
function bindForoPrensa() {
  const autor = ES_DOC ? "Docente" : nombreCompleto(PERFIL);
  $("#foroTema")?.addEventListener("submit", async e => {
    e.preventDefault(); const f = e.currentTarget, b = f.querySelector("button"); b.disabled = true;
    try { await B.guardarTemaPrensa(USER.uid, { autor, caso: $("#foroCaso").value, titulo: $("#foroTitulo").value.trim(), texto: $("#foroTexto").value.trim() }); aviso("Análisis publicado ✔"); await render(); }
    catch (err) { aviso(msgError(err), "bad"); b.disabled = false; }
  });
  $$(".foro-responder").forEach(f => f.addEventListener("submit", async e => {
    e.preventDefault(); const b = f.querySelector("button"); b.disabled = true;
    try { await B.guardarRespuestaPrensa(crypto.randomUUID(), { uid: USER.uid, autor, parentId: f.dataset.parent, texto: f.querySelector("textarea").value.trim() }); aviso("Respuesta publicada ✔"); await render(); }
    catch (err) { aviso(msgError(err), "bad"); b.disabled = false; }
  }));
  $$("[data-borrar-foro]").forEach(b => b.addEventListener("click", async () => {
    if (!confirm("¿Eliminar este mensaje del foro?")) return;
    b.disabled = true; try { await B.eliminarMensajePrensa(b.dataset.borrarForo); aviso("Mensaje eliminado"); await render(); }
    catch (err) { aviso(msgError(err), "bad"); b.disabled = false; }
  }));
}

function vForos() {
  return `<h1>💬 Foros de discusión por unidad</h1><p class="sub">Elegí una unidad. En cada foro publicá una postura sustentada y respondé a otra persona con una prueba, un contraejemplo o una mejora concreta. Los mensajes requieren una cuenta verificada.</p>
  <div class="grid">${FOROS.map(f => `<a class="card link" href="${foroRuta(f.n)}"><span class="tag">Unidad ${f.n}</span><h2 style="margin:.5rem 0">${esc(f.titulo)}</h2><p class="muted">${esc(f.situacion)}</p><b>Entrar al foro →</b></a>`).join("")}</div>`;
}
function guiaForoHtml(f) {
  return `<div class="card"><h2 style="margin-top:0">El desafío</h2><p>${esc(f.situacion)}</p><ol>${f.preguntas.map(p => `<li>${esc(p)}</li>`).join("")}</ol>
    <p><b>Réplica:</b> ${esc(f.replica)}</p><a href="${esc(f.recurso.url)}" target="_blank" rel="noopener noreferrer">${esc(f.recurso.titulo)} ↗</a>
    <p class="muted" style="margin-bottom:0">Publicá un análisis con al menos un dato o una decisión verificable. Respondé con respeto y evitá compartir datos personales.</p></div>`;
}
async function vForoUnidad(n) {
  if (n === 3) return vForoPrensa();
  const f = foroInfo(n); if (!f) return vForos();
  let posts;
  try { posts = await B.listarForoUnidad(n); } catch (e) { return `<a href="#/foros">← Todos los foros</a><h1>Foro de la Unidad ${n}</h1><div class="card note" role="alert">No se pudieron cargar los mensajes: ${esc(msgError(e))}</div>`; }
  const temas = posts.filter(p => p.tipo === "tema").sort((a, b) => fechaMs(b.creado) - fechaMs(a.creado));
  const respuestas = posts.filter(p => p.tipo === "respuesta");
  const propio = temas.some(p => p.uid === USER.uid);
  return `<a href="#/foros">← Todos los foros</a> · <a href="#/sesion/${n}">Unidad ${n}</a><h1>💬 ${esc(f.titulo)}</h1>
  ${guiaForoHtml(f)}
  ${propio ? '<p class="card note">Tu análisis inicial ya está publicado. Podés responder a otras personas.</p>' : `<form id="foroTema" class="card foro-form"><h2 style="margin-top:0">Publicar mi postura</h2><label for="foroTitulo">Título</label><input id="foroTitulo" type="text" required minlength="8" maxlength="150"><label for="foroTexto">Análisis con evidencia</label><textarea id="foroTexto" required minlength="20" maxlength="5000" rows="7" placeholder="Presentá tu decisión, un dato verificable y una limitación o alternativa."></textarea><div class="row"><button class="btn" type="submit">Publicar postura</button><span class="muted">Una publicación inicial por persona y por unidad.</span></div></form>`}
  <h2>Discusión <span class="muted">(${temas.length} propuestas)</span></h2>
  ${temas.length ? temas.map(p => `<article class="card foro-tema" id="tema-${esc(p.id)}"><span class="tag">Unidad ${n}</span><h3>${esc(p.titulo)}</h3><p class="muted">${esc(p.autor)} · ${esc(fechaForo(p.creado))}</p><div class="foro-texto">${textoForo(p.texto)}</div>${ES_DOC ? `<button type="button" class="btn sec sm" data-borrar-foro="${esc(p.id)}">Eliminar tema</button>` : ""}
    <div class="foro-respuestas"><h4>Respuestas</h4>${respuestas.filter(r => r.parentId === p.id).sort((a, b) => fechaMs(a.creado) - fechaMs(b.creado)).map(r => `<div class="foro-respuesta"><p class="muted">${esc(r.autor)} · ${esc(fechaForo(r.creado))}</p><div class="foro-texto">${textoForo(r.texto)}</div>${ES_DOC ? `<button type="button" class="btn sec sm" data-borrar-foro="${esc(r.id)}">Eliminar respuesta</button>` : ""}</div>`).join("") || '<p class="muted">Todavía no hay respuestas.</p>'}</div>
    <form class="foro-responder" data-parent="${esc(p.id)}"><label for="respuesta-${esc(p.id)}">Responder a esta propuesta</label><textarea id="respuesta-${esc(p.id)}" required minlength="20" maxlength="5000" rows="3" placeholder="Aportá un contraejemplo, una comprobación o una mejora."></textarea><button class="btn sm" type="submit">Publicar respuesta</button></form></article>`).join("") : '<p class="card muted">Todavía no hay propuestas. Publicá la primera.</p>'}`;
}
function bindForoUnidad(n) {
  if (n === 3) { bindForoPrensa(); return; }
  const autor = ES_DOC ? "Docente" : nombreCompleto(PERFIL);
  $("#foroTema")?.addEventListener("submit", async e => {
    e.preventDefault(); const b = e.currentTarget.querySelector("button"); b.disabled = true;
    try { await B.guardarTemaUnidad(n, USER.uid, { autor, titulo: $("#foroTitulo").value.trim(), texto: $("#foroTexto").value.trim() }); aviso("Postura publicada ✔"); await render(); }
    catch (err) { aviso(msgError(err), "bad"); b.disabled = false; }
  });
  $$(".foro-responder").forEach(f => f.addEventListener("submit", async e => {
    e.preventDefault(); const b = f.querySelector("button"); b.disabled = true;
    try { await B.guardarRespuestaUnidad(n, crypto.randomUUID(), { uid: USER.uid, autor, parentId: f.dataset.parent, texto: f.querySelector("textarea").value.trim() }); aviso("Respuesta publicada ✔"); await render(); }
    catch (err) { aviso(msgError(err), "bad"); b.disabled = false; }
  }));
  $$("[data-borrar-foro]").forEach(b => b.addEventListener("click", async () => {
    if (!confirm("¿Eliminar este mensaje del foro?") ) return;
    b.disabled = true; try { await B.eliminarMensajeUnidad(n, b.dataset.borrarForo); aviso("Mensaje eliminado"); await render(); }
    catch (err) { aviso(msgError(err), "bad"); b.disabled = false; }
  }));
}

/* ---------- quiz ---------- */
const QZ = {};
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function nuevoQuiz(n) { QZ[n] = { preguntas: shuffle(D.quizzes[n].preguntas).map(p => ({ ...p, ops: shuffle(p.o.map((t, i) => ({ t, ok: i === p.c }))) })), resp: {}, hecho: false }; }
function vQuiz(n) {
  if (!D.quizzes[n]) return vInicio();
  if (!QZ[n]) nuevoQuiz(n);
  const z = QZ[n], total = z.preguntas.length;
  const ses = D.quizzes[n].sesion || n;
  let html = `<a href="#/sesion/${ses}">← Sesión ${ses}</a>${D.quizzes[n].volver ? ` · <a href="#/sesion/${ses}">${esc(D.quizzes[n].volver)}</a>` : ""}<h1>Quiz · ${esc(D.quizzes[n].titulo)}</h1><p class="sub">Elegí una opción por pregunta. Al enviar verás la corrección y la explicación.</p>`;
  if (z.hecho) {
    const ok = z.preguntas.filter((p, i) => p.ops[z.resp[i]]?.ok).length, pct = Math.round(ok / total * 100);
    html += `<div class="card"><div class="big">${pct}%</div><div>${ok} de ${total} correctas · mejor resultado: <b>${S.quiz[n].mejor}%</b> ${pct >= 60 ? '<span class="tag ok">Aprobado</span>' : '<span class="tag bad">Repasá y reintentá</span>'}</div></div>`;
  }
  html += `<form id="qf">${z.preguntas.map((p, i) => `<fieldset class="q"><legend>${i + 1}. ${esc(p.q)}</legend>
    ${p.ops.map((o, j) => { const sel = z.resp[i] === j; const cls = z.hecho ? (o.ok ? "right" : sel ? "wrong" : "") : ""; return `<label class="opt ${cls}" style="font-weight:400;margin:.15rem 0"><input type="radio" name="q${i}" value="${j}" ${sel ? "checked" : ""} ${z.hecho ? "disabled" : ""}><span>${esc(o.t)} ${z.hecho && o.ok ? "✔" : z.hecho && sel ? "✘" : ""}</span></label>`; }).join("")}
    ${z.hecho ? `<div class="why"><b>${p.ops[z.resp[i]]?.ok ? "Correcto." : "Incorrecto."}</b> ${esc(p.why)}</div>` : ""}</fieldset>`).join("")}
    <div class="row">${z.hecho ? `<button type="button" class="btn" id="retry">Reintentar con orden distinto</button><a class="btn sec" href="#/sesion/${ses}">Volver al módulo</a>` : `<button class="btn" type="submit" id="send">Enviar respuestas</button><span class="muted" id="qmsg"></span>`}</div></form>`;
  return html;
}
function bindQuiz(n) {
  const z = QZ[n], f = $("#qf"); if (!f) return;
  $("#retry")?.addEventListener("click", () => { nuevoQuiz(n); render(); });
  f.addEventListener("submit", async e => {
    e.preventDefault();
    z.preguntas.forEach((_, i) => { const r = f.querySelector(`input[name=q${i}]:checked`); if (r) z.resp[i] = +r.value; });
    if (Object.keys(z.resp).length < z.preguntas.length) { $("#qmsg").textContent = `Faltan ${z.preguntas.length - Object.keys(z.resp).length} pregunta(s) por responder.`; return; }
    const ok = z.preguntas.filter((p, i) => p.ops[z.resp[i]].ok).length, pct = Math.round(ok / z.preguntas.length * 100);
    const intento = { id: crypto.randomUUID(), sesion: D.quizzes[n].sesion || n, quizTitulo: D.quizzes[n].titulo, fecha: new Date().toISOString(), pct,
      respuestas: z.preguntas.map((p, i) => ({ pregunta: p.q, respuesta: p.ops[z.resp[i]].t, correcta: p.ops.find(o => o.ok).t, acierto: p.ops[z.resp[i]].ok })) };
    const boton = $("#send"); boton.disabled = true; $("#qmsg").textContent = "Guardando respuestas…";
    try { await B.guardarIntentoQuiz(USER.uid, intento); }
    catch (er) { boton.disabled = false; $("#qmsg").textContent = `No se guardaron las respuestas: ${msgError(er)}. Volvé a intentar.`; return; }
    const q = S.quiz[n] || { mejor: 0, intentos: [] };
    q.intentos.push({ id: intento.id, t: intento.fecha, pct }); q.mejor = Math.max(q.mejor, pct); S.quiz[n] = q; persist();
    z.hecho = true; render(); window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

/* ---------- notas del estudiante ---------- */
function vNotas() {
  const c = calcular(S.quiz, S.oficial), t = teoria(S.quiz);
  const filaQ = Object.keys(D.quizzes).map(n => { const q = S.quiz[n]; return `<tr><td>Quiz ${esc(D.quizzes[n].etiqueta || n)} · ${esc(D.quizzes[n].titulo)}</td><td>${q ? q.mejor + "%" : "–"}</td><td>${q ? q.intentos.length : 0}</td></tr>`; }).join("");
  const filaA = ACTS.filter(a => a.pts).map(a => { const ap = autoPct(S.auto, a), of = S.oficial[a.id]; return `<tr><td>S${a.n} · ${esc(a.titulo)}</td><td>${a.pts}</td><td>${S.done[a.id] ? "✅" : "⬜"}</td><td>${ap == null ? "–" : fmt(ap * a.pts)}</td><td>${of === undefined || of === "" ? '<span class="muted">pendiente</span>' : "<b>" + fmt(+of) + "</b>"}</td></tr>`; }).join("");
  return `<h1>Mis notas y reporte</h1><p class="sub">Ponderación vigente: cuestionarios 25 %, foros 25 %, trabajo final 30 % y coedición 20 %. El total es provisorio hasta que el docente cargue las notas oficiales pendientes.</p>
  <div class="kpis"><div class="card"><div class="muted">Cuestionarios / 25</div><div class="big">${fmt(c.cuestionarios)}</div></div>
   <div class="card"><div class="muted">Foros / 25</div><div class="big">${S.oficial.s8_foros == null ? "Pendiente" : fmt(c.foros)}</div></div>
   <div class="card"><div class="muted">Trabajo final / 30</div><div class="big">${S.oficial.s8_inf == null && S.oficial.s8_pres == null ? "Pendiente" : fmt(c.trabajoFinal)}</div></div>
   <div class="card"><div class="muted">Coedición / 20</div><div class="big">${S.oficial.s8_coed == null ? "Pendiente" : fmt(c.coedicion)}</div></div>
   <div class="card"><div class="muted">Puntos registrados / 100</div><div class="big">${fmt(c.total)}</div><div class="muted">${c.completo ? `Escala sugerida: <b>${c.escala}</b>` : "Nota final pendiente de componentes"}</div></div></div>
  <h2>Cuestionarios (25 %)</h2><div class="card tw"><table><thead><tr><th>Cuestionario</th><th>Mejor</th><th>Intentos</th></tr></thead><tbody>${filaQ}</tbody></table><p class="muted">Se promedian los <b>6 mejores</b> resultados; el de Redes es opcional y puede sustituir al más bajo. Promedio: ${fmt(t.pct)}%.</p></div>
  <h2>Actividades y notas oficiales</h2><div class="card tw"><table><thead><tr><th>Actividad</th><th>Pts</th><th>Hecha</th><th>Autoestimación</th><th>Nota oficial</th></tr></thead><tbody>${filaA}</tbody></table><p class="muted">Las calificaciones anteriores de ejercicios y mini proyectos se conservan como registro, pero no se suman otra vez a los cuatro componentes de la nota final.</p></div>
  <div class="row noprint" style="margin-top:1rem"><button class="btn sec" onclick="window.print()">🖨 Imprimir constancia de avance</button></div>
  <p class="muted">${esc(nombreCompleto(PERFIL))} · C.I. ${esc(PERFIL.cedula)} · generado ${new Date().toLocaleDateString("es-PY")}</p>`;
}
/* ---------- recursos ---------- */
function vRecursos() {
  return `<h1>Recursos del curso</h1><p class="sub">Todo el material en un solo lugar.</p>
  ${bloqueDNCP()}
  <h2>📁 Google Drive</h2><div class="card"><ul class="res">
   <li><span class="ico">📂</span><a target="_blank" rel="noopener" href="${drive(C.drive.raiz)}">Carpeta general del aula</a></li>
   <li><span class="ico">📘</span><a target="_blank" rel="noopener" href="${drive(C.drive.programa)}">Programa y guías</a></li>
   <li><span class="ico">🗂</span><a target="_blank" rel="noopener" href="${drive(C.drive.datos)}">Datasets</a></li>
   <li data-solo-reg><span class="ico">📤</span><a target="_blank" rel="noopener" href="${drive(C.drive.entregas)}">Otras entregas de estudiantes</a></li>
   <li data-solo-reg><span class="ico">📋</span><a target="_blank" rel="noopener noreferrer" href="${drive(C.drive.trabajo_practico)}">Trabajo práctico: crear tu carpeta</a></li>
   <li><span class="ico">🎓</span><a target="_blank" rel="noopener" href="${drive(C.drive.integrador)}">Proyecto integrador</a></li>
   ${D.sesiones.map(s => `<li><span class="ico">${s.n}</span><a target="_blank" rel="noopener" href="${drive(C.drive.sesiones[s.n])}">Sesión ${s.n}: materiales</a></li>`).join("")}</ul></div>
  <h2>📄 Fichas y hojas de referencia (PDF)</h2><div class="card"><ul class="res">
   ${D.materiales.map(([f, t]) => `<li><span class="ico">📄</span><a target="_blank" href="../materiales/pdf/${f}.pdf">${esc(t)}</a></li>`).join("")}
   ${D.sesiones.map(s => `<li><span class="ico">${s.n}</span><a target="_blank" href="../materiales/pdf/${["ficha_01_percepcion", "ficha_02_eleccion", "ficha_03_color_etica", "ficha_04_kpis_storytelling", "ficha_05_dashboards", "ficha_06_reporting", "ficha_07_complejas", "ficha_08_redes"][s.n - 1]}.pdf">Ficha de estudio · Sesión ${s.n}: ${esc(s.corto)}</a></li>`).join("")}</ul></div>
  <h2>🗃 Datasets (descarga directa)</h2><div class="card tw"><table><tbody>${D.datasets.map(([f, d]) => `<tr><td><a href="${C.raw}/datos/${f}" download>${f}</a></td><td class="muted">${esc(d)}</td></tr>`).join("")}</tbody></table><p class="muted">Sintéticos y reproducibles (<code>datos/generar_datos.py</code>).${PUB ? "" : " Para mini-proyectos e integrador usá datos reales (datos.gov.py, INE, BCP, Our World in Data)."}</p></div>
  <h2>📜 Documentos</h2><div class="card"><ul class="res">
   ${[["programa", "Programa de estudios"], ["cronograma", "Cronograma"], ["evaluacion", "Evaluación"], ["rubricas", "Rúbricas"], ["proyecto_integrador", "Guía del trabajo práctico"], ["bibliografia", "Bibliografía y fuentes de datos"], ["banco_quizzes", "Banco de quizzes (con respuestas)"]].map(([f, t]) => `<li><span class="ico">📄</span><a href="../docs/${f}.html">${t}</a></li>`).join("")}</ul></div>
  <h2>⚙️ Entorno local (opcional)</h2><div class="card"><p style="margin-top:0">Podés trabajar sin instalar nada con Colab. Para trabajar en tu equipo:</p><pre style="overflow:auto;background:var(--bg);padding:.8rem;border-radius:8px"><code>git clone ${esc(C.repo)}.git
cd curso_visualiza_datos_UNC
python -m venv .venv &amp;&amp; source .venv/bin/activate
pip install -r requirements.txt
python tools/py2nb.py &amp;&amp; jupyter lab
# R: abrir r/01_percepcion.Rmd en RStudio y ejecutar antes r/instalar_paquetes.R</code></pre></div>
  <h2>🔤 Glosario</h2><div class="card"><input type="text" id="gq" placeholder="Buscar término…" aria-label="Buscar en el glosario"><dl id="gl">${D.glosario.map(g => `<div data-t="${esc((g.t + " " + g.d).toLowerCase())}"><dt>${esc(g.t)}</dt><dd>${esc(g.d)}</dd></div>`).join("")}</dl></div>`;
}
function bindRecursos() { $("#gq")?.addEventListener("input", e => { const q = e.target.value.toLowerCase(); $$("#gl > div").forEach(d => d.hidden = !d.dataset.t.includes(q)); }); }

function vDNCP() {
  const base = "recursos/dncp/";
  const archivo = (f, titulo) => `<a class="btn sec" href="${base}${f}" download>${titulo}</a>`;
  const figuras = [
    ["fig_violin_montos.png", "Violines y cajas", "Cómo cambian las distribuciones entre bienes, servicios y obras."],
    ["fig_mapa_calor_modalidad.png", "Mapa de calor", "Tasas de alerta con denominador por categoría y modalidad."],
    ["fig_scatter_oferentes.png", "Nube de puntos", "Montos y oferentes, con las alertas destacadas."],
    ["fig_ranking_alertas.png", "Ranking de distancias", "Casos anonimizados ordenados por el puntaje robusto."],
    ["fig_perfiles_casos.png", "Casos frente a sus pares", "Tres contratos comparados con la distribución de su grupo."]
  ];
  return `<span class="tag">Taller docente y estudiantil · sin nota</span>
  <h1>🔎 Contrataciones públicas: de cinco tablas a un tablero</h1>
  <p class="sub">Datos abiertos de la DNCP · R + <code>data.table</code> · visualización de anomalías estadísticas</p>
  <div class="card note"><b>Pregunta de partida:</b> ¿un monto alto sigue siendo llamativo cuando lo comparás con adjudicaciones de la misma categoría y modalidad? Construí el modelo y defendé tu respuesta con figuras.</div>
  <h2>Modelo de datos</h2>
  <div class="card tw"><table><thead><tr><th>Tabla oficial</th><th>Unidad</th><th>Unión</th></tr></thead><tbody>
    <tr><td><code>records.csv</code></td><td>Proceso</td><td><code>proceso_id</code></td></tr>
    <tr><td><code>awards.csv</code></td><td>Adjudicación</td><td><code>proceso_id + adjudicacion_id</code></td></tr>
    <tr><td><code>awa_suppliers.csv</code></td><td>Proveedor de la adjudicación</td><td><code>proceso_id + adjudicacion_id</code></td></tr>
    <tr><td><code>contracts.csv</code></td><td>Contrato</td><td><code>proceso_id + adjudicacion_id</code></td></tr>
    <tr><td><code>con_imp_transactions.csv</code></td><td>Transacción del contrato</td><td><code>proceso_id + contrato_id</code></td></tr>
  </tbody></table><p class="muted">Resumí proveedores, contratos y transacciones antes de unirlos. Así evitás multiplicar filas y montos. El resultado contiene <b>12.739 adjudicaciones</b>; 12.389 tienen pares suficientes y 58 superan el umbral didáctico.</p></div>
  <h2>Descargas y código completo</h2>
  <div class="card"><div class="row dncp-acciones"><a class="btn" href="${base}Presentacion_DNCP_anomalias_UNC.pdf" target="_blank" rel="noopener">Ver presentación · 33 diapositivas ↗</a>${archivo("Presentacion_DNCP_anomalias_UNC.pdf", "Descargar presentación (.pdf)")}${archivo("Presentacion_DNCP_anomalias_UNC.pptx", "Descargar PowerPoint (.pptx)")}${archivo("descargar_datos.R", "1 · Descargar cinco CSV (.R)")}${archivo("preparar_modelo_looker.R", "2 · Construir el modelo (.R)")}${archivo("figuras_anomalias.R", "3 · Crear cinco figuras (.R)")}${archivo("modelo_dncp_looker.csv", "Modelo integrado (.csv)")}${archivo("modelo_dncp_looker.xlsx", "Modelo listo para Data Studio (.xlsx)")}
    <a class="btn sec" href="https://www.contrataciones.gov.py/images/opendata-v3/final/ocds/2025/awa-masivo.zip" target="_blank" rel="noopener noreferrer">ZIP oficial: adjudicaciones ↗</a>
    <a class="btn sec" href="https://www.contrataciones.gov.py/images/opendata-v3/final/ocds/2025/con-masivo.zip" target="_blank" rel="noopener noreferrer">ZIP oficial: contratos ↗</a>
    <a class="btn sec" href="${C.repo}/blob/main/aula/recursos/dncp/README.md" target="_blank" rel="noopener noreferrer">Guía y diccionario de uniones ↗</a>
    ${C.dncp?.tablero_url ? `<a class="btn" href="${esc(C.dncp.tablero_url)}" target="_blank" rel="noopener noreferrer">Abrir tablero en Data Studio ↗</a>` : ""}</div>
    <p class="muted">En RStudio, ejecutá los tres scripts en orden desde una misma carpeta. Requieren <code>data.table</code> y <code>ggplot2</code>. El PowerPoint contiene las diapositivas como imágenes para proyectarlas; el código editable y reproducible está en los archivos .R. Los ZIP oficiales permanecen en la DNCP.</p></div>
  ${C.dncp?.embed_url ? `<h2>Tablero interactivo</h2><div class="card"><p>Explorá categorías y modalidades en «Panorama» y revisá los 58 casos del ejercicio en «Alertas y casos». La serie mensual muestra solo fechas de 2025.</p><iframe class="dncp-tablero" src="${esc(C.dncp.embed_url)}" title="Tablero DNCP: panorama y alertas" loading="lazy" allowfullscreen sandbox="allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe><p class="muted"><a href="${esc(C.dncp.tablero_url)}" target="_blank" rel="noopener noreferrer">Abrir el tablero en una pestaña nueva ↗</a></p></div>` : ""}
  <h2>La visualización como herramienta de investigación</h2>
  <div class="dncp-figs">${figuras.map(([f,t,d]) => `<figure class="card dncp-fig"><a href="${base}${f}" target="_blank" rel="noopener"><img src="${base}${f}" alt="${esc(t)}: ${esc(d)}" loading="lazy"></a><figcaption><b>${esc(t)}</b><br>${esc(d)}</figcaption></figure>`).join("")}</div>
  <h2>Ensayo en equipos</h2><div class="card"><ol><li>Descarguen y unan las tablas. Verifiquen que el número de adjudicaciones no aumente tras añadir contratos y transacciones.</li><li>Elijan dos figuras y expliquen qué comparación permite cada una.</li><li>Filtren un caso con <code>alerta == "Sí"</code>, formulen dos explicaciones alternativas y digan qué documento del proceso revisarían.</li></ol><p class="muted">Una alerta estadística señala un registro para estudiar. No demuestra irregularidad. El valor de transacciones registradas no equivale automáticamente al gasto ejecutado.</p></div>
  <p class="muted">Fuentes: <a href="https://www.contrataciones.gov.py/datos/adjudicaciones" target="_blank" rel="noopener noreferrer">Adjudicaciones DNCP</a> y <a href="https://www.contrataciones.gov.py/datos/contratos" target="_blank" rel="noopener noreferrer">Contratos DNCP</a>. Consulta: 05/12/2026. El ZIP rotulado 2025 incluye eventos con fechas anteriores y algunas fechas fuera de rango que conviene auditar antes de analizar tendencias.</p>`;
}



/* ---------- acceso, registro y cuenta ---------- */
const DEPTOS = ["Asunción", "Concepción", "San Pedro", "Cordillera", "Guairá", "Caaguazú", "Caazapá", "Itapúa", "Misiones", "Paraguarí", "Alto Paraná", "Central", "Ñeembucú", "Amambay", "Canindeyú", "Presidente Hayes", "Boquerón", "Alto Paraguay", "Fuera de Paraguay"];
const SEXOS = ["Femenino", "Masculino", "Otro", "Prefiero no decir"];
const CONSENT = "Autorizo el tratamiento de mis datos personales con fines exclusivamente académicos y administrativos de este curso (identificación, seguimiento y evaluación). El docente puede enviarme un resumen semanal de mi participación al correo registrado; puedo desactivarlo en Mi perfil. Los datos se almacenan en un servicio de Google (Firebase), solo son visibles para mí y para el docente, no se comparten con terceros y puedo solicitar su corrección o eliminación al docente.";
const claveOk = c => c.length >= 8 && /[A-Za-z]/.test(c) && /\d/.test(c);
const demoBanner = () => B.modo === "demo" ? `<div class="note" style="margin-bottom:1rem"><b>MODO DEMOSTRACIÓN.</b> Este aula todavía no está conectada a un servidor: las cuentas y datos se guardan solo en este navegador. Ver <i>docs/configurar_firebase.md</i> para activar el modo real.</div>` : "";
const inp = (id, label, v = "", ex = "", req = true) => `<div><label for="${id}">${label}${req ? " *" : ""}</label><input type="text" id="${id}" value="${esc(v)}" ${req ? "required" : ""} ${ex}></div>`;
const sel = (id, label, opts, v = "", req = true) => `<div><label for="${id}">${label}${req ? " *" : ""}</label><select id="${id}" ${req ? "required" : ""}><option value="">Seleccioná…</option>${opts.map(o => `<option ${o === v ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></div>`;
function camposPerfil(p = {}, edit = false) {
  const hoy = new Date(), max = new Date(hoy.getFullYear() - 16, hoy.getMonth(), hoy.getDate()).toISOString().slice(0, 10);
  return `<div class="form-grid">
   ${inp("f_nombres", "Nombres", p.nombres, 'autocomplete="given-name"')}${inp("f_apellidos", "Apellidos", p.apellidos, 'autocomplete="family-name"')}
   ${inp("f_cedula", "N.º de cédula de identidad (solo números)", p.cedula, `inputmode="numeric" pattern="[0-9]{4,10}" maxlength="10" ${edit ? "readonly" : ""}`)}
   <div><label for="f_fechaNac">Fecha de nacimiento *</label><input type="date" id="f_fechaNac" required min="1930-01-01" max="${max}" value="${esc(p.fechaNac)}" autocomplete="bday"></div>
   ${sel("f_sexo", "Sexo", SEXOS, p.sexo)}${inp("f_nacionalidad", "Nacionalidad", p.nacionalidad || "Paraguaya")}
   ${sel("f_departamento", "Departamento de residencia", DEPTOS, p.departamento)}${inp("f_ciudad", "Ciudad / localidad", p.ciudad)}
   ${inp("f_direccion", "Dirección o barrio", p.direccion, "", false)}${inp("f_telefono", "Teléfono / WhatsApp", p.telefono, 'inputmode="tel" autocomplete="tel"', false)}
   ${inp("f_institucion", "Institución o empresa donde trabaja", p.institucion, "", false)}${inp("f_profesion", "Profesión", p.profesion, "", false)}
   ${inp("f_cohorte", "Cohorte / grupo", p.cohorte || "MICD 2026", "", false)}</div>`;
}
function leerPerfil() {
  const v = id => ($("#" + id)?.value || "").trim();
  const p = { nombres: v("f_nombres"), apellidos: v("f_apellidos"), cedula: v("f_cedula").replace(/[.\s]/g, ""), fechaNac: v("f_fechaNac"), sexo: v("f_sexo"), nacionalidad: v("f_nacionalidad"),
    departamento: v("f_departamento"), ciudad: v("f_ciudad"), direccion: v("f_direccion"), telefono: v("f_telefono"), institucion: v("f_institucion"), profesion: v("f_profesion"), cohorte: v("f_cohorte") };
  if (!p.nombres || !p.apellidos) return { error: "Completá tus nombres y apellidos." };
  if (!/^\d{4,10}$/.test(p.cedula)) return { error: "La cédula debe tener solo números (4 a 10 dígitos)." };
  if (!p.fechaNac || !p.sexo || !p.departamento || !p.ciudad) return { error: "Completá fecha de nacimiento, sexo, departamento y ciudad." };
  return { p };
}
const medidor = `<div class="muted" id="pwhint">Mínimo 8 caracteres, con letras y números.</div>`;

function vAcceso() {
  const nForo = location.hash.startsWith("#/foro/") ? foroNumero(location.hash.split("/")[2]) : 0;
  const f = foroInfo(nForo);
  return `<div class="auth"><div class="brand-big"><span class="logo">VD</span><div><h1 style="margin:0">Aula virtual</h1><div class="muted">${esc(C.curso)} · MICD · FACET – UNC</div></div></div>${demoBanner()}
  ${f ? `<div class="card foro-promo"><div><b>💬 Foro de la Unidad ${nForo}: ${esc(f.titulo)}</b><p>Ingresá con tu cuenta para leer y participar. ${esc(f.situacion)}</p></div></div>${nForo === 3 ? `<h2>Publicaciones para analizar</h2>${imagenesPrensaHtml()}` : ""}` : location.hash === "#/foros" ? '<div class="card foro-promo"><b>💬 Ocho foros de discusión</b><p>Ingresá o entrá como invitado para explorar los debates de cada unidad.</p></div>' : ""}
  <div class="card"><h2 style="margin-top:0">Ingresar</h2>
   <form id="lf"><label for="le">Correo electrónico</label><input type="email" id="le" required autocomplete="username"><label for="lp">Contraseña</label><input type="password" id="lp" required autocomplete="current-password">
   <div class="row" style="margin-top:1rem"><button class="btn" type="submit">Ingresar</button><button class="btn sec" type="button" id="gb">Ingresar con Google</button></div></form>
   <p style="margin:1rem 0 0"><a href="#" id="olv">¿Olvidaste tu contraseña?</a></p>
   <form id="rf" hidden style="margin-top:.6rem"><label for="re">Te enviaremos un enlace para restablecerla</label><input type="email" id="re" required placeholder="tu correo registrado"><div class="row" style="margin-top:.6rem"><button class="btn sec" type="submit">Enviar enlace</button></div></form><div id="rmsg" class="muted" role="status"></div></div>
  <div class="card"><b>¿Primera vez?</b> Creá tu cuenta con tus datos personales. <a class="btn" href="#/registro" style="margin-left:.5rem">Crear cuenta</a></div>
  <div class="card"><b>¿Solo querés mirar?</b> Entrá como invitado: podés ver el curso, los materiales y los recursos, pero no responder quizzes, entregar actividades, completar formularios ni ver calificaciones. <a class="btn sec" href="#/invitado" style="margin-left:.5rem">👀 Entrar como invitado</a></div></div>`;
}
function bindAcceso() {
  $("#lf").addEventListener("submit", async e => { e.preventDefault(); const b = e.submitter; b.disabled = true;
    try { await B.ingresar($("#le").value.trim(), $("#lp").value); } catch (er) { aviso(msgError(er), "bad"); } b.disabled = false; });
  $("#gb").addEventListener("click", async () => { try { await B.ingresarGoogle(); } catch (er) { aviso(msgError(er), "bad"); } });
  $("#olv").addEventListener("click", e => { e.preventDefault(); $("#rf").hidden = !$("#rf").hidden; $("#re").value = $("#le").value; });
  $("#rf").addEventListener("submit", async e => { e.preventDefault();
    try { const r = await B.recuperar($("#re").value.trim()); $("#rmsg").textContent = r.demo || "Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña. Revisá también la carpeta de spam."; }
    catch (er) { aviso(msgError(er), "bad"); } });
}

function vRegistro() {
  return `<div class="auth wide"><a href="#/acceso">← Volver a ingresar</a><h1>Crear cuenta · primer acceso</h1>${demoBanner()}
  <p class="sub">Completá tus datos una sola vez. Con tu correo y contraseña ingresarás a tu aula personal.</p>
  <form id="rg" class="card"><h2 style="margin-top:0">Datos personales</h2>${camposPerfil()}
   <h2>Cuenta de acceso</h2><div class="form-grid"><div><label for="f_email">Correo electrónico *</label><input type="email" id="f_email" required autocomplete="email"></div><div></div>
   <div><label for="f_clave">Contraseña *</label><input type="password" id="f_clave" required minlength="8" autocomplete="new-password">${medidor}</div>
   <div><label for="f_clave2">Repetir contraseña *</label><input type="password" id="f_clave2" required autocomplete="new-password"></div></div>
   <label class="chk"><input type="checkbox" id="f_ok" required> <span>${esc(CONSENT)}</span></label>
   <div class="row" style="margin-top:1rem"><button class="btn" type="submit">Crear mi cuenta</button><span class="muted" id="rgm"></span></div></form>
  <p class="muted">¿Preferís usar tu cuenta de Google? <a href="#" id="gb2">Continuar con Google</a> (luego completás tus datos).</p></div>`;
}
function bindRegistro() {
  $("#f_clave").addEventListener("input", e => { $("#pwhint").style.color = claveOk(e.target.value) ? "var(--ok)" : ""; });
  $("#gb2").addEventListener("click", async e => { e.preventDefault(); try { await B.ingresarGoogle(); } catch (er) { aviso(msgError(er), "bad"); } });
  $("#rg").addEventListener("submit", async e => { e.preventDefault();
    const r = leerPerfil(); if (r.error) return aviso(r.error, "bad");
    const email = $("#f_email").value.trim().toLowerCase(), c = $("#f_clave").value;
    if (!claveOk(c)) return aviso("La contraseña debe tener mínimo 8 caracteres, con letras y números.", "bad");
    if (c !== $("#f_clave2").value) return aviso("Las contraseñas no coinciden.", "bad");
    const b = e.submitter; b.disabled = true; ocupado = true; let u;
    try {
      u = await B.registrar(email, c);
      await B.guardarPerfil(u.uid, { ...r.p, email, consentimiento: { fecha: new Date().toISOString(), version: "v2" } }, true);
      aviso("¡Cuenta creada!");
    } catch (er) { aviso(msgError(er), "bad"); }
    ocupado = false; b.disabled = false; USER = B.actual(); await cargarSesion(); location.hash = "#/"; render();
  });
}

function vCompletar() {
  const nm = (USER.displayName || "").split(" ");
  return `<div class="auth wide"><h1>Completá tu registro</h1><p class="sub">Ingresaste como <b>${esc(USER.email)}</b>. Para continuar necesitamos tus datos personales (solo la primera vez).</p>${demoBanner()}
  <form id="cf" class="card">${camposPerfil({ nombres: nm.slice(0, -1).join(" ") || nm[0], apellidos: nm.length > 1 ? nm.slice(-1)[0] : "" })}
   <label class="chk"><input type="checkbox" id="f_ok" required> <span>${esc(CONSENT)}</span></label>
   <div class="row" style="margin-top:1rem"><button class="btn" type="submit">Guardar y entrar</button><button class="btn sec" type="button" id="out2">Salir</button></div></form></div>`;
}
function bindCompletar() {
  $("#out2").addEventListener("click", salir);
  $("#cf").addEventListener("submit", async e => { e.preventDefault(); const r = leerPerfil(); if (r.error) return aviso(r.error, "bad");
    const b = e.submitter; b.disabled = true;
    try { await B.guardarPerfil(USER.uid, { ...r.p, email: USER.email, consentimiento: { fecha: new Date().toISOString(), version: "v2" } }, true); await cargarSesion(); location.hash = "#/"; render(); }
    catch (er) { aviso(msgError(er), "bad"); b.disabled = false; } });
}

const necesitaVerificar = () => USER && USER.proveedor === "password" && !USER.emailVerified;
function vVerificar() {
  return `<div class="auth"><h1>Verificá tu correo</h1><div class="card"><p>Te enviamos un mensaje a <b>${esc(USER.email)}</b>. Hacé clic en el enlace y luego presioná el botón. Si no lo ves, revisá la carpeta de spam.</p>
  <div class="row"><button class="btn" id="vok">Ya verifiqué mi correo</button><button class="btn sec" id="vre">Reenviar correo</button><button class="btn sec" id="vout">Salir</button></div></div></div>`;
}
function bindVerificar() {
  $("#vok").addEventListener("click", async () => { try { USER = await B.recargar(); if (USER.emailVerified) { await cargarSesion(); render(); } else aviso("Todavía no figura como verificado.", "bad"); } catch (er) { aviso(msgError(er), "bad"); } });
  $("#vre").addEventListener("click", async () => { try { await B.reenviarVerificacion(); aviso("Correo reenviado."); } catch (er) { aviso(msgError(er), "bad"); } });
  $("#vout").addEventListener("click", salir);
}

const MOTIVOS = { ok: "Sos docente: se habilitó el Panel docente.", correo_no_verificado: "Tu correo no figura como verificado, y el rol docente lo exige.", no_figura_en_docentes: "No existe un documento en la colección «docentes» cuyo ID sea exactamente tu correo (en minúsculas, sin espacios).", };
const motivoTxt = m => MOTIVOS[m] || (m ? "No se pudo comprobar el rol (" + esc(m) + "). Revisá que las reglas de Firestore estén publicadas." : "");
function estadoCuenta() {
  return `<h2>Estado de la cuenta</h2><div class="card"><table><tbody>
   <tr><th>Correo</th><td><code>${esc(USER.email)}</code></td></tr>
   <tr><th>Correo verificado</th><td>${USER.emailVerified ? "Sí" : "No"}</td></tr>
   <tr><th>Rol</th><td><b>${ES_DOC ? "Docente" : "Estudiante"}</b></td></tr></tbody></table>
   ${ES_DOC ? "" : `<p class="muted" style="margin-bottom:0">¿Sos docente? ${motivoTxt(B.diag?.motivo)} Si lo acabás de crear, cerrá sesión y volvé a ingresar.</p>`}</div>`;
}
function vPerfil() {
  const p = PERFIL;
  if (p.virtual) return `<h1>Mi cuenta</h1><div class="card">Sesión docente: <b>${esc(USER.email)}</b>.<div class="row" style="margin-top:.8rem"><button class="btn sec" id="out3">Cerrar sesión</button></div></div>${estadoCuenta()}`;
  return `<h1>Mi perfil</h1><p class="sub">Tu cuenta: <b>${esc(USER.email)}</b> · ingreso con ${USER.proveedor === "google.com" ? "Google" : "correo y contraseña"}.</p>
  <form id="pf" class="card">${camposPerfil(p, true)}<p class="muted">La cédula no se puede modificar; si hay un error, pedí la corrección al docente.</p>
   <label class="chk"><input type="checkbox" id="avSemanal" ${p.avisosSemanales === false ? "" : "checked"}> <span>Recibir el resumen semanal de mi participación por correo. Puedo desactivarlo aquí cuando quiera.</span></label>
   <div class="row"><button class="btn" type="submit">Guardar cambios</button></div></form>
  ${USER.proveedor === "password" ? `<h2>Cambiar contraseña</h2><form id="cp" class="card"><div class="form-grid"><div><label for="p0">Contraseña actual</label><input type="password" id="p0" required autocomplete="current-password"></div><div></div>
   <div><label for="p1">Nueva contraseña</label><input type="password" id="p1" required minlength="8" autocomplete="new-password">${medidor}</div><div><label for="p2">Repetir nueva contraseña</label><input type="password" id="p2" required autocomplete="new-password"></div></div>
   <div class="row" style="margin-top:1rem"><button class="btn" type="submit">Cambiar contraseña</button></div></form>` : ""}
  ${estadoCuenta()}
  <h2>Sesión y datos</h2><div class="card row"><button class="btn sec" id="out3">Cerrar sesión</button><button class="btn sec" id="mydata">⬇ Descargar mis datos (JSON)</button></div>`;
}
function bindPerfil() {
  $("#out3")?.addEventListener("click", salir);
  $("#pf")?.addEventListener("submit", async e => { e.preventDefault(); const r = leerPerfil(); if (r.error) return aviso(r.error, "bad");
    try { const { cedula, ...resto } = r.p; await B.guardarPerfil(USER.uid, { ...resto, avisosSemanales: $("#avSemanal").checked }, false); await cargarSesion(); aviso("Perfil actualizado ✔"); render(); } catch (er) { aviso(msgError(er), "bad"); } });
  $("#p1")?.addEventListener("input", e => { $("#pwhint").style.color = claveOk(e.target.value) ? "var(--ok)" : ""; });
  $("#cp")?.addEventListener("submit", async e => { e.preventDefault(); const n = $("#p1").value;
    if (!claveOk(n)) return aviso("La nueva contraseña debe tener mínimo 8 caracteres, con letras y números.", "bad");
    if (n !== $("#p2").value) return aviso("Las contraseñas nuevas no coinciden.", "bad");
    try { await B.cambiarClave($("#p0").value, n); e.target.reset(); aviso("Contraseña actualizada ✔"); } catch (er) { aviso(msgError(er), "bad"); } });
  $("#mydata")?.addEventListener("click", () => descargar(`mis_datos_${slug(PERFIL.apellidos)}.json`, JSON.stringify({ cuenta: { email: USER.email }, perfil: PERFIL, progreso: { done: S.done, quiz: S.quiz, auto: S.auto, enlaces: S.enlaces }, calificaciones: S.oficial }, null, 1)));
}
async function salir() { flush(); limpiarCodigoSesion(USER?.uid); await B.salir(); USER = null; PERFIL = null; ES_DOC = false; S = empty(); location.hash = "#/acceso"; render(); }

/* ---------- panel docente ---------- */
let ALUMNOS = [], INTENTOS = [], PLANILLAS = {}, MENSAJES_DOC = [], ENVIOS_SEM = [], SEGUIMIENTO = {}, ERROR_INTENTOS = "", ERROR_SEGUIMIENTO = "";
const GRADED = ACTS.filter(a => a.pts);
const timers = {};
function chipsEnlaces(enl) {
  const items = Object.entries(enl || {}).flatMap(([id, o]) => Object.entries(o || {}).map(([t, u]) => ({ id, t, u }))).filter(x => /^https:\/\//.test(x.u));
  if (!items.length) return "";
  return `<div class="chips">${items.map(x => `<a target="_blank" rel="noopener noreferrer" href="${esc(x.u)}" title="${esc(x.u)}">S${actById(x.id)?.n ?? "?"}${x.id.includes("mp") ? " MP" + x.id.match(/mp(\d)/)[1] : ""} ${x.t === "rpubs" ? "📊" : x.t === "trabajo" ? "📄" : x.t === "tp_carpeta" ? "📁" : x.t === "coed" ? "🤝" : x.t === "video" ? "🎥 Defensa" : "🐍"}</a>`).join("")}</div>`;
}
function filaDoc(a) {
  const c = calcular(a.progreso.quiz, a.oficial), pg = progTotal({ done: a.progreso.done || {}, quiz: a.progreso.quiz || {} }), p = a.perfil;
  return `<tr data-u="${esc(a.uid)}" data-q="${esc((nombreCompleto(p) + " " + p.cedula + " " + p.email).toLowerCase())}"><td><b>${esc(nombreCompleto(p))}</b><div class="muted">C.I. ${esc(p.cedula)} · ${esc(p.email)}</div>${chipsEnlaces(a.progreso.enlaces)}</td>
   <td>${Math.round(pg * 100)}%</td><td>${fmt(c.cuestionarios)}</td>
   ${GRADED.map(g => `<td><input type="number" min="0" max="${g.pts}" step="0.5" data-u="${esc(a.uid)}" data-id="${g.id}" value="${a.oficial[g.id] ?? ""}" aria-label="${esc(nombreCompleto(p))} ${g.id}"></td>`).join("")}
   <td data-c="fo">${fmt(c.foros)}</td><td data-c="tf">${fmt(c.trabajoFinal)}</td><td data-c="co">${fmt(c.coedicion)}</td><td data-c="tt"><b>${fmt(c.total)}</b></td><td data-c="es"><b>${c.escala ?? "Pend."}</b></td></tr>`;
}
async function vDocente() {
  if (!ES_DOC) return `<h1>Acceso restringido</h1><div class="card">Esta sección es solo para docentes. Si sos docente, pedí que agreguen tu correo verificado a la colección <code>docentes</code>.</div>`;
  try { ALUMNOS = await B.listarAlumnos(); } catch (e) { return `<h1>Panel docente</h1><div class="card note">No se pudieron leer los datos: ${esc(msgError(e))}</div>`; }
  const [rIntentos, rPlanillas, rMensajes, rSeguimiento, rEnvios] = await Promise.allSettled([
    B.listarIntentosQuiz(), B.cargarPlanillasDocente(USER.email), B.listarMensajesDocente(),
    B.cargarSeguimiento(), B.listarEnviosSeguimiento()]);
  INTENTOS = rIntentos.status === "fulfilled" ? rIntentos.value : [];
  ERROR_INTENTOS = rIntentos.status === "rejected" ? msgError(rIntentos.reason) : "";
  PLANILLAS = rPlanillas.status === "fulfilled" ? rPlanillas.value?.planillas || {} : {};
  MENSAJES_DOC = rMensajes.status === "fulfilled" ? rMensajes.value : [];
  ENVIOS_SEM = rEnvios.status === "fulfilled" ? rEnvios.value : [];
  SEGUIMIENTO = rSeguimiento.status === "fulfilled" ? rSeguimiento.value || {} : {};
  ERROR_SEGUIMIENTO = [rMensajes, rSeguimiento, rEnvios].filter(x => x.status === "rejected").map(x => msgError(x.reason)).join(" · ");
  ALUMNOS.sort((x, y) => (x.perfil.apellidos || "").localeCompare(y.perfil.apellidos || "", "es"));
  const matriculas = ALUMNOS.filter(a => a.uid !== USER.uid);
  const activos = matriculas.filter(a => a.perfil.matriculaActiva !== false);
  const hayQuiz = INTENTOS.length || ALUMNOS.some(a => Object.values(a.progreso.quiz || {}).some(q => q.intentos?.length));
  const hayAuto = ALUMNOS.some(a => Object.keys(a.progreso.auto || {}).length);
  const links = [["diagnostico", "Diagnóstico inicial"], ["agenda", "Asistencia y mini evaluaciones"], ["entregas", "Otros formularios"]];
  const enlaceSeguro = u => /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+(?:\/|$)/.test(u || "");
  const enlaceExcel = u => {
    const m = String(u || "").match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)(?:\/|$)/);
    return m ? `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=xlsx` : "";
  };
  const semana = semanaDe(), anterior = semanaDe(new Date(), -1);
  const resumen = resumirParticipacion(activos, INTENTOS, MENSAJES_DOC, semana);
  const enviados = new Map(ENVIOS_SEM.filter(e => e.semana === anterior.inicio).map(e => [e.uid, e]));
  const cuentasCi = new Map();
  activos.forEach(a => { const ci = a.perfil.cedula; if (ci) cuentasCi.set(ci, (cuentasCi.get(ci) || 0) + 1); });
  const ciDuplicadas = new Set([...cuentasCi].filter(([, n]) => n > 1).map(([ci]) => ci));
  const seguimientoHtml = `<h2>Seguimiento semanal</h2><div class="card">
    <p>Semana en curso: <b>${semana.inicio} a ${semana.fin}</b> (hora de Paraguay). Se cuentan intentos de quiz y publicaciones del foro con fecha registrada. Las notas oficiales siguen en la planilla de calificaciones.</p>
    <p>El resumen por correo corresponde a la semana anterior (${anterior.inicio} a ${anterior.fin}) y se programa los lunes. Cada estudiante puede desactivarlo en su perfil.</p>
    ${ciDuplicadas.size ? `<p class="note">Hay ${ciDuplicadas.size} ${ciDuplicadas.size === 1 ? 'cédula' : 'cédulas'} con más de una cuenta. Esas cuentas quedan fuera del correo automático hasta corregir el padrón.</p>` : ""}
    ${ERROR_SEGUIMIENTO ? `<p class="note">El seguimiento aún no está disponible: ${esc(ERROR_SEGUIMIENTO)}</p>` : `<div class="row"><label class="chk"><input type="checkbox" id="segActivo" ${SEGUIMIENTO.activo ? "checked" : ""}> Enviar resúmenes semanales</label><label>Hasta <input type="date" id="segFin" value="${esc(SEGUIMIENTO.fechaFin || '2026-12-31')}"></label><button type="button" class="btn" id="segGuardar">Guardar programación</button></div>`}
    <p class="muted">El envío requiere el activador privado de Apps Script; activar esta opción por sí sola no envía mensajes.</p>
    <button type="button" class="btn sec" id="segExcel" ${resumen.length ? "" : "disabled"}>⬇ Participación semanal Excel</button>
    <div class="tw"><table><thead><tr><th>Estudiante</th><th>Quiz esta semana</th><th>Media de quiz</th><th>Temas</th><th>Respuestas</th><th>Última actividad</th><th>Correo semana anterior</th></tr></thead><tbody>${resumen.map(r => `<tr><td>${esc(nombreCompleto(r.perfil))}</td><td>${r.quizzes}</td><td>${r.mediaQuiz == null ? '–' : r.mediaQuiz + ' %'}</td><td>${r.temas}</td><td>${r.respuestas}</td><td>${r.ultimo || '–'}</td><td>${ciDuplicadas.has(r.perfil.cedula) ? 'Revisar cédula duplicada' : r.perfil.avisosSemanales === false ? 'Desactivado por estudiante' : esc(enviados.get(r.uid)?.estado || 'Sin registro')}</td></tr>`).join('')}</tbody></table></div></div>`;
  return `<h1>Panel docente</h1><p class="sub">${activos.length} matrícula(s) activa(s), ${matriculas.length - activos.length} de baja. Las notas que cargues se guardan al instante y el estudiante las ve en su aula.</p>${demoBanner()}
  <h2>Gestión de matrículas</h2><div class="card"><p>Podés corregir los datos personales y dar de baja o reactivar una matrícula. La baja conserva los datos y no elimina la credencial de Firebase Authentication. El registro de asistencia de Apps Script se administra por separado.</p>
    <div class="row"><label for="matBusca">Buscar estudiante</label><input id="matBusca" type="search" placeholder="Nombre, cédula o correo"><label for="matFiltro">Estado</label><select id="matFiltro"><option value="todos">Todos</option><option value="activos">Activos</option><option value="bajas">De baja</option></select></div>
    <div class="tw"><table><thead><tr><th>Estudiante</th><th>Correo</th><th>Cédula</th><th>Estado</th><th>Acciones</th></tr></thead><tbody id="matFilas">${matriculas.map(a => `<tr data-matricula="${esc(a.uid)}" data-estado="${a.perfil.matriculaActiva === false ? 'bajas' : 'activos'}" data-busca="${esc((nombreCompleto(a.perfil) + ' ' + a.perfil.cedula + ' ' + a.perfil.email).toLowerCase())}"><td>${esc(nombreCompleto(a.perfil))}</td><td>${esc(a.perfil.email)}</td><td>${esc(a.perfil.cedula)}</td><td>${a.perfil.matriculaActiva === false ? 'De baja' : 'Activa'}</td><td><div class="row"><button type="button" class="btn sec" data-mat-editar="${esc(a.uid)}">Editar datos</button><button type="button" class="btn sec" data-mat-estado="${esc(a.uid)}">${a.perfil.matriculaActiva === false ? 'Reactivar' : 'Dar de baja'}</button></div></td></tr>`).join('')}</tbody></table></div>
    <p id="matVacio" class="muted" hidden>No hay matrículas que coincidan con el filtro.</p></div>
    <dialog id="matDialog" class="mat-dialog"><form id="matForm"><h2>Editar datos de estudiante</h2><p id="matIdentidad" class="muted"></p><div id="matCampos"></div><p class="muted">El correo y la cédula identifican la cuenta y no se modifican aquí.</p><div class="row"><button class="btn" type="submit">Guardar cambios</button><button class="btn sec" type="button" id="matCancelar">Cancelar</button></div></form></dialog>
  ${seguimientoHtml}
  <h2>Planillas del aula</h2><div class="card"><div class="row">
    <button type="button" class="btn" id="csvRegistro" ${ALUMNOS.length ? "" : "disabled"}>⬇ Registro CSV</button>
    <button type="button" class="btn sec" id="xlsxRegistro" ${ALUMNOS.length ? "" : "disabled"}>⬇ Registro Excel</button>
    <button type="button" class="btn" id="csvRespuestas" ${hayQuiz && !ERROR_INTENTOS ? "" : "disabled"}>⬇ Quizzes CSV</button>
    <button type="button" class="btn sec" id="xlsxRespuestas" ${hayQuiz && !ERROR_INTENTOS ? "" : "disabled"}>⬇ Quizzes Excel</button>
    <button type="button" class="btn" id="csvAuto" ${hayAuto ? "" : "disabled"}>⬇ Autoevaluaciones CSV</button>
    <button type="button" class="btn sec" id="xlsxAuto" ${hayAuto ? "" : "disabled"}>⬇ Autoevaluaciones Excel</button>
    <button type="button" class="btn" id="csvS3" ${ALUMNOS.length ? "" : "disabled"}>⬇ Entregas S3 CSV</button>
    <button type="button" class="btn sec" id="xlsxS3" ${ALUMNOS.length ? "" : "disabled"}>⬇ Entregas S3 Excel</button>
    <button type="button" class="btn" id="csvDefensa" ${ALUMNOS.length ? "" : "disabled"}>⬇ Defensas CSV</button>
    <button type="button" class="btn sec" id="xlsxDefensa" ${ALUMNOS.length ? "" : "disabled"}>⬇ Defensas Excel</button>
    <button type="button" class="btn" id="csv" ${ALUMNOS.length ? "" : "disabled"}>⬇ Calificaciones CSV</button>
    <button type="button" class="btn sec" id="xlsxNotas" ${ALUMNOS.length ? "" : "disabled"}>⬇ Calificaciones Excel</button></div>
    <p class="muted" style="margin-bottom:0">Los quizzes de práctica nuevos incluyen cada respuesta. Los intentos anteriores conservan solo fecha y puntaje. Las evaluaciones formales y sus respuestas se administran en Moodle.</p>
    ${ERROR_INTENTOS ? `<p class="note">No se pudieron leer los intentos de quizzes: ${esc(ERROR_INTENTOS)}</p>` : ""}
    ${C.moodle_curso ? `<p><a href="${esc(C.moodle_curso)}" target="_blank" rel="noopener noreferrer">Evaluaciones formales y reportes en Moodle ↗</a></p>` : ""}</div>
  <h2>Hojas externas del curso</h2><div class="card"><ul class="res">${links.map(([clave, titulo]) => `<li>${enlaceSeguro(PLANILLAS[clave]) ? `<a href="${esc(PLANILLAS[clave])}" target="_blank" rel="noopener noreferrer">${titulo} ↗</a> · <a href="${esc(enlaceExcel(PLANILLAS[clave]))}" target="_blank" rel="noopener noreferrer">⬇ Excel</a>` : `${titulo}: <span class="muted">hoja no configurada</span>`}</li>`).join("")}</ul><p class="muted">Estas hojas se abren y descargan con los permisos de tu cuenta de Google. Sus enlaces se guardan en tu documento privado de docente en Firebase.</p></div>
  <div class="card"><input type="text" id="dq" placeholder="Buscar por nombre, cédula o correo…" style="max-width:360px" aria-label="Buscar estudiante"></div>
  ${activos.length ? `<div class="card tw"><table><thead><tr><th>Estudiante</th><th>Avance</th><th>Cuestionarios/25</th>${GRADED.map(g => `<th title="${esc(g.titulo)}">${g.id.replace("s", "S").replace("_", " ")}<br>/${g.pts}</th>`).join("")}<th>Foros/25</th><th>Trabajo final/30</th><th>Coedición/20</th><th>Total</th><th>Esc.</th></tr></thead><tbody>${activos.map(filaDoc).join("")}</tbody></table>
  <p class="muted">El total es provisorio hasta que se carguen todas las notas. Escala sugerida: 1 (&lt;60) · 2 (60-69) · 3 (70-80) · 4 (81-90) · 5 (≥91). Las notas anteriores de laboratorios y mini proyectos se conservan como registro y no se suman a la nueva ponderación.</p></div>` : `<div class="card muted">Aún no hay estudiantes registrados.</div>`}`;
}
function bindDocente() {
  const filtrarMatriculas = () => { const q = $("#matBusca").value.trim().toLowerCase(), estado = $("#matFiltro").value; let visibles = 0; $$("#matFilas tr").forEach(tr => { tr.hidden = !tr.dataset.busca.includes(q) || (estado !== "todos" && tr.dataset.estado !== estado); if (!tr.hidden) visibles++; }); $("#matVacio").hidden = visibles > 0; };
  $("#matBusca")?.addEventListener("input", filtrarMatriculas);
  $("#matFiltro")?.addEventListener("change", filtrarMatriculas);
  const dialog = $("#matDialog"); let editando = null;
  $$("[data-mat-editar]").forEach(b => b.addEventListener("click", () => {
    editando = ALUMNOS.find(a => a.uid === b.dataset.matEditar); if (!editando) return;
    $("#matIdentidad").textContent = editando.perfil.email;
    $("#matCampos").innerHTML = camposPerfil(editando.perfil, true);
    dialog.showModal();
  }));
  $("#matCancelar")?.addEventListener("click", () => dialog.close());
  $("#matForm")?.addEventListener("submit", async e => {
    e.preventDefault(); if (!editando) return;
    const r = leerPerfil(); if (r.error) return aviso(r.error, "bad");
    const { cedula, ...campos } = r.p;
    const guardar = e.submitter || $("#matForm button[type=submit]"); guardar.disabled = true;
    try { await B.actualizarAlumno(editando.uid, campos); dialog.close(); aviso("Datos del estudiante actualizados ✔"); await render(); }
    catch (er) { aviso(msgError(er), "bad"); guardar.disabled = false; }
  });
  $$("[data-mat-estado]").forEach(b => b.addEventListener("click", async () => {
    const a = ALUMNOS.find(x => x.uid === b.dataset.matEstado); if (!a) return;
    const activa = a.perfil.matriculaActiva === false;
    if (!activa && !confirm(`¿Dar de baja la matrícula de ${nombreCompleto(a.perfil)} (${a.perfil.email})? La baja es reversible y conserva sus datos.`)) return;
    b.disabled = true;
    try { await B.cambiarEstadoMatricula(a.uid, activa); aviso(activa ? "Matrícula reactivada ✔" : "Matrícula dada de baja ✔"); await render(); }
    catch (er) { aviso(msgError(er), "bad"); b.disabled = false; }
  }));
  $("#dq")?.addEventListener("input", e => { const q = e.target.value.toLowerCase(); $$("tbody tr[data-q]").forEach(tr => tr.hidden = !tr.dataset.q.includes(q)); });
  const exportar = (csvId, xlsxId, nombre, obtener) => {
    $(csvId)?.addEventListener("click", () => { const t = obtener(); descargar(nombre + ".csv", csvPlanilla(t.encabezados, t.filas), "text/csv"); });
    $(xlsxId)?.addEventListener("click", () => { const t = obtener(); descargar(nombre + ".xlsx", xlsxPlanilla(t.encabezados, t.filas), XLSX_MIME); });
  };
  exportar("#csvRegistro", "#xlsxRegistro", "registro_usuarios", () => tablaRegistros(ALUMNOS));
  exportar("#csvRespuestas", "#xlsxRespuestas", "respuestas_quizzes", () => tablaQuizzes(ALUMNOS, INTENTOS));
  exportar("#csvAuto", "#xlsxAuto", "autoevaluaciones", () => tablaAutoevaluaciones(ALUMNOS, ACTS, D.rubricas));
  exportar("#csvS3", "#xlsxS3", "entregas_s3", () => tablaEntregasS3(ALUMNOS));
  exportar("#csvDefensa", "#xlsxDefensa", "defensas_finales", () => tablaDefensas(ALUMNOS));
  $("#segGuardar")?.addEventListener("click", async () => {
    const b = $("#segGuardar"), fechaFin = $("#segFin").value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaFin)) return aviso("Indicá una fecha final válida.", "bad");
    b.disabled = true;
    try { await B.guardarSeguimiento({ activo: $("#segActivo").checked, fechaFin }); aviso("Programación guardada ✔"); }
    catch (e) { aviso(msgError(e), "bad"); }
    b.disabled = false;
  });
  $("#segExcel")?.addEventListener("click", () => {
    const semana = semanaDe(), r = resumirParticipacion(ALUMNOS.filter(a => a.perfil.matriculaActiva !== false), INTENTOS, MENSAJES_DOC, semana);
    descargar(`participacion_${semana.inicio}.xlsx`, xlsxPlanilla(
      ["semana_inicio", "semana_fin", "apellidos", "nombres", "email", "quiz_intentos", "quiz_media_pct", "foro_temas", "foro_respuestas", "ultima_actividad"],
      r.map(x => [semana.inicio, semana.fin, x.perfil.apellidos, x.perfil.nombres, x.perfil.email, x.quizzes, x.mediaQuiz ?? "", x.temas, x.respuestas, x.ultimo])), XLSX_MIME);
  });
  $$("input[data-id]").forEach(inp => inp.addEventListener("input", () => {
    const u = inp.dataset.u, id = inp.dataset.id, g = actById(id), a = ALUMNOS.find(x => x.uid === u);
    if (inp.value === "") delete a.oficial[id]; else a.oficial[id] = Math.max(0, Math.min(g.pts, +inp.value));
    const c = calcular(a.progreso.quiz, a.oficial), tr = inp.closest("tr");
    tr.querySelector("[data-c=fo]").textContent = fmt(c.foros); tr.querySelector("[data-c=tf]").textContent = fmt(c.trabajoFinal); tr.querySelector("[data-c=co]").textContent = fmt(c.coedicion);
    tr.querySelector("[data-c=tt]").innerHTML = `<b>${fmt(c.total)}</b>`; tr.querySelector("[data-c=es]").innerHTML = `<b>${c.escala ?? "Pend."}</b>`;
    clearTimeout(timers[u]); timers[u] = setTimeout(() => B.guardarCalificaciones(u, a.oficial).then(() => aviso("Nota guardada ✔")).catch(e => aviso(msgError(e), "bad")), 700);
  }));
  const tablaNotas = () => {
    const qs = Object.keys(D.quizzes), head = ["apellidos", "nombres", "cedula", "fecha_nacimiento", "sexo", "departamento", "ciudad", "telefono", "email", "cohorte", "estado_matricula", "avance_%", ...qs.map(n => "quiz" + n + "_%"), "cuestionarios_25", ...GRADED.map(g => g.id), "foros_25", "trabajo_final_30", "coedicion_20", "total_100", "escala"];
    const rows = ALUMNOS.map(a => { const p = a.perfil, q = a.progreso.quiz || {}, c = calcular(q, a.oficial);
      return [p.apellidos, p.nombres, p.cedula, p.fechaNac, p.sexo, p.departamento, p.ciudad, p.telefono, p.email, p.cohorte, p.matriculaActiva === false ? "baja" : "activa", Math.round(progTotal({ done: a.progreso.done || {}, quiz: q }) * 100), ...qs.map(n => q[n]?.mejor ?? ""), fmt(c.cuestionarios, 2), ...GRADED.map(g => a.oficial[g.id] ?? ""), fmt(c.foros, 2), fmt(c.trabajoFinal, 2), fmt(c.coedicion, 2), fmt(c.total, 2), c.escala ?? ""]; });
    return { encabezados: head, filas: rows };
  };
  exportar("#csv", "#xlsxNotas", "calificaciones_curso", tablaNotas);
}

/* ---------- clases grabadas ---------- */
let CLASES = [], CL_FILTRO = "todas", CL_EDIT = null;
// Solo los enlaces directos de YouTube y Drive se pueden reproducir dentro del aula.
function parseVideo(u) {
  let x; try { x = new URL(String(u).trim()); } catch { return null; }
  if (x.protocol !== "https:") return null;
  const h = x.hostname.replace(/^www\./, "");
  let id = null;
  if (h === "youtu.be") id = x.pathname.slice(1);
  else if (h === "youtube.com" || h === "m.youtube.com" || h === "youtube-nocookie.com") id = x.searchParams.get("v") || (x.pathname.match(/^\/(?:embed|live|shorts)\/([\w-]{11})/) || [])[1];
  if (id && /^[\w-]{11}$/.test(id)) return { tipo: "yt", id, embed: t => `https://www.youtube-nocookie.com/embed/${id}?rel=0${t ? `&start=${t}&autoplay=1` : ""}` };
  if (h === "drive.google.com") { const m = x.pathname.match(/\/file\/d\/([\w-]+)/) || (x.searchParams.get("id") ? [0, x.searchParams.get("id")] : null); if (m) return { tipo: "drive", id: m[1], embed: () => `https://drive.google.com/file/d/${m[1]}/preview` }; }
  return { tipo: "ext", id: null, url: x.href };
}
const videoIntegrable = v => v?.tipo === "yt" || v?.tipo === "drive";
const hms = t => t.split(":").reverse().reduce((a, v, i) => a + (+v || 0) * 60 ** i, 0);
function capitulos(txt) { return String(txt || "").split("\n").map(l => l.trim().match(/^((?:\d{1,2}:)?\d{1,2}:\d{2})\s+(.+)$/)).filter(Boolean).map(m => ({ t: m[1], s: hms(m[1]), n: m[2] })); }
async function vClases() {
  let errorClases = "";
  try { CLASES = await B.listarClases(); } catch (e) { CLASES = []; errorClases = `<div class="card note">No se pudieron leer otras clases: ${esc(msgError(e))}</div>`; }
  // Una edición del docente en Firestore sustituye la ficha heredada con el mismo ID.
  CLASES = [...new Map([...(D.clases_moodle || []), ...CLASES].map(c => [c.id, c])).values()];
  CLASES = CLASES.filter(c => ES_DOC || c.visible !== false).sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
  const lista = CLASES.filter(c => CL_FILTRO === "todas" || String(c.sesion) === CL_FILTRO.slice(1));
  const chips = [["todas", "Todas"], ...D.sesiones.map(s => ["s" + s.n, "Sesión " + s.n])];
  const disponibles = CLASES.filter(c => videoIntegrable(parseVideo(c.url)));
  const vistas = disponibles.filter(c => S.done["rec_" + c.id]).length;
  const form = ES_DOC ? `<details class="card" id="clform" ${CL_EDIT ? "open" : ""}><summary><b>${CL_EDIT ? "✏️ Editar clase" : "➕ Cargar una clase grabada"}</b> <span class="muted">(solo docentes)</span></summary>
   <p class="muted">Pegá el enlace directo de Google Drive o YouTube. El video se reproducirá aquí. En Drive, concedé acceso de lectura a los estudiantes; ingresar al aula no concede permiso al archivo.</p>
   <form id="clf" class="form-grid">
    <div><label for="cl_t">Título</label><input id="cl_t" type="text" required maxlength="150" value="${esc(CL_EDIT?.titulo || "")}"></div>
    <div><label for="cl_u">Enlace del video (https)</label><input id="cl_u" type="url" required placeholder="https://drive.google.com/file/d/…/view  ·  https://youtu.be/…" value="${esc(videoIntegrable(parseVideo(CL_EDIT?.url)) ? CL_EDIT.url : "")}"></div>
    <div><label for="cl_s">Sesión</label><select id="cl_s">${D.sesiones.map(s => `<option value="${s.n}" ${+CL_EDIT?.sesion === s.n ? "selected" : ""}>${s.n}. ${esc(s.corto)}</option>`).join("")}</select></div>
    <div><label for="cl_f">Fecha de la clase</label><input id="cl_f" type="date" required value="${esc(CL_EDIT?.fecha || new Date().toISOString().slice(0, 10))}"></div>
    <div style="grid-column:1/-1"><label for="cl_n">Notas / resumen (opcional)</label><textarea id="cl_n" rows="2" maxlength="600">${esc(CL_EDIT?.notas || "")}</textarea></div>
    <div style="grid-column:1/-1"><label for="cl_c">Capítulos (opcional; uno por línea: <code>12:40 Color y daltonismo</code>)</label><textarea id="cl_c" rows="3" maxlength="1500">${esc(CL_EDIT?.capitulos || "")}</textarea></div>
    <label class="chk" style="grid-column:1/-1;margin-top:0"><input id="cl_v" type="checkbox" ${CL_EDIT && CL_EDIT.visible === false ? "" : "checked"}> Visible para los estudiantes</label>
    <div style="grid-column:1/-1" class="row"><button class="btn" type="submit">${CL_EDIT ? "Guardar cambios" : "Publicar clase"}</button>${CL_EDIT ? '<button class="btn sm" type="button" id="cl_x">Cancelar</button>' : ""}</div>
   </form></details>` : "";
  const card = c => { const v = parseVideo(c.url), integrable = videoIntegrable(v), caps = capitulos(c.capitulos), visto = !!S.done["rec_" + c.id], base = (D.clases_moodle || []).some(x => x.id === c.id);
    const player = integrable
      ? `<div class="vbox" id="cb_${esc(c.id)}"><button class="vthumb ${v.tipo === "drive" ? "pl" : ""}" data-cplay="${esc(c.id)}" aria-label="Reproducir: ${esc(c.titulo)}" ${v.tipo === "yt" ? `style="background-image:url(https://i.ytimg.com/vi/${v.id}/hqdefault.jpg)"` : ""}><span>▶ Reproducir aquí</span></button></div>`
      : `<div class="vbox" style="display:grid;place-items:center;padding:1.25rem;text-align:center"><span style="color:#e6f1ff">Grabación pendiente de enlace directo${ES_DOC ? ". Usá Editar para agregarlo." : "."}</span></div>`;
    return `<div class="vcard">${player}<div class="vinfo"><div class="row" style="justify-content:space-between"><span class="tag">Sesión ${esc(c.sesion)} · ${esc(c.fecha)}</span>${!integrable ? '<span class="tag warn">Pendiente</span>' : ""}${c.visible === false ? '<span class="tag warn">Oculta</span>' : ""}</div>
     <b>${esc(c.titulo)}</b>${c.notas ? `<div class="muted">${esc(c.notas)}</div>` : ""}${v?.tipo === "drive" ? '<div class="muted">Usá tu cuenta de Google con acceso institucional FACET para reproducirla.</div>' : ""}
     ${caps.length ? `<div class="chips">${caps.map(k => v?.tipo === "yt" ? `<a href="#" data-cseek="${esc(c.id)}" data-s="${k.s}">${esc(k.t)} ${esc(k.n)}</a>` : `<span class="chip" style="font-size:.75rem">${esc(k.t)} ${esc(k.n)}</span>`).join("")}</div>` : ""}
     <div class="row" style="margin-top:.5rem;justify-content:space-between">${integrable ? `<label class="chk2"><input type="checkbox" data-cvis="${esc(c.id)}" ${visto ? "checked" : ""}> Ya la vi</label>` : "<span></span>"}
     <span><a class="btn sm" href="#/sesion/${esc(c.sesion)}">Ir a la sesión</a>${ES_DOC ? ` <button class="btn sm" data-cedit="${esc(c.id)}">Editar</button> <button class="btn sm" data-chide="${esc(c.id)}">${c.visible === false ? "Mostrar" : "Ocultar"}</button>${base ? "" : ` <button class="btn sm" data-cdel="${esc(c.id)}">🗑 Eliminar</button>`}` : ""}</span></div></div></div>`; };
  return `<h1>🎥 Clases grabadas</h1><p class="sub">Si faltaste o querés repasar, reproducí la clase aquí y marcá <i>Ya la vi</i>. ${disponibles.length ? `Viste <b>${vistas}</b> de <b>${disponibles.length}</b> disponibles.` : ""}</p>${demoBanner()}
  ${form}${errorClases}<div class="chips2" style="margin:.8rem 0">${chips.map(([k, t]) => `<a class="chip ${CL_FILTRO === k ? "on" : ""}" href="#/clases/${k}">${t}</a>`).join("")}</div>
  ${lista.length ? `<div class="vgrid">${lista.map(card).join("")}</div>` : `<div class="card muted">Todavía no hay clases grabadas${CL_FILTRO !== "todas" ? " para esta sesión" : ""}.${ES_DOC ? " Cargá la primera con el formulario de arriba." : " El docente las publicará acá."}</div>`}
  <p class="muted">Las grabaciones son material del curso: no las descargues ni compartas fuera del grupo.</p>`;
}
function bindClases() {
  const por = id => CLASES.find(c => c.id === id);
  const play = (id, t) => { const c = por(id), v = c && parseVideo(c.url); if (!videoIntegrable(v)) return;
    $("#cb_" + id).innerHTML = `<iframe src="${v.embed(t)}" title="${esc(c.titulo)}" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`; };
  $$("[data-cplay]").forEach(b => b.addEventListener("click", () => play(b.dataset.cplay)));
  $$("[data-cseek]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); play(a.dataset.cseek, a.dataset.s); }));
  $$("[data-cvis]").forEach(c => c.addEventListener("change", () => { const k = "rec_" + c.dataset.cvis; if (c.checked) S.done[k] = true; else delete S.done[k]; persist(); }));
  $$("[data-cedit]").forEach(b => b.addEventListener("click", () => { CL_EDIT = por(b.dataset.cedit); render().then(() => $("#clform")?.scrollIntoView()); }));
  $$("[data-chide]").forEach(b => b.addEventListener("click", async () => { const c = por(b.dataset.chide); try { await B.guardarClase({ ...c, visible: c.visible === false }); aviso("Listo ✔"); render(); } catch (e) { aviso(msgError(e), "bad"); } }));
  $$("[data-cdel]").forEach(b => b.addEventListener("click", async () => { const c = por(b.dataset.cdel);
    if (!confirm(`¿Eliminar la clase «${c?.titulo || ""}»?\n\nSe borra del aula (el video en Drive/YouTube no se toca). Esta acción no se puede deshacer.`)) return;
    try { await B.eliminarClase(b.dataset.cdel); aviso("Clase eliminada"); render(); } catch (e) { aviso(msgError(e), "bad"); } }));
  $("#cl_x")?.addEventListener("click", () => { CL_EDIT = null; render(); });
  $("#clf")?.addEventListener("submit", async e => { e.preventDefault();
    const url = $("#cl_u").value.trim(), v = parseVideo(url); if (!videoIntegrable(v)) return aviso("Usá un enlace directo de Drive o YouTube para reproducirlo aquí.", "bad");
    const c = { id: CL_EDIT?.id || "c" + Date.now().toString(36), titulo: $("#cl_t").value.trim(), url, sesion: +$("#cl_s").value, fecha: $("#cl_f").value, notas: $("#cl_n").value.trim(), capitulos: $("#cl_c").value.trim(), visible: $("#cl_v").checked };
    try { await B.guardarClase(c); aviso(CL_EDIT ? "Clase actualizada ✔" : "Clase publicada ✔"); CL_EDIT = null; render(); } catch (er) { aviso(msgError(er), "bad"); } });
}

/* ---------- El tutor ---------- */
function vTutor() {
  const T = D.tutor, ini = T.nombre.split(" ").filter((_, i) => i === 0 || i === 2).map(x => x[0]).join("");
  const fila = ([a, b, c]) => `<div class="tl"><div class="tl-y">${esc(a)}</div><div><b>${esc(b)}</b>${c ? `<div class="mut">${esc(c)}</div>` : ""}</div></div>`;
  const links = (T.links || []).map(l => `<a class="chip" target="_blank" rel="noopener" href="${esc(l.u)}">${esc(l.t)}</a>`).join("");
  return `<h1>👤 El tutor</h1>
  <div class="card"><div class="row" style="gap:1rem;align-items:center"><div class="logo" style="width:64px;height:64px;font-size:1.5rem;flex:none">${esc(ini)}</div>
   <div><h2 style="margin:0">${esc(T.nombre)}</h2><div class="mut">${esc(T.rol)}</div></div></div>
   <p>${esc(T.resumen)}</p>
   <div class="chips2">${T.areas.map(a => `<span class="chip">${esc(a)}</span>`).join("")}</div>
   <p style="margin:.8rem 0 0">${links ? `<b>Perfiles y producción:</b> <span class="chips2" style="display:inline-flex">${links}</span>` : '<span class="mut"></span>'}</p>
   <p class="mut" style="margin:.5rem 0 0">Citar como: ${esc(T.cita)} · Idiomas: ${esc(T.idiomas)}${C.contacto_docente ? ` · Contacto: <a href="mailto:${esc(C.contacto_docente)}">${esc(C.contacto_docente)}</a>` : ""}</p></div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(340px,1fr))">
   <div class="card" style="margin:0"><h3>🎓 Formación</h3>${T.formacion.map(fila).join("")}</div>
   <div class="card" style="margin:0"><h3>💼 Experiencia</h3>${T.experiencia.map(fila).join("")}</div></div>
  <div class="card"><h3>📄 Producción</h3>${T.produccion.map(([k, t, u]) => `<div class="tl"><div class="tl-y"><span class="tag ok">${esc(k)}</span></div><div>${esc(t)}${u ? ` <a target="_blank" rel="noopener" href="${esc(u)}">Ver ↗</a>` : ""}</div></div>`).join("")}</div>
  <div class="card"><h3>✍️ Divulgación en LinkedIn</h3><p class="muted">Artículos sobre R, Python, datos abiertos y enseñanza de la estadística: varios sirven como lectura complementaria del curso.</p>${(T.divulgacion || []).map(([f, t, u]) => `<div class="tl"><div class="tl-y">${esc(f)}</div><div><a target="_blank" rel="noopener" href="${esc(u)}">${esc(t)}</a></div></div>`).join("")}</div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(340px,1fr))">
   <div class="card" style="margin:0"><h3>🏅 Reconocimientos</h3><ul>${T.premios.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>
   <div class="card" style="margin:0"><h3>🧭 Tutorías</h3><ul>${T.docencia_inv.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div></div>`;
}

/* ---------- datos abiertos reales ---------- */
let DA_FILTRO = "todas";
const ESTADO_CLS = { verificado: "ok", documentado: "ok", verificar: "warn", incierto: "bad" };
function vDatos() {
  const A = D.abiertos, fs = A.fuentes.filter(f => DA_FILTRO === "todas" || (DA_FILTRO === "personales" ? f.sensible : DA_FILTRO.startsWith("s") ? f.sesiones.includes(+DA_FILTRO.slice(1)) : f.estado === DA_FILTRO));
  const chips = [["todas", "Todas"], ["verificado", "🟢 Verificadas"], ["documentado", "✅ Documentadas"], ["verificar", "🔎 Verificar"], ["incierto", "⚠️ Inciertas"], ["personales", "🔒 Datos personales"], ...D.sesiones.map(s => ["s" + s.n, "Sesión " + s.n])];
  const prac = id => A.practicas.find(p => p.id === id);
  return `<h1>🗺️ Datos abiertos reales</h1><p class="sub">Las prácticas usan datos reales de Paraguay y fuentes globales: compras públicas, encuestas de hogares, nómina estatal, imágenes satelitales, comercio exterior…</p>
  <div class="card note"><b>Leé esto primero.</b> Solo la <b>EPHC (INE)</b> y la <b>recaudación de la DNIT</b> están 🟢 <b>verificadas</b>: se descargaron e inspeccionaron archivos reales. El resto se armó con búsquedas y <b>no se pudo abrir ni inspeccionar filas</b>. Cada fuente tiene un <b>estado</b>; los nombres de columnas se toman del <b>diccionario oficial</b> (o se detectan automáticamente). Todas las prácticas funcionan <b>sin conexión con datos sintéticos rotulados</b> y pasan a datos reales al pegar la URL.
   El docente debe correr antes <a target="_blank" rel="noopener" href="${esc(prac("pr00_verificar_fuentes").colab)}">pr00 · Verificar fuentes</a> en Colab.</div>
  <div class="chips2" style="margin:.8rem 0">${chips.map(([k, t]) => `<a class="chip ${DA_FILTRO === k ? "on" : ""}" href="#/datos/${k}">${t}</a>`).join("")}</div>
  <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(340px,1fr))">${fs.map(f => { const pr = prac(f.practica), ic = A.estados[f.estado];
   return `<div class="card" style="margin:0"><div class="row" style="justify-content:space-between"><span class="tag ${ESTADO_CLS[f.estado]}">${ic[0]} ${ic[1]}</span>${f.sensible ? '<span class="tag bad">🔒 datos personales</span>' : ""}</div>
    <h3 style="margin:.5rem 0 .1rem">${esc(f.nombre)}</h3><div class="muted">${esc(f.inst)}</div>
    <p style="margin:.5rem 0">${esc(f.contiene)}</p>
    <div class="muted" style="font-size:.82rem">${esc(f.tipo)} · ${esc(f.formato)}</div>
    <details style="margin:.5rem 0"><summary>Ideas y cuidados</summary><ul style="margin:.3rem 0;padding-left:1.1rem">${f.ideas.map(i => `<li>${esc(i)}</li>`).join("")}</ul><p class="muted" style="margin:.3rem 0 0">⚠ ${esc(f.aviso)}</p></details>
    <div class="row"><a target="_blank" rel="noopener" href="${esc(f.url)}">Portal ↗</a><a target="_blank" rel="noopener" href="${esc(f.doc)}">Documentación ↗</a></div>
    <div class="row" style="margin-top:.5rem"><span class="tag">Sesiones ${f.sesiones.join(", ")}</span>${pr ? `<a class="btn sec sm" target="_blank" rel="noopener" href="${esc(pr.colab)}">🐍 ${esc(f.titulo_practica.length > 30 ? "Práctica en Colab" : f.titulo_practica)}</a>${pr.rmd ? `<a class="btn sec sm" target="_blank" rel="noopener" href="${esc(pr.rmd)}">📊 R → RPubs</a>` : ""}` : ""}</div></div>`; }).join("")}</div>
  <h2>Ruta de prácticas por sesión</h2><div class="card tw"><table><thead><tr><th>Sesión</th><th>Práctica</th><th>Qué se aprende</th><th>Abrir</th></tr></thead><tbody>${A.practicas.map(p => `<tr><td>${p.sesiones.join(", ")}</td><td><b>${esc(p.nombre)}</b>${p.rol === "docente" ? ' <span class="tag warn">docente</span>' : ""}</td><td>${esc(p.desc)}</td><td><a target="_blank" rel="noopener" href="${esc(p.colab)}">🐍 Colab</a>${p.rmd ? ` · <a target="_blank" rel="noopener" href="${esc(p.rmd)}">📊 R</a>` : ""}</td></tr>`).join("")}</tbody></table></div>
  <h2>Reglas de oro con datos reales</h2><div class="card"><ol style="margin:0;padding-left:1.2rem">
   <li><b>Citá</b> la fuente, la URL y la <b>fecha de descarga</b>; completá la <i>ficha del dataset</i> (práctica 1).</li>
   <li><b>Oficial no es sinónimo de limpio:</b> perfilá, buscá nulos, duplicados y cambios de definición.</li>
   <li><b>Datos personales:</b> solo agregados; descartá nombres y documentos al cargar; suprimí grupos pequeños. <b>Lo que publicás en RPubs es público.</b></li>
   <li><b>Encuestas:</b> usá el factor de expansión. <b>Mapas:</b> tasas o densidades, no conteos.</li>
   <li><b>Licencias:</b> verificá las condiciones de uso de cada fuente.</li>
   <li>Si una fuente cae o cambia, el código usa datos <b>sintéticos</b> rotulados: nunca los presentes como reales.</li></ol>
   <p class="muted" style="margin:.6rem 0 0">Guía completa y lista de verificación del docente: <a target="_blank" rel="noopener" href="../docs/datos_abiertos_reales.html">datos_abiertos_reales</a>.</p></div>`;
}

/* ---------- calendario y agenda ---------- */
const TIPO_EV = { clase: ["🎓", "Clase", "#0072B2"], tutoria: ["💬", "Tutoría", "#009E73"], actividad: ["📋", "Actividad", "#D55E00"], foro: ["💬", "Foro", "#009E73"], entrega: ["📤", "Entrega", "#D55E00"], evaluacion: ["📝", "Evaluación", "#CC79A7"], otro: ["📌", "Otro", "#8C8C8C"] };
let AGENDA = null, AGENDA_ERR = "", calMes = new Date(), calFiltro = "todos", calEjemplo = false;
const agendaUrl = () => C.agenda?.endpoint || "";
function agendaEjemplo() {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0); const d = n => { const x = new Date(hoy); x.setDate(x.getDate() + n); return x; };
  const f = x => x.toISOString().slice(0, 10), iso = (x, h) => `${f(x)}T${h}:00-03:00`, mk = (id, tipo, titulo, n, a, b, extra = {}) => ({ id, tipo, titulo, fecha: f(d(n)), inicio: a, fin: b, inicio_iso: iso(d(n), a), fin_iso: iso(d(n), b), sesion: null, descripcion: "", asistencia: false, mini: false, ...extra });
  return { eventos: [mk("ej1", "clase", "Sesión 1 · Principios y percepción", 2, "19:00", "21:00", { sesion: 1, asistencia: true, mini: true }), mk("ej2", "tutoria", "Tutoría virtual · Dudas de la sesión 1", 5, "18:00", "19:00", { asistencia: true }),
    mk("ej3", "entrega", "Entrega de actividades · Sesión 1", 9, "23:00", "23:59", { sesion: 1, descripcion: "Publicar en RPubs/Colab y pegar el enlace en el aula" }), mk("ej4", "clase", "Sesión 2 · Elección de gráficos", 9, "19:00", "21:00", { sesion: 2, asistencia: true, mini: true })] };
}
async function cargarAgenda(forzar) {
  if (AGENDA && !forzar) return;
  const ep = agendaUrl(); AGENDA_ERR = "";
  const base = () => ({ eventos: [...(D.agenda_base?.eventos || [])].sort((a, b) => a.inicio_iso.localeCompare(b.inicio_iso)), estatica: true });
  if (!ep) { AGENDA = base(); return; }
  try {
    const r = await fetch(ep + (ep.includes("?") ? "&" : "?") + "action=agenda"); if (!r.ok) throw new Error("agenda");
    const remota = await r.json(); if (!Array.isArray(remota.eventos)) throw new Error("agenda");
    const unidos = new Map(base().eventos.map(e => [e.id, e]));
    remota.eventos.forEach(e => { if (e?.id && e?.inicio_iso && e?.fin_iso) { const anterior = unidos.get(e.id) || {}; unidos.set(e.id, { ...anterior, ...e, enlace: e.enlace || anterior.enlace || "" }); } });
    AGENDA = { eventos: [...unidos.values()].sort((a, b) => a.inicio_iso.localeCompare(b.inicio_iso)), estatica: remota.eventos.length === 0 };
  }
  catch (e) { AGENDA = base(); AGENDA_ERR = "No se pudo leer la agenda del servidor; se muestra el calendario base de clases."; }
}
const enlaceEvento = e => { try { const u = new URL(e?.enlace || ""); return u.protocol === "https:" ? u.href : ""; } catch { return ""; } };
const destinoEvento = e => { const url = enlaceEvento(e); if (!url) return `#/calendario/${encodeURIComponent(e.id)}`; const u = new URL(url); return u.hash && (u.origin === location.origin && u.pathname === location.pathname || u.hostname === "diegomezapy.github.io" && u.pathname === "/curso_visualiza_datos_UNC/aula/index.html") ? u.hash : url; };
const attrsEvento = e => { const href = destinoEvento(e); return `href="${esc(href)}"${href.startsWith("https://") ? ' target="_blank" rel="noopener"' : ""}`; };
const horarioEvento = e => e.todo_el_dia ? "Disponible desde esta fecha" : `${e.inicio}–${e.fin}`;
const evFecha = e => new Date(e.inicio_iso), pad2 = n => String(n).padStart(2, "0");
const hoyZ = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Asuncion" });
const fmtF = e => new Date(e.inicio_iso).toLocaleDateString("es-PY", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Asuncion" });
function ics(evs) {
  const z = d => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d+Z/, "Z"), esc2 = t => String(t || "").replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Visualizacion de Datos UNC//Aula//ES", "CALSCALE:GREGORIAN"].concat(evs.flatMap(e => ["BEGIN:VEVENT", `UID:${e.id}@aula-vd-unc`, `DTSTAMP:${z(new Date())}`,
    ...(e.todo_el_dia ? [`DTSTART;VALUE=DATE:${e.fecha.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${e.fin_iso.slice(0, 10).replace(/-/g, "")}`] : [`DTSTART:${z(e.inicio_iso)}`, `DTEND:${z(e.fin_iso)}`]),
    `SUMMARY:${esc2((TIPO_EV[e.tipo] || TIPO_EV.otro)[0] + " " + e.titulo)}`, `DESCRIPTION:${esc2(e.descripcion || "")}`, ...(enlaceEvento(e) ? [`URL:${enlaceEvento(e)}`] : []), "END:VEVENT"])).concat("END:VCALENDAR").join("\r\n");
}
function vCalendario() {
  const A = calEjemplo ? agendaEjemplo() : AGENDA, evs = (A?.eventos || []).filter(e => calFiltro === "todos" || e.tipo === calFiltro);
  const y = calMes.getFullYear(), m = calMes.getMonth(), primero = new Date(y, m, 1), nDias = new Date(y, m + 1, 0).getDate(), off = (primero.getDay() + 6) % 7;
  const porDia = {}; evs.forEach(e => { (porDia[e.fecha] = porDia[e.fecha] || []).push(e); });
  const celdas = []; for (let i = 0; i < off; i++) celdas.push('<div class="cd off"></div>');
  for (let d = 1; d <= nDias; d++) { const k = `${y}-${pad2(m + 1)}-${pad2(d)}`, lista = porDia[k] || [];
    celdas.push(`<div class="cd ${k === hoyZ() ? "hoy" : ""}"><div class="dn">${d}</div>${lista.map(e => `<a ${attrsEvento(e)} class="ev" style="--c:${(TIPO_EV[e.tipo] || TIPO_EV.otro)[2]}" aria-label="Abrir ${esc(e.titulo)} · ${esc(fmtF(e))} · ${esc(horarioEvento(e))}" title="Abrir ${esc(e.titulo)} · ${esc(horarioEvento(e))}">${(TIPO_EV[e.tipo] || TIPO_EV.otro)[0]} <span>${e.todo_el_dia ? "" : esc(e.inicio) + " "}${esc(e.titulo)}</span></a>`).join("")}</div>`); }
  const proximos = (A?.eventos || []).filter(e => new Date(e.fin_iso) >= new Date()).filter(e => calFiltro === "todos" || e.tipo === calFiltro).slice(0, 8);
  const mesEventos = evs.filter(e => e.fecha?.startsWith(`${y}-${pad2(m + 1)}`));
  const mes0 = primero.toLocaleDateString("es-PY", { month: "long", year: "numeric" }).replace(" de ", " "), mes = mes0.charAt(0).toUpperCase() + mes0.slice(1);
  return `<h1>📅 Calendario del curso</h1><p class="sub">Clases y actividades con fecha confirmada. Tocá cada evento para abrir el lugar de participación. Horario de Paraguay (UTC−3).</p>
  ${calEjemplo ? '<div class="card note"><b>Ejemplo.</b> Esta agenda es ilustrativa. La agenda real aparecerá aquí cuando el docente la publique.</div>' : ""}
  ${AGENDA_ERR ? `<div class="card note">${esc(AGENDA_ERR)}</div>` : ""}
  ${AGENDA?.estatica && !calEjemplo ? `<div class="card note"><b>Calendario del curso.</b> Clases virtuales los viernes de 18:00 a 22:00 y los sábados de 08:00 a 12:00. Se muestran las aperturas confirmadas; las tareas y los quizzes sin plazo fijado no aparecen como vencimientos.</div>` : ""}
  ${!agendaUrl() && !calEjemplo && !AGENDA?.eventos?.length ? `<div class="card note"><b>La agenda todavía no está publicada.</b> El docente la carga en la hoja de cálculo del curso (pestaña <i>Agenda</i>) y se muestra aquí automáticamente. <button class="btn sec" id="ejCal" style="margin-left:.5rem">Ver un ejemplo</button></div>` : ""}
  <div class="row" style="margin:.6rem 0"><button class="btn sec" id="cPrev" aria-label="Mes anterior">←</button><b style="min-width:11rem;text-align:center">${esc(mes)}</b><button class="btn sec" id="cNext" aria-label="Mes siguiente">→</button>
   <select id="cFil" aria-label="Filtrar por tipo" style="width:auto"><option value="todos">Todos los tipos</option>${Object.entries(TIPO_EV).map(([k, v]) => `<option value="${k}" ${calFiltro === k ? "selected" : ""}>${v[0]} ${v[1]}</option>`).join("")}</select>
   <button class="btn sec" id="cRef">↻ Actualizar</button><button class="btn sec" id="cIcs" ${evs.length ? "" : "disabled"}>⬇ Agregar a mi calendario (.ics)</button></div>
  <div class="cal"><div class="ch">Lun</div><div class="ch">Mar</div><div class="ch">Mié</div><div class="ch">Jue</div><div class="ch">Vie</div><div class="ch">Sáb</div><div class="ch">Dom</div>${celdas.join("")}</div>
  <div class="cal-lista-movil"><h2>Actividades de ${esc(mes)}</h2>${mesEventos.length ? `<ul class="res">${mesEventos.map(e => `<li><span class="ico">${(TIPO_EV[e.tipo] || TIPO_EV.otro)[0]}</span><span><a ${attrsEvento(e)}><b>${esc(e.titulo)}</b></a><br><span class="muted">${esc(fmtF(e))} · ${esc(horarioEvento(e))}</span></span></li>`).join("")}</ul>` : '<p class="muted">No hay actividades confirmadas este mes.</p>'}</div>
  <div class="leg">${Object.values(TIPO_EV).map(v => `<span style="--c:${v[2]}">${v[0]} ${v[1]}</span>`).join("")}</div>
  <h2>Próximos eventos</h2>${proximos.length ? `<div class="card"><ul class="res">${proximos.map(e => { const t = TIPO_EV[e.tipo] || TIPO_EV.otro;
    return `<li><span class="ico">${t[0]}</span><span><a ${attrsEvento(e)}><b>${esc(e.titulo)}</b></a><br><span class="muted">${esc(fmtF(e))} · ${esc(horarioEvento(e))}</span>${e.asistencia ? ' <span class="tag">asistencia</span>' : ""}${e.mini ? ' <span class="tag">mini-evaluación sin nota</span>' : ""} · <a href="#/calendario/${encodeURIComponent(e.id)}">Detalles</a></span></li>`; }).join("")}</ul></div>` : '<div class="card muted">No hay eventos próximos.</div>'}
  <div class="card"><b>¿Cómo funcionan la asistencia y la mini-evaluación?</b><ul style="margin:.4rem 0 0;padding-left:1.2rem">
   <li>📍 <b>Asistencia:</b> a la hora de cada clase o tutoría con registro recibís un <b>correo con tu enlace personal</b>. El formulario solo funciona durante el horario del evento (con 15 min de tolerancia).</li>
   <li>📝 <b>Mini-evaluación:</b> al terminar cada clase recibís otro correo con 3 preguntas sobre lo visto. <b>No suma puntos</b> para la certificación.</li>
   <li>Revisá tu bandeja de entrada y la carpeta de spam; los correos salen del sistema del curso.</li></ul></div>`;
}
function vEvento(id) {
  const A = calEjemplo ? agendaEjemplo() : AGENDA, e = (A?.eventos || []).find(x => x.id === id), t = e && (TIPO_EV[e.tipo] || TIPO_EV.otro);
  if (!e) return `<a href="#/calendario">← Calendario</a><h1>Evento no encontrado</h1>`;
  const sesion = Number(e.sesion), tieneSesion = Number.isInteger(sesion) && sesion >= 1 && sesion <= 8;
  return `<a href="#/calendario">← Calendario</a><h1>${t[0]} ${esc(e.titulo)}</h1><p class="sub">${esc(fmtF(e))} · ${esc(horarioEvento(e))}${e.todo_el_dia ? "" : " (hora de Paraguay)"}</p>
  <div class="card">${e.descripcion ? `<p style="margin-top:0">${esc(e.descripcion)}</p>` : ""}
   <div class="row"><span class="tag">${t[1]}</span>${tieneSesion ? `<a href="#/sesion/${sesion}">Ir al módulo ${sesion}</a>` : ""}${enlaceEvento(e) ? `<a class="btn" ${attrsEvento(e)}>${esc(e.accion || "Abrir actividad")}</a>` : ""}${e.id === "apertura-s3" ? '<a href="#/foro/prensa">Participar en el foro</a>' : ""}${e.id === "foro-prensa-s3" ? '<a href="#/sesion/3">Entregar el trabajo en el aula Git</a>' : ""}
   <button class="btn sec" id="evIcs">⬇ Agregar a mi calendario</button></div>
   ${e.asistencia ? '<p class="muted" style="margin:.8rem 0 0">📍 Recibirás por correo, a la hora de inicio, el enlace personal para registrar tu asistencia (solo funciona durante el horario).</p>' : ""}
   ${e.mini ? '<p class="muted" style="margin:.4rem 0 0">📝 Al terminar recibirás una mini-evaluación de 3 preguntas. No suma puntos.</p>' : ""}
   ${!enlaceEvento(e) && (e.tipo === "clase" || e.tipo === "tutoria") ? '<p class="muted" style="margin:.4rem 0 0">El enlace de la sesión llega en el correo de asistencia.</p>' : ""}</div>`;
}
function bindCalendario(id) {
  $("#cPrev")?.addEventListener("click", () => { calMes = new Date(calMes.getFullYear(), calMes.getMonth() - 1, 1); render(); });
  $("#cNext")?.addEventListener("click", () => { calMes = new Date(calMes.getFullYear(), calMes.getMonth() + 1, 1); render(); });
  $("#cFil")?.addEventListener("change", e => { calFiltro = e.target.value; render(); });
  $("#cRef")?.addEventListener("click", async () => { await cargarAgenda(true); render(); });
  $("#ejCal")?.addEventListener("click", () => { calEjemplo = true; calMes = new Date(); render(); });
  $("#cIcs")?.addEventListener("click", () => descargar("calendario_visualizacion_datos.ics", ics((calEjemplo ? agendaEjemplo() : AGENDA).eventos), "text/calendar"));
  $("#evIcs")?.addEventListener("click", () => descargar(`evento_${id}.ics`, ics([(calEjemplo ? agendaEjemplo() : AGENDA).eventos.find(x => x.id === id)]), "text/calendar"));
}

/* ---------- sesión y router ---------- */
function vInicioInvitado() {
  return `${heroHtml(null, "")}
  <div class="card note"><b>Estás viendo el curso como invitado.</b> Podés recorrer los módulos, las presentaciones, los videos, las lecturas y los recursos. Para responder quizzes, entregar actividades, completar formularios o ver calificaciones necesitás una cuenta. <span class="row" style="margin-top:.5rem"><a class="btn sm" href="#/acceso">Ingresar</a><a class="btn sm sec" href="#/registro">Crear cuenta</a></span></div>
  ${bloqueTrabajoPractico("invitado")}
  ${bloqueDNCP()}
  <div class="card foro-promo"><div><span class="tag">Ocho unidades · ocho debates</span><h2>💬 Foros de discusión</h2><p>Explorá los desafíos de cada unidad; ingresá con tu cuenta para publicar y responder.</p></div><a class="btn" href="#/foros">Ver los foros →</a></div>
  ${proximosHtml()}
  <h2>Módulos</h2><div class="grid">${D.sesiones.map(s => `<a class="card link" href="#/sesion/${s.n}"><span class="tag">${s.unidad} · Sesión ${s.n}</span><h3 style="margin-top:.5rem">${esc(s.titulo)}</h3><span class="muted">${esc(s.resumen)}${C.fechas?.[s.n] ? " · " + esc(C.fechas[s.n]) : ""}</span></a>`).join("")}${[[9,"R"],[10,"Python"]].map(([numero,lenguaje]) => `<a class="card link" href="#/practica/${lenguaje.toLowerCase()}"><span class="tag">Módulo ${numero} · Taller</span><h3>Prácticas guiadas de ${lenguaje}</h3><span class="muted">12 pasos desde datos hasta visualizaciones. Ingresá con tu cuenta para practicar.</span></a>`).join("")}</div>`;
}
function vPractica(n) {
  const lenguaje = n === 9 ? "R" : "Python", progreso = codigoProgreso(S.codigo, n);
  return `<span class="tag">Módulo ${n} · Taller abierto a docentes y estudiantes</span><h1>Prácticas guiadas de ${lenguaje}</h1>
    <p class="sub">Cuatro bloques y 12 pasos: datos manuales, simulados e importados; construcción de figuras por capas; regresión, series de tiempo, mapas de calor territoriales y escalas Likert.</p>
    <div class="card"><p><b>Avance:</b> ${progreso.done}/${progreso.items} pasos. Cada paso tiene una consigna, código editable, consola, gráfico, pistas y una solución completa que podés ejecutar. Podés repetirlo y volver a tus respuestas durante esta sesión.</p>
    <p class="muted">Las bases de los talleres son sintéticas. El mapa de calor territorial compara categorías en una cuadrícula; no muestra límites geográficos. En R, el bloque de capas usa ggplot2 y la primera ejecución descarga el paquete.</p></div>
    ${codigoHtml(n, S.codigo, USER?.uid)}`;
}
function bindPractica(n) { enlazarCodigo(n, S.codigo, () => { persist(); if (USER) navHtml(location.hash.replace(/^#/, "")); }, USER?.uid); }
function vForoInvitado(n) {
  const f = foroInfo(n); if (!f) return vForos();
  return `<a href="#/foros">← Todos los foros</a> · <a href="#/sesion/${n}">Unidad ${n}</a><h1>💬 ${esc(f.titulo)}</h1><div class="card foro-promo"><div><p>Podés revisar el desafío y sus recursos. Para leer los mensajes y participar necesitás una cuenta verificada del aula Git.</p></div><button type="button" class="btn" id="foroLogin">Ingresar al foro →</button></div>${n === 3 ? `<h2>Publicaciones para analizar</h2>${imagenesPrensaHtml()}` : ""}${guiaForoHtml(f)}`;
}
function vSoloRegistrados() { return `<h1>Solo para estudiantes registrados</h1><div class="card">Esta sección (quizzes, clases grabadas, calificaciones, perfil y formularios) requiere una cuenta. <span class="row" style="margin-top:.6rem"><a class="btn" href="#/acceso">Ingresar</a><a class="btn sec" href="#/registro">Crear cuenta</a><a class="btn sec" href="#/">Volver al inicio</a></span></div>`; }
/* En modo invitado se ocultan los controles que guardan datos o abren formularios (la vista queda de solo lectura). */
function modoInvitado(main) {
  const ocultar = x => x && x.setAttribute("data-inv", "1");
  $$(".act input[type=checkbox], label.chk2, [data-solo-reg], input[data-enl], .act details, .act a.btn", main).forEach(x => ocultar(x.matches("input[data-enl]") ? x.closest("div") : x));
  $$('a[href^="#/quiz/"]', main).forEach(a => { const sp = document.createElement("span"); sp.className = "muted"; sp.textContent = "🔒 Ingresá para responder"; a.replaceWith(sp); });
  $$("form", main).forEach(ocultar);
}
/* ---------- versión abierta ---------- */
/* Visitante local: existe solo en el navegador (modo demo). No hay cuentas reales ni envío de datos. */
async function entrarVisitante() {
  const EM = "visitante@aula-abierta.local", PW = "visitante-aula-abierta-1";
  let u; try { u = await B.ingresar(EM, PW); } catch { u = await B.registrar(EM, PW); }
  if (!(await B.cargarPerfil(u.uid))) await B.guardarPerfil(u.uid, { nombres: "Visitante", apellidos: "", cedula: "0000000", email: EM, avisosSemanales: false, matriculaActiva: true, consentimiento: { fecha: new Date().toISOString(), version: "abierta" } }, true);
  return u;
}
function vNoPublico() { return `<h1>No disponible en la versión abierta</h1><div class="card">Esta sección (cuentas, foros, calificaciones y gestión del curso) existe solo en el aula con matrícula. <a href="#/">Volver al inicio</a></div>`; }
function vInicioPublico() {
  return `${heroHtml(null, "")}
  <div class="card note"><b>Versión abierta del curso.</b> Recorré los módulos, mirá las presentaciones, ejecutá el código y probá los quizzes. Tu avance se guarda solo en este navegador: no hay cuentas ni se recopilan datos personales.</div>
  <h2>Módulos</h2><div class="grid">${D.sesiones.map(s => `<a class="card link" href="#/sesion/${s.n}"><span class="tag">${s.unidad} · Sesión ${s.n}</span><h3 style="margin-top:.5rem">${esc(s.titulo)}</h3><span class="muted">${esc(s.resumen)}</span></a>`).join("")}${[[9,"R"],[10,"Python"]].map(([numero,lenguaje]) => `<a class="card link" href="#/practica/${lenguaje.toLowerCase()}"><span class="tag">Módulo ${numero} · Taller</span><h3>Prácticas guiadas de ${lenguaje}</h3><span class="muted">12 pasos desde datos hasta visualizaciones, con código editable que se ejecuta en tu navegador.</span></a>`).join("")}</div>`;
}
/* Quita de la vista lo que pertenece a la gestión del curso real: entregas, trabajo final, foros, carpetas de Drive, Moodle y descargas de las presentaciones. */
function limpiarPublica(main) {
  if (!main) return;
  $$(".tp-bloque, .dncp-bloque, .foro-promo", main).forEach(x => x.remove());
  $$("[id^=progreso_sesion_]", main).forEach(x => x.remove());
  $$("h2", main).filter(h => /Actividades y entregas/.test(h.textContent)).forEach(h => {
    let x = h.nextElementSibling; h.remove();
    while (x && x.tagName !== "H2") { const sig = x.nextElementSibling; x.remove(); x = sig; }
  });
  $$("h2", main).filter(h => /Entorno local/.test(h.textContent)).forEach(h => { h.nextElementSibling?.remove(); h.remove(); });
  $$("a[href]", main).forEach(a => {
    const h = a.getAttribute("href") || "";
    if (/^\.\.\//.test(h) || /drive\.google\.com\/drive\/folders/.test(h) || /\.edu\.py|moodle/i.test(h) || /presentacion\.(pdf|pptx)$/i.test(h) || /^#\/(clases|foro|foros|dncp|perfil|notas|calendario|acceso|registro|datos|tutor)/.test(h) || /github\.com|colab\.research|raw\.githubusercontent/i.test(h) || /dncp/i.test(h)) {
      const li = a.closest("li"); if (li) li.remove(); else a.remove();
    }
  });
  $$("h2", main).forEach(h => { const nx = h.nextElementSibling; if (nx?.classList.contains("card") && nx.querySelector("ul.res") && !nx.querySelector("ul.res li")) { nx.remove(); h.remove(); } });
}
function vNoDisponible() { return `<h1>Contenido no disponible</h1><div class="card">El docente todavía no habilitó esta sección. <a href="#/">Volver al inicio</a></div>`; }
async function cargarSesion() {
  PERFIL = null; ES_DOC = false; S = empty();
  if (!USER) return;
  try {
    ES_DOC = await B.esDocente(USER);
    await cargarVis(true);
    PERFIL = await B.cargarPerfil(USER.uid);
    if (PERFIL && PERFIL.matriculaActiva === false && !ES_DOC) return;
    if (PERFIL) {
      const pr = (await B.cargarProgreso(USER.uid)) || {}, of = (await B.cargarCalificaciones(USER.uid)) || {};
      S = { perfil: { ...PERFIL, nombre: nombreCompleto(PERFIL), doc: PERFIL.cedula }, done: pr.done || {}, quiz: pr.quiz || {}, auto: pr.auto || {}, enlaces: pr.enlaces || {}, codigo: pr.codigo || {}, oficial: of };
    } else if (ES_DOC) {
      PERFIL = { nombres: USER.displayName || USER.email, apellidos: "", cedula: "", virtual: true };
      const pr = (await B.cargarProgreso(USER.uid)) || {};
      S.codigo = pr.codigo || {};
    }
  } catch (e) { aviso(msgError(e), "bad"); }
}
async function refrescarNotas() { if (USER && PERFIL && !PERFIL.virtual && PERFIL.matriculaActiva !== false) { try { S.oficial = (await B.cargarCalificaciones(USER.uid)) || {}; } catch {} } }
let renderTk = 0;
async function render() {
  const tk = ++renderTk, ruta = (location.hash.replace(/^#/, "") || "/"), [, a, b] = ruta.split("/"), n = +b;
  let html, bind = () => {}, crumb = "Inicio", guest = false;
  if (USER && INV) setInv(false);
  if (!USER && a === "invitado") { setInv(true); location.hash = "#/"; return; }
  if (!USER && (a === "acceso" || a === "registro")) setInv(false);
  const invitado = !USER && INV;
  if (!USER && !invitado) { guest = true; if (a === "registro") { html = vRegistro(); bind = bindRegistro; crumb = "Crear cuenta"; } else { html = vAcceso(); bind = bindAcceso; crumb = "Ingresar"; } }
  else if (necesitaVerificar()) { guest = true; html = vVerificar(); bind = bindVerificar; crumb = "Verificar correo"; }
  else if (USER && !PERFIL) { guest = true; html = vCompletar(); bind = bindCompletar; crumb = "Completar registro"; }
  else if (USER && PERFIL?.matriculaActiva === false && !ES_DOC) { guest = true; html = `<h1>Matrícula dada de baja</h1><div class="card"><p>Tu matrícula en esta aula está inactiva. Consultá al docente si necesitás reactivarla.</p><button type="button" class="btn" id="matSalir">Cerrar sesión</button></div>`; bind = () => $("#matSalir")?.addEventListener("click", salir); crumb = "Matrícula inactiva"; }
  else {
    if (USER && (a === "acceso" || a === "registro")) { location.hash = "#/"; return; }
    if (!ES_DOC) await cargarVis();
    const claveSes = a === "quiz" ? (D.quizzes[n]?.sesion || n) : n;
    const oculto = !ES_DOC && rutaOculta(a === "quiz" ? "sesion" : a, claveSes);
    const bloqueado = invitado && !RUTAS_INV.includes(a || "");
    if (PUB && PUB_BLOQ.includes(a)) { html = vNoPublico(); crumb = "No disponible"; }
    else if (bloqueado) { html = vSoloRegistrados(); crumb = "Solo estudiantes"; }
    else if (oculto) { html = vNoDisponible(); crumb = "No disponible"; }
    else switch (a) {
      case "sesion": html = vSesion(n); crumb = `Módulo ${n}`; bind = bindSesion; break;
      case "practica": if (b === "r" || b === "python") { const numero = b === "r" ? 9 : 10; html = vPractica(numero); crumb = `Módulo ${numero} · ${b === "r" ? "R" : "Python"}`; bind = () => bindPractica(numero); } else { html = vNoDisponible(); crumb = "No disponible"; } break;
      case "foros": html = vForos(); crumb = "Foros por unidad"; break;
      case "foro": {
        const fn = foroNumero(b);
        if (!foroInfo(fn)) { html = vForos(); crumb = "Foros por unidad"; break; }
        html = invitado ? vForoInvitado(fn) : await vForoUnidad(fn); crumb = `Foro de la Unidad ${fn}`;
        bind = invitado ? () => $("#foroLogin")?.addEventListener("click", () => { setInv(false); render(); }) : () => bindForoUnidad(fn);
        break;
      }
      case "quiz": html = vQuiz(n); crumb = `Módulo ${n} › Quiz`; bind = () => bindQuiz(n); break;
      case "notas": await refrescarNotas(); html = vNotas(); crumb = "Mis notas"; break;
      case "clases": CL_FILTRO = b || "todas"; html = await vClases(); bind = bindClases; crumb = "Clases grabadas"; break;
      case "tutor": html = vTutor(); crumb = "El tutor"; break;
      case "datos": DA_FILTRO = b || "todas"; html = vDatos(); crumb = "Datos abiertos"; break;
      case "dncp": html = vDNCP(); crumb = "Taller DNCP"; break;
      case "calendario": await cargarAgenda(); html = b ? vEvento(decodeURIComponent(b)) : vCalendario(); crumb = "Calendario"; bind = () => bindCalendario(b ? decodeURIComponent(b) : ""); break;
      case "recursos": html = vRecursos(); crumb = "Recursos"; bind = bindRecursos; break;
      case "perfil": html = vPerfil(); crumb = "Mi perfil"; bind = bindPerfil; break;
      case "docente": html = await vDocente(); crumb = "Panel docente"; bind = bindDocente; break;
      default: if (PUB) { html = vInicioPublico(); break; } await refrescarNotas(); await cargarAgenda(); html = invitado ? vInicioInvitado() : vInicio();
    }
  }
  if (tk !== renderTk) return;
  document.body.classList.toggle("guest", guest);
  $("#main").innerHTML = html; $("#crumb").textContent = `${C.curso} › ${crumb}`;
  if (!guest) navHtml("/" + [a, b].filter(Boolean).join("/")); else $("#user").textContent = "";
  $("#logout").hidden = !USER || PUB; bind(); if (invitado) modoInvitado($("#main")); if (!guest) { botonEdicion(); aplicarMain(ruta); } afterRender();
  if (PUB) { $("#user").textContent = "Versión abierta"; $("#user").setAttribute("href", "#/"); limpiarPublica($("#main")); }
  document.title = PUB ? `${crumb} · Aula abierta · Visualización de Datos` : `${crumb} · Aula virtual · Visualización de Datos UNC`;
  $("#side").classList.remove("open"); sincronizarMenu();
}
function bindSesion() {
  bindMedia();
  const nCodigo = Number(location.hash.match(/^#\/sesion\/(\d+)/)?.[1]);
  if (nCodigo) enlazarCodigo(nCodigo, S.codigo, () => {
    persist();
    const sesion = D.sesiones.find(s => s.n === nCodigo), p = progSes(sesion), destino = $("#progreso_sesion_" + nCodigo);
    if (destino) destino.innerHTML = `${bar(p.pct, p.pct >= 1 ? "ok" : "")}<span class="muted">${p.done}/${p.items} completado</span>`;
    if (USER) navHtml(location.hash.replace(/^#/, ""));
  }, USER?.uid);
  $$("[data-play]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.play, pl = b.dataset.tipo === "playlist";
    const src = pl ? `https://www.youtube-nocookie.com/embed/videoseries?list=${id}&autoplay=1` : `https://www.youtube-nocookie.com/embed/${id}?rel=0&autoplay=1`;
    $("#vb_" + id).innerHTML = `<iframe src="${src}" title="${esc(b.dataset.t)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  }));
  $$("[data-vis]").forEach(c => c.addEventListener("change", () => { const k = "vid_" + c.dataset.vis; if (c.checked) S.done[k] = true; else delete S.done[k]; persist(); }));
  $$("[data-enl]").forEach(inp => inp.addEventListener("change", () => {
    const id = inp.dataset.enl, t = inp.dataset.t, v = inp.value.trim(), a = actById(id);
    S.enlaces[id] = S.enlaces[id] || {};
    if (v && !RE_ENL[t].test(v)) { aviso(t === "video" ? "Usá un enlace directo HTTPS de Google Drive o YouTube." : t === "rpubs" ? "El enlace debe ser de rpubs.com (https://rpubs.com/...)." : t === "trabajo" ? "Usá un enlace HTTPS de RPubs o Google Drive/Docs." : t === "tp_carpeta" ? "Pegá el enlace HTTPS de tu subcarpeta de Google Drive." : t === "coed" ? "Pegá un enlace HTTPS de Google Docs, Drive o Looker Studio." : "El enlace debe ser de Google Colab o Drive (https://colab.research.google.com/...).", "bad"); return; }
    if (t === "tp_carpeta" && v.match(/\/folders\/([A-Za-z0-9_-]+)/)?.[1] === C.drive.trabajo_practico) { aviso("Ese enlace abre la carpeta general. Creá tu propia subcarpeta y pegá su enlace.", "bad"); return; }
    if (v) S.enlaces[id][t] = v; else delete S.enlaces[id][t];
    if (id === "s8_pres" && t === "video") { if (v) S.enlaces[id].fecha = new Date().toISOString(); else delete S.enlaces[id].fecha; }
    const completo = a.ent.every(x => S.enlaces[id][x]);
    if (completo) S.done[id] = true; else if (!v) delete S.done[id];
    persist(); aviso(v ? (completo ? "Entrega registrada ✔" : "Enlace guardado ✔") : "Enlace quitado"); render();
  }));
  $$("[data-act]").forEach(c => c.addEventListener("change", () => { S.done[c.dataset.act] = c.checked; if (!c.checked) delete S.done[c.dataset.act]; persist(); navHtml(location.hash.replace(/^#/, "")); }));
  $$("[data-auto]").forEach(sl => sl.addEventListener("change", () => {
    const id = sl.dataset.auto; S.auto[id] = S.auto[id] || {}; S.auto[id][sl.dataset.i] = +sl.value; persist();
    const a = actById(id), ap = autoPct(S.auto, a);
    $("#ap_" + id).innerHTML = `Autoestimación: <b>${fmt(ap * a.pts)}/${a.pts}</b> pts (${fmt(ap * 100, 0)}%) — referencial; la nota oficial la asigna el docente.`;
  }));
}
addEventListener("hashchange", () => { cancelarCodigo(); if (!location.hash.startsWith("#/quiz/")) Object.keys(QZ).forEach(k => delete QZ[k]); render(); window.scrollTo(0, 0); });
$("#menu").addEventListener("click", () => { $("#side").classList.toggle("open"); sincronizarMenu(); });
addEventListener("resize", sincronizarMenu);
$("#logout").addEventListener("click", salir);
if ($("#lnk-drive")) $("#lnk-drive").href = drive(C.drive.raiz);

/* ---------- arranque ---------- */
initFx();
B = await crearBackend(C);
iniciarVis({ B, esDoc: () => ES_DOC, aviso, repintar: () => render() });
await B.listo;
USER = B.actual();
if (PUB && !USER) USER = await entrarVisitante();
await cargarSesion(); render();
B.onAuth(async u => { if (ocupado || (u?.uid === USER?.uid && u?.uid)) return; USER = u; await cargarSesion(); render(); });
window.__aula = { get usuario() { return USER; }, modo: B.modo };
})();
