// SVGneitor 3000 — versión web: arma el banner Kino con el monto y los datos del sorteo, todo en el navegador.
// Los números y el «$» son dibujos de Photoshop (con todos los efectos del PSD) que se pegan letra por letra.
"use strict";

const $ = (id) => document.getElementById(id);
const MODOS = { anadir: "plus-lighter", trama: "screen", superponer: "overlay", luz_suave: "soft-light",
  luz_fuerte: "hard-light", sobreexponer: "color-dodge", normal: "normal" };
const NOMBRE_BASE = "Kino_Navidad_6600_Auto_Rapido_Limpio_BrilloPozo_1800x438";

// peso del archivo: resolución (píxeles por unidad del SVG; el banner se ve a ~0,66 px por unidad) y calidad WebP
const PESOS = { original: null, alta: { f: 2, q: 0.9 }, media: { f: 1.5, q: 0.82 }, liviana: { f: 1.2, q: 0.75 } };
const PLANTILLAS = {};
let WEBP = true;

let C, PLANTILLA, IMGS = {}, BARRA, BRILLO;
let ultimo = null, espera = null, trabajando = false, otraVez = false;

function cargarImagen(src) {
  return new Promise((ok, mal) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => mal(new Error("No se pudo cargar " + src));
    im.src = src;
  });
}

async function iniciar() {
  try {
    C = await (await fetch("datos/config.json")).json();
    PLANTILLA = await (await fetch("datos/plantilla.svg")).text();
    const nombres = new Set(["inicio", ...Object.values(C.glifos.caracteres).map((g) => g.archivo)]);
    const tareas = [];
    for (const n of nombres) for (const p of ["A", "B"])
      tareas.push(cargarImagen(`datos/glifos/${n}_${p}.png`).then((im) => (IMGS[`${n}_${p}`] = im)));
    tareas.push(cargarImagen("datos/barra.png").then((im) => (BARRA = im)));
    tareas.push(cargarImagen("datos/brillo.png").then((im) => (BRILLO = im)));
    const fuente = new FontFace("AlfaSlabOne", "url(fuentes/AlfaSlabOne-Regular.ttf)");
    tareas.push(fuente.load().then((f) => document.fonts.add(f)));
    await Promise.all(tareas);
  } catch (e) {
    estado("No se pudieron cargar los archivos de la página: " + e.message, true);
    return;
  }
  document.querySelectorAll(".tarjetas input, .tarjetas select").forEach((el) => el.addEventListener("input", programar));
  $("monto").addEventListener("blur", () => { $("monto").value = conPuntos($("monto").value); programar(); });
  $("brActivo").addEventListener("change", () => ($("brilloOpc").style.opacity = $("brActivo").checked ? 1 : 0.4));
  $("bDescargar").addEventListener("click", descargar);
  $("bOriginal").addEventListener("click", () => {
    $("monto").value = C.monto_original;
    $("datos").value = "11 de Diciembre 2026 - Sorteo N° 3317";
    programar();
  });
  WEBP = lienzo(2, 2).toDataURL("image/webp").startsWith("data:image/webp");
  if (!WEBP) {
    $("peso").value = "original";
    $("peso").disabled = true;
    $("notaPeso").textContent = "Este navegador no sabe comprimir en WebP: se usa el peso original. Para un archivo liviano abre la página en Chrome o Edge.";
  }
  if (!(await iniciarNube())) return;   // sin sesión (o sin acceso) no se muestra el editor
  $("cargando").hidden = true;
  $("app").hidden = false;
  iniciarEditor();
  await abrirPlantillaPedida();
  programar();
}

// ---------------------------------------------------------------- utilidades
function conPuntos(v) {
  const limpio = v.replace(/[^\d.,$]/g, "");
  const m = limpio.match(/^\$?(\d[\d.]*)(,\d*)?$/);
  if (!m) return limpio;
  return "$" + m[1].replace(/\./g, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (m[2] || "");
}

function xml(t) {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function lienzo(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// caja de la parte sólida (alfa >= 200), igual que en la pantalla de escritorio
function cajaSolida(c) {
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (d[(y * c.width + x) * 4 + 3] >= 200) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? [0, 0, c.width, c.height] : [x0, y0, x1 + 1, y1 + 1];
}

// achica de a mitades para que no se vea serruchado
function reducir(c, w) {
  w = Math.max(1, Math.round(w));
  let actual = c;
  while (actual.width / 2 > w) {
    const m = lienzo(actual.width / 2, actual.height / 2);
    const k = m.getContext("2d");
    k.imageSmoothingQuality = "high";
    k.drawImage(actual, 0, 0, m.width, m.height);
    actual = m;
  }
  const f = lienzo(w, (c.height * w) / c.width);
  const k = f.getContext("2d");
  k.imageSmoothingQuality = "high";
  k.drawImage(actual, 0, 0, f.width, f.height);
  return f;
}

function aDatos(c, calidad) {
  const u = c.toDataURL("image/webp", calidad);
  return u.startsWith("data:image/webp") ? u : c.toDataURL("image/png");
}

// ---------------------------------------------------------------- monto
function componerMonto(texto) {
  const G = C.glifos;
  const piezas = [[G.inicio.x, G.inicio.y, "inicio"]];
  const resto = texto.startsWith("$") ? texto.slice(1) : texto;
  let pen = 0;
  for (let i = 0; i < resto.length; i++) {
    const g = G.caracteres[resto[i]];
    if (!g) continue;
    piezas.push([g.x + pen, g.y, g.archivo]);
    pen += g.avance + (i + 1 < resto.length ? G.kerning[resto[i] + resto[i + 1]] || 0 : 0);
  }
  const mx = Math.min(...piezas.map((p) => p[0])), my = Math.min(...piezas.map((p) => p[1]));
  const W = Math.max(...piezas.map((p) => p[0] + IMGS[p[2] + "_A"].width)) - mx + 2;
  const H = Math.max(...piezas.map((p) => p[1] + IMGS[p[2] + "_A"].height)) - my + 2;
  const c = lienzo(W, H), k = c.getContext("2d");
  for (const capa of ["A", "B"])        // primero las sombras y bordes de todas, encima las caras
    for (const p of piezas) k.drawImage(IMGS[p[2] + "_" + capa], Math.round(p[0] - mx), Math.round(p[1] - my));
  return c;
}

function encajar(c, caja, ajusteAlto, anchoMax) {
  const [gx, gy, gw, gh] = caja;
  const vbw = C.viewbox[0];
  const bn = cajaSolida(c);
  let esc = (gh * ajusteAlto) / (bn[3] - bn[1]);
  if ((bn[2] - bn[0]) * esc > gw * anchoMax) esc = (gw * anchoMax) / (bn[2] - bn[0]);
  const ancho = c.width * esc, alto = c.height * esc;
  const nx = gx + gw / 2 - ((bn[0] + bn[2]) / 2) * esc;
  const ny = gy + gh / 2 - ((bn[1] + bn[3]) / 2) * esc;
  const P = nivel();
  const px = Math.min(c.width, Math.max(1, Math.round(P ? ancho * P.f : (ancho * 2 * 1186) / vbw)));
  const red = px < c.width ? reducir(c, px) : c;
  return { nx, ny, ancho, alto, red };
}

// ---------------------------------------------------------------- brillo enmascarado sobre el monto
function capaBrillo(m) {
  const vbw = C.viewbox[0];
  const { nx: dx, ny: dy, ancho: dw, alto: dh, red } = m;
  // máscara: solo las letras (alfa casi opaco)
  const mw = Math.max(1, Math.round((dw * 1186) / vbw));
  const mc = reducir(red, Math.min(mw, red.width));
  const k = mc.getContext("2d"), d = k.getImageData(0, 0, mc.width, mc.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const a = d.data[i + 3];
    d.data[i] = d.data[i + 1] = d.data[i + 2] = 255;
    d.data[i + 3] = a >= 200 ? 255 : Math.round((a * a) / 255 / 4);
  }
  k.putImageData(d, 0, 0);
  const hrefM = aDatos(mc, 0.8);
  // la banda de luz (teñida con el color elegido)
  const bh = dh * (+$("brAlto").value || 1.3);
  const bw = (BRILLO.width * bh) / BRILLO.height;
  const px = Math.max(1, Math.min(BRILLO.width, Math.round((bw * 1186) / vbw)));
  const bc = lienzo(px, (BRILLO.height * px) / BRILLO.width), bk = bc.getContext("2d");
  bk.imageSmoothingQuality = "high";
  bk.drawImage(BRILLO, 0, 0, bc.width, bc.height);
  const col = $("brColor").value.toLowerCase();
  if (col !== "#ffffff") {
    bk.globalCompositeOperation = "multiply";
    bk.fillStyle = col;
    bk.fillRect(0, 0, bc.width, bc.height);
    bk.globalCompositeOperation = "destination-in";
    bk.drawImage(BRILLO, 0, 0, bc.width, bc.height);
  }
  const hrefB = aDatos(bc, 0.85);
  const bx0 = dx - bw - 8, by0 = dy + dh / 2 - bh / 2, recorrido = dw + bw + 16;
  // tiempos dentro del ciclo del banner
  const ciclo = C.ciclo;
  const ini = +$("brInicio").value, dur = Math.max(0.1, +$("brDur").value);
  const pasadas = Math.max(1, parseInt($("brPasadas").value) || 1), cada = +$("brCada").value || 3;
  const pct = (t) => Math.max(0, Math.min(100, (100 * t) / ciclo)).toFixed(3);
  const claves = ["0%{transform:translateX(0px)}"];
  for (let i = 0; i < pasadas; i++) {
    const t0 = ini + i * cada;
    if (t0 + dur > ciclo) break;
    claves.push(`${pct(t0)}%{transform:translateX(0px);animation-timing-function:ease-in-out}`);
    claves.push(`${pct(t0 + dur)}%{transform:translateX(${recorrido.toFixed(1)}px);animation-timing-function:step-end}`);
  }
  claves.push("100%{transform:translateX(0px)}");
  const css = `/*brillo-monto*/ .brillo-monto-mov{transform-box:view-box;transform-origin:0 0;` +
    `animation:brillo-monto-pasa ${ciclo}s linear infinite both}@keyframes brillo-monto-pasa{${claves.join("")}} /*/brillo-monto*/`;
  const f = (v) => v.toFixed(1);
  const capa = `<!--brillo-monto--><mask id="mascara-monto" maskUnits="userSpaceOnUse" x="${f(dx)}" y="${f(dy)}" ` +
    `width="${f(dw)}" height="${f(dh)}" style="mask-type:alpha"><image x="${f(dx)}" y="${f(dy)}" width="${f(dw)}" ` +
    `height="${f(dh)}" preserveAspectRatio="none" href="${hrefM}"/></mask>` +
    `<g mask="url(#mascara-monto)" style="mix-blend-mode:${MODOS[$("brModo").value] || "plus-lighter"}" ` +
    `opacity="${(+$("brInt").value || 1).toFixed(2)}"><image class="brillo-monto-mov" x="${f(bx0)}" y="${f(by0)}" ` +
    `width="${f(bw)}" height="${f(bh)}" preserveAspectRatio="none" href="${hrefB}"/></g><!--/brillo-monto-->`;
  return { capa, css };
}

// ---------------------------------------------------------------- barra roja con la fecha y el sorteo
function dibujarBarra(texto) {
  const B = C.barra;
  const c = lienzo(B.ancho, B.alto), k = c.getContext("2d");
  k.drawImage(BARRA, 0, 0);
  let tam = B.tam;
  k.font = `${tam}px AlfaSlabOne`;
  const largo = k.measureText(texto).width;
  if (largo > B.ancho_max_texto) {
    tam *= B.ancho_max_texto / largo;
    k.font = `${tam}px AlfaSlabOne`;
  }
  k.fillStyle = B.color;
  k.textAlign = "center";
  k.textBaseline = "alphabetic";
  k.fillText(texto, B.centro_x, B.base_y);
  const [x, y, w, h] = C.barra_svg;
  const P = nivel();
  const px = Math.min(c.width, Math.round(P ? w * P.f : (w * 2 * 1186) / C.viewbox[0]));
  const red = px < c.width ? reducir(c, px) : c;
  return `<image x="${x}" y="${y}" width="${w}" height="${h}" href="${aDatos(red, P ? P.q : 0.9)}" preserveAspectRatio="xMidYMid meet" />`;
}

// ---------------------------------------------------------------- peso: recomprimir las imágenes del banner
function nivel() {
  return PESOS[$("peso").value] || null;
}

async function plantillaPara(clave) {
  const P = PESOS[clave];
  if (!P) return PLANTILLA;
  if (PLANTILLAS[clave]) return PLANTILLAS[clave];
  const rx = /<image\b[^>]*>/g;
  const partes = [];
  let ult = 0, m;
  while ((m = rx.exec(PLANTILLA))) {
    const tag = m[0];
    const h = tag.match(/href="(data:image\/[^"]+)"/);
    const w = parseFloat((tag.match(/\swidth="([\d.]+)"/) || [])[1]);
    partes.push(PLANTILLA.slice(ult, m.index));
    ult = m.index + tag.length;
    if (!h || !w) { partes.push(tag); continue; }
    const im = await cargarImagen(h[1]);
    const c = lienzo(im.naturalWidth, im.naturalHeight);
    c.getContext("2d").drawImage(im, 0, 0);
    const px = Math.min(c.width, Math.round(w * P.f));
    const nuevo = aDatos(px < c.width ? reducir(c, px) : c, P.q);
    partes.push(nuevo.length < h[1].length ? tag.replace(h[1], () => nuevo) : tag);
  }
  partes.push(PLANTILLA.slice(ult));
  return (PLANTILLAS[clave] = partes.join(""));
}

// ---------------------------------------------------------------- armar el banner
function armar(base) {
  const monto = conPuntos($("monto").value.trim() || C.monto_original);
  const datos = $("datos").value.trim();
  const m = encajar(componerMonto(monto), C.pozo, +$("ajAlto").value || 1, +$("ajAncho").value || 1.35);
  const f = (v) => v.toFixed(1);
  let pozo = `<image x="${f(m.nx)}" y="${f(m.ny)}" width="${f(m.ancho)}" height="${f(m.alto)}" ` +
    `href="${aDatos(m.red, nivel() ? nivel().q : 0.9)}" preserveAspectRatio="xMidYMid meet" />`;
  let css = "";
  if ($("brActivo").checked) {
    const b = capaBrillo(m);
    pozo += b.capa;
    css = b.css;
  }
  const titulo = xml(C.titulo.split(C.monto_original).join(monto));
  const svg = aplicarObjetos(base.replace("<!--SVGN:POZO-->", () => pozo)
    .replace("<!--SVGN:FECHA-->", () => (datos ? dibujarBarra(datos) : ""))
    .replace("/*SVGN:CSS*/", () => css + cssObjetos())
    .split("__SVGN_TITULO__").join(titulo));
  const cifras = monto.replace(/\D/g, "");
  return { svg, monto, nombre: cifras ? NOMBRE_BASE.replace("6600", cifras) : NOMBRE_BASE + "_editado" };
}

function programar() {
  marcarSucio();
  clearTimeout(espera);
  espera = setTimeout(actualizar, 350);
}

async function actualizar() {
  if (trabajando) { otraVez = true; return; }
  trabajando = true;
  estado("Armando el banner…");
  await new Promise((r) => setTimeout(r, 20));
  try {
    const base = await plantillaPara($("peso").value);
    ultimo = armar(base);
    const blob = new Blob([ultimo.svg], { type: "image/svg+xml" });
    mostrarVista(ultimo.svg);
    if (!$("nombre").dataset.tocado) $("nombre").value = ultimo.nombre;
    $("bDescargar").disabled = false;
    const mb = blob.size / 1024 / 1024;
    $("pesoFinal").textContent = mb < 1 ? Math.round(blob.size / 1024) + " KB" : mb.toFixed(2) + " MB";
    $("pesoFinal").className = mb > 1.5 ? "grande" : "";
    estado(`Listo: ${ultimo.monto} · ${$("pesoFinal").textContent}`);
  } catch (e) {
    console.error(e);
    estado("Algo falló al armar el banner: " + e.message, true);
  }
  trabajando = false;
  if (otraVez) { otraVez = false; actualizar(); }
}

function descargar() {
  if (!ultimo) return;
  let n = ($("nombre").value.trim() || ultimo.nombre).replace(/[\\/:*?"<>|]/g, "_");
  if (!/\.svg$/i.test(n)) n += ".svg";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ultimo.svg], { type: "image/svg+xml" }));
  a.download = n;
  almacen().registrar("descargar", n);
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function estado(t, error) {
  $("estado").textContent = t;
  $("estado").className = error ? "estado error" : "estado";
}

document.addEventListener("DOMContentLoaded", () => {
  $("nombre").addEventListener("input", () => ($("nombre").dataset.tocado = "1"));
  iniciar();
});
