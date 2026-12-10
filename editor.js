// SVGneitor 3000 — objetos del banner: cambiar la imagen, escalar, mover y animar por fotogramas con línea de tiempo.
// Usa lo que ya cargó app.js (C, PLANTILLA, nivel, aDatos, reducir, lienzo, programar, cargarImagen).
"use strict";

const OBJETOS = [
  { id: "boton-jugar", nombre: "Botón Jugar", imagen: true },
  { id: "pozo", nombre: "Monto", imagen: false },
  { id: "millones", nombre: "Millones", imagen: true },
  { id: "auto", nombre: "Auto", imagen: true },
  { id: "regalos-derecha", nombre: "Regalos", imagen: true },
  { id: "fondo-fijo", nombre: "Fondo", imagen: true, fondo: true },
];
let nNuevo = 0;
const CURVAS = [
  ["ease-in-out", "Suave"], ["ease-out", "Frena al llegar"], ["ease-in", "Acelera"], ["linear", "Lineal"],
  ["cubic-bezier(.34,1.56,.64,1)", "Con rebote"], ["step-end", "Salto (sin transición)"], ["ease", "Normal"],
];
const ED = { sel: "boton-jugar", clave: -1, orig: {}, est: {}, anims: [], pausado: false, tVista: 0, raiz: null, svg: null };

const obj = (id) => OBJETOS.find((o) => o.id === id);
const pc = (t) => (100 * t) / C.ciclo;
const seg = (t) => t.toFixed(2).replace(".", ",") + " s";
const r3 = (v) => Math.round(v * 1000) / 1000;
const f1 = (v) => (+v).toFixed(1);

// ---------------------------------------------------------------- leer la plantilla
function iniciarEditor() {
  const css = PLANTILLA.slice(PLANTILLA.indexOf("<style>"), PLANTILLA.indexOf("</style>")).replace(/\/\*[\s\S]*?\*\//g, "");
  for (const o of OBJETOS) {
    const regla = css.match(new RegExp("#" + o.id + "\\s*\\{\\s*animation:\\s*([\\w-]+)([^;}]*)"));
    const def = regla && /linear/.test(regla[2]) ? "linear" : "ease";
    ED.orig[o.id] = regla ? leerKeyframes(css, regla[1], def) : [{ t: 0, o: 1, s: 1, x: 0, y: 0, c: "linear" }];
    const ancla = PLANTILLA.match(new RegExp('<g id="' + o.id + '-ancla" transform="translate\\(([-\\d.]+) ([-\\d.]+)\\)"'));
    if (ancla) Object.assign(o, { grupo: o.id + "-ancla", cx: +ancla[1], cy: +ancla[2], anclado: true });
    else {
      const t = tagImagen(PLANTILLA, o.id);
      Object.assign(o, { grupo: o.id, cx: t ? t.x + t.w / 2 : 900, cy: t ? t.y + t.h / 2 : 219, anclado: false });
    }
    ED.est[o.id] = { img: null, archivo: "", escala: 1, dx: 0, dy: 0, claves: null, cache: {} };
  }
  // capas en el orden de la plantilla (la primera queda atrás); las de la plantilla que no se editan también se pueden reordenar
  const fijas = [["fecha", "Barra roja (fecha)", ["fecha"]], ["legal", "Texto legal", ["legal"]],
    ["juega", "Juega Responsable", ["juega-responsable-estatico"]], ["destellos", "Destellos", ["brillo1-ancla", "brillo2-ancla", "brillo3-ancla"]]];
  ED.capas = [
    ...OBJETOS.map((o) => ({ k: o.id, bloques: [o.id + "-ajuste"], pos: PLANTILLA.indexOf('<g id="' + o.grupo + '"') })),
    ...fijas.map(([k, nombre, bloques]) => ({ k, nombre, bloques, plantilla: true, pos: PLANTILLA.indexOf('<g id="' + bloques[0] + '"') })),
  ].filter((c) => c.pos >= 0).sort((a, b) => a.pos - b.pos);
  ED.capaSel = ED.sel;
  dibujarChips();
  $("pTipo").innerHTML = Object.entries({
    pop: "Pop-up (aparece con rebote)", poplat: "Pop-up + latidos", sube: "Sube con rebote", zoom: "Zoom suave",
    latido: "Latido continuo (siempre visible)", aparecer: "Aparecer (fundido)", fijo: "Fijo (sin animación)",
  }).map(([v, n]) => `<option value="${v}">${n}</option>`).join("");
  $("pTipo").value = "poplat";
  $("cicloTotal").textContent = seg(C.ciclo);
  conectar();
  seleccionar(ED.sel);
  requestAnimationFrame(cuadro);
}

function leerKeyframes(css, nombre, def) {
  const i = css.search(new RegExp("@keyframes\\s+" + nombre + "\\s*\\{"));
  if (i < 0) return [];
  const j = css.indexOf("{", i) + 1;
  let n = 1, k = j;
  while (n && k < css.length) { if (css[k] === "{") n++; else if (css[k] === "}") n--; k++; }
  const claves = [];
  for (const m of css.slice(j, k - 1).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const d = m[2];
    const op = d.match(/opacity\s*:\s*([\d.]+)/), tr = d.match(/translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)/);
    const sc = d.match(/scale\(\s*([\d.]+)\s*\)/), tf = d.match(/animation-timing-function\s*:\s*([^;]+)/);
    for (const sel of m[1].split(",")) {
      const s = sel.trim(), p = s === "from" ? 0 : s === "to" ? 100 : parseFloat(s);
      if (isNaN(p)) continue;
      claves.push({ t: r3((p / 100) * C.ciclo), o: op ? +op[1] : 1, s: sc ? +sc[1] : 1, x: tr ? +tr[1] : 0, y: tr ? +tr[2] : 0, c: tf ? tf[1].trim() : def });
    }
  }
  return claves.sort((a, b) => a.t - b.t);
}

function tagImagen(svg, id) {
  const g = svg.indexOf('<g id="' + id + '"');
  if (g < 0) return null;
  const i = svg.indexOf("<image", g);
  if (i < 0) return null;
  const f = svg.indexOf(">", i) + 1, tag = svg.slice(i, f);
  const v = (a) => parseFloat((tag.match(new RegExp("\\s" + a + '="([-\\d.]+)"')) || [])[1]);
  const h = tag.match(/href="([^"]+)"/);
  return { i, f, tag, x: v("x"), y: v("y"), w: v("width"), h: v("height"), href: h ? h[1] : "" };
}

// caja con algo de dibujo (alfa > 8), en fracciones del ancho y alto
function cajaVisible(c) {
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (d[(y * c.width + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
  return x1 < 0 ? [0, 0, c.width, c.height] : [x0, y0, x1 + 1, y1 + 1];
}

// ---------------------------------------------------------------- fotogramas
const claves = (id) => ED.est[id].claves || ED.orig[id];
function propias(id) {
  const e = ED.est[id];
  if (!e.claves) e.claves = ED.orig[id].map((k) => ({ ...k }));
  return e.claves;
}

function valor(cl, t) {
  if (!cl.length) return { o: 1, s: 1, x: 0, y: 0 };
  if (t <= cl[0].t) return cl[0];
  for (let i = 0; i < cl.length - 1; i++) {
    const a = cl[i], b = cl[i + 1];
    if (t <= b.t) {
      if (a.c === "step-end" || b.t === a.t) return a;
      const u = (t - a.t) / (b.t - a.t);
      return { o: a.o + (b.o - a.o) * u, s: a.s + (b.s - a.s) * u, x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    }
  }
  return cl[cl.length - 1];
}

function visibles(cl) {
  const N = 440, tramos = [];
  let ini = null;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * C.ciclo, ve = valor(cl, t).o > 0.02;
    if (ve && ini === null) ini = t;
    if ((!ve || i === N) && ini !== null) { tramos.push([ini, t]); ini = null; }
  }
  return tramos;
}

function generar(tipo, emp, dur, reb, tam, cada, salida) {
  const c = C.ciclo, fin = salida ? c * 0.91 : c;
  const K = (t, o, s, y = 0, cv = "ease-in-out") => ({ t: r3(t), o, s: r3(s), x: 0, y, c: cv });
  const l = [];
  if (tipo === "fijo" || tipo === "latido") l.push(K(0, 1, 1));
  if (tipo === "aparecer") l.push(K(emp, 0, 1, 0, "ease-out"), K(emp + dur, 1, 1));
  if (tipo === "zoom") l.push(K(emp, 0, 0.85, 0, "ease-out"), K(emp + dur, 1, 1));
  if (tipo === "pop" || tipo === "poplat")
    l.push(K(emp, 0, 0.5, 0, "ease-out"), K(emp + dur * 0.55, 1, 1 + reb), K(emp + dur * 0.8, 1, 1 - reb * 0.35), K(emp + dur, 1, 1));
  if (tipo === "sube")
    l.push(K(emp, 0, 1, 40, "ease-out"), K(emp + dur * 0.55, 1, 1, -8), K(emp + dur * 0.8, 1, 1, 3), K(emp + dur, 1, 1, 0));
  if ((tipo === "poplat" || tipo === "latido") && cada > 0) {
    let tb = tipo === "latido" ? emp : emp + dur + Math.min(cada, 1) * 0.6;
    while (tb + 0.5 < fin - 0.05) {
      l.push(K(tb, 1, 1), K(tb + 0.12, 1, tam), K(tb + 0.24, 1, 1), K(tb + 0.36, 1, 1 + (tam - 1) * 0.55), K(tb + 0.5, 1, 1));
      tb += cada;
    }
  }
  if (salida && tipo !== "fijo") l.push(K(c * 0.91, 1, 1), K(c * 0.97, 0, 0.94, 10), K(c, 0, 0.94, 10));
  return l.filter((k) => k.t <= c).sort((a, b) => a.t - b.t);
}

// ---------------------------------------------------------------- lo que se agrega al SVG
function cssObjetos() {
  let css = "";
  for (const o of OBJETOS) if (o.secuencia) css += cssSecuencia(o, ED.est[o.id]);
  for (const o of OBJETOS) {
    const cl = o.nuevo ? claves(o.id) : ED.est[o.id].claves;
    if (!cl || !cl.length) continue;
    const l = [...cl].sort((a, b) => a.t - b.t);
    const p = (t) => Math.max(0, Math.min(100, pc(t))).toFixed(3);
    const reg = (q, k) => `${q}%{opacity:${k.o};transform:translate(${k.x}px,${k.y}px) scale(${k.s});animation-timing-function:${k.c}}`;
    const kf = [];
    if (l[0].t > 0) kf.push(reg("0", l[0]));
    for (const k of l) kf.push(reg(p(k.t), k));
    if (l[l.length - 1].t < C.ciclo) kf.push(reg("100", l[l.length - 1]));
    css += ` #${o.id}{animation:svgn-${o.id} ${C.ciclo}s linear infinite both;` +
      (o.anclado ? "" : "transform-box:fill-box;transform-origin:center;") + `}@keyframes svgn-${o.id}{${kf.join("")}}`;
  }
  return css;
}

function envolver(svg, idg, transform, id) {
  const ini = svg.indexOf('<g id="' + idg + '"');
  if (ini < 0) return svg;
  const rx = /<g\b|<\/g>/g;
  rx.lastIndex = ini;
  let n = 0, m;
  while ((m = rx.exec(svg))) {
    if (m[0] !== "</g>") { n++; continue; }
    if (--n === 0) {
      const fin = m.index + 4;
      return svg.slice(0, ini) + `<g id="${id}" transform="${transform}">` + svg.slice(ini, fin) + "</g>" + svg.slice(fin);
    }
  }
  return svg;
}

function transformBase(o, e) {
  return `translate(${f1(e.dx)} ${f1(e.dy)}) translate(${o.cx} ${o.cy}) scale(${r3(e.escala)}) translate(${-o.cx} ${-o.cy})`;
}

function hrefDe(e, ancho, P) {
  const px = Math.max(1, Math.min(e.img.width, Math.round(ancho * e.escala * (P ? P.f : 2))));
  const clave = px + "_" + (P ? P.q : "png");
  if (!e.cache[clave]) {
    const red = px < e.img.width ? reducir(e.img, px) : e.img;
    e.cache[clave] = P ? aDatos(red, P.q) : red.toDataURL("image/png");
  }
  return e.cache[clave];
}

function aplicarObjetos(svg) {
  const P = nivel();
  for (const o of OBJETOS) {
    const e = ED.est[o.id];
    if (o.nuevo) {
      // elemento nuevo: va encima de todo, con su ancla al centro
      const { w, h } = e.caja, fin = svg.lastIndexOf("</svg>");
      const interior = e.cuadros ? cuadrosSvg(o, e, w, h, P)
        : `<image x="${f1(-w / 2)}" y="${f1(-h / 2)}" width="${f1(w)}" height="${f1(h)}" href="${hrefDe(e, w, P)}" preserveAspectRatio="xMidYMid meet" />`;
      svg = svg.slice(0, fin) + `<g id="${o.id}-ancla" transform="translate(${o.cx} ${o.cy})"><g id="${o.id}" class="layer">` +
        interior + `</g></g>\n` + svg.slice(fin);
    } else if (e.img && o.imagen) {
      const t = tagImagen(svg, o.id);
      if (t) {
        let x, y, w, h, ajuste = "meet", ancho;
        if (o.fondo) {
          // el fondo cubre todo el banner (se recorta lo que sobre)
          ({ x, y, w, h } = t);
          ajuste = "slice";
          ancho = Math.max(w, (h * e.img.width) / e.img.height);
        } else {
          // la parte visible de la imagen nueva ocupa el mismo espacio que la parte visible de la original
          const z = e.zona || { x: t.x, y: t.y, w: t.w, h: t.h };
          const r = Math.min(z.w / e.img.width, z.h / e.img.height);
          w = e.img.width * r; h = e.img.height * r; x = z.x + (z.w - w) / 2; y = z.y + (z.h - h) / 2;
          ancho = w;
        }
        svg = svg.slice(0, t.i) + `<image x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" href="${hrefDe(e, ancho, P)}" ` +
          `preserveAspectRatio="xMidYMid ${ajuste}" />` + svg.slice(t.f);
      }
    }
    svg = envolver(svg, o.grupo, transformBase(o, e), o.id + "-ajuste");   // con id, para moverlo en vivo
  }
  return ordenarCapas(svg);
}

// ---------------------------------------------------------------- capas (en SVG no hay z-index: manda el orden en el archivo)
function rangoG(svg, id) {
  const ini = svg.indexOf('<g id="' + id + '"');
  if (ini < 0) return null;
  const rx = /<g\b|<\/g>/g;
  rx.lastIndex = ini;
  let n = 0, m;
  while ((m = rx.exec(svg))) {
    if (m[0] !== "</g>") { n++; continue; }
    if (--n === 0) return [ini, m.index + 4];
  }
  return null;
}

function ordenarCapas(svg) {
  const partes = [];
  for (const c of ED.capas)
    for (const id of c.bloques) {
      const r = rangoG(svg, id);
      if (!r) continue;
      partes.push(svg.slice(r[0], r[1]));
      svg = svg.slice(0, r[0]) + svg.slice(r[1]);
    }
  const fin = svg.lastIndexOf("</svg>");
  return svg.slice(0, fin) + partes.join("\n") + "\n" + svg.slice(fin);
}

const nombreCapa = (c) => (c.plantilla ? c.nombre : obj(c.k) ? obj(c.k).nombre : c.k);
const zDe = (k) => ED.capas.findIndex((c) => c.k === k);

function moverCapa(k, a) {
  const L = ED.capas, i = zDe(k);
  if (i < 0) return;
  if (L[i].k === "fondo-fijo") { estado("El fondo siempre queda atrás de todo.", true); return; }
  const min = L[0].k === "fondo-fijo" ? 1 : 0;
  let j = a === "frente" ? L.length - 1 : a === "fondo" ? min : typeof a === "number" ? i + a : +a;
  j = Math.max(min, Math.min(L.length - 1, j));
  if (j === i) return;
  const [c] = L.splice(i, 1);
  L.splice(j, 0, c);
  estado(`«${nombreCapa(c)}» ahora es la capa ${j + 1} de ${L.length} (${j === L.length - 1 ? "al frente" : j === min ? "lo más atrás" : "en medio"}).`);
  dibujarCapas(); dibujarLinea(); programar();
}

function dibujarCapas() {
  const L = ED.capas;
  $("listaCapas").innerHTML = L.map((c, i) => {
    const fondo = c.k === "fondo-fijo";
    return `<li class="capa${c.k === ED.capaSel ? " act" : ""}${c.plantilla ? " plantilla" : ""}${obj(c.k) && obj(c.k).nuevo ? " nueva" : ""}" ` +
      `data-k="${c.k}" draggable="${!fondo}"><span class="z">${i + 1}</span><span class="n">${xml(nombreCapa(c))}</span>` +
      (fondo ? `<span class="candado" title="El fondo queda siempre atrás">🔒</span>`
        : `<button type="button" data-a="1" title="Subir (más adelante)">▲</button><button type="button" data-a="-1" title="Bajar (más atrás)">▼</button>`) + `</li>`;
  }).reverse().join("");
}

// ---------------------------------------------------------------- secuencias de cuadros (por ejemplo una explosión)
// Cada cuadro es una imagen dentro del SVG; una animación CSS muestra uno a la vez. Al ser CSS, se pausa y se recorre
// con la línea de tiempo igual que el resto.
function tiemposSeq(e) {
  const S = e.seq, dt = S.paso / S.fps;
  let u = e.cuadros.map((_, i) => i).filter((i) => i % S.paso === 0);
  if (S.modo === "una") u = u.filter((_, j) => S.inicio + j * dt < C.ciclo - 1e-6);
  return { u, dt, L: u.length * dt };
}

function hrefCuadro(e, i, ancho, P) {
  const c = e.cuadros[i];
  const px = Math.max(1, Math.min(c.width, Math.round(ancho * e.escala * (P ? P.f : 2))));
  const clave = px + "_" + (P ? P.q : "png");
  if (!e.cacheC[i][clave]) {
    const red = px < c.width ? reducir(c, px) : c;
    e.cacheC[i][clave] = P ? aDatos(red, P.q) : red.toDataURL("image/png");
  }
  return e.cacheC[i][clave];
}

function cuadrosSvg(o, e, w, h, P) {
  const { u } = tiemposSeq(e);
  let peso = 0;
  const imgs = u.map((i, j) => {
    const href = hrefCuadro(e, i, w, P);
    peso += href.length;
    return `<image class="sq-${o.id} sq-${o.id}-${j}" x="${f1(-w / 2)}" y="${f1(-h / 2)}" width="${f1(w)}" height="${f1(h)}" ` +
      `opacity="0" href="${href}" preserveAspectRatio="xMidYMid meet" />`;
  }).join("");
  e.peso = peso;
  if (ED.sel === o.id && $("seqPeso")) $("seqPeso").textContent = Math.round(peso / 1024) + " KB";
  return imgs;
}

function cssSecuencia(o, e) {
  const { u, dt, L } = tiemposSeq(e), S = e.seq, c = C.ciclo, n = u.length, cls = "sq-" + o.id;
  if (!n) return "";
  const p = (v) => Math.max(0, Math.min(100, v)).toFixed(4);
  const s4 = (v) => v.toFixed(4) + "s";
  let css;
  if (S.modo === "bucle") {
    css = `.${cls}{animation:${cls}-k ${s4(L)} step-end infinite both}@keyframes ${cls}-k{0%{opacity:1}${p(100 / n)}%{opacity:0}100%{opacity:0}}`;
    u.forEach((_, j) => (css += `.${cls}-${j}{animation-delay:${s4(((S.inicio + j * dt) % L) - L)}}`));
    return css;
  }
  css = `.${cls}{animation:${cls}-k ${c}s step-end infinite both}@keyframes ${cls}-k{0%{opacity:1}${p((100 * dt) / c)}%{opacity:0}100%{opacity:0}}`;
  u.forEach((_, j) => (css += `.${cls}-${j}{animation-delay:${s4(S.inicio + j * dt - c)}}`));
  if (S.fin === "queda") {
    const tl = S.inicio + (n - 1) * dt;
    css += `.${cls}-${n - 1}{animation-name:${cls}-f}@keyframes ${cls}-f{0%{opacity:1}${p((100 * (c - tl)) / c)}%{opacity:0}100%{opacity:0}}`;
  }
  return css;
}

// varios cuadros del mismo tamaño, alineados y recortados con la misma caja (si no, la explosión "bailaría")
function unirCuadros(lista) {
  const W = Math.max(...lista.map((c) => c.width)), H = Math.max(...lista.map((c) => c.height));
  const todos = lista.map((c) => {
    if (c.width === W && c.height === H) return c;
    const n = lienzo(W, H);
    n.getContext("2d").drawImage(c, (W - c.width) / 2, (H - c.height) / 2);
    return n;
  });
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (const c of todos) {
    const [a, b, cc, d] = cajaVisible(c);
    x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, cc); y1 = Math.max(y1, d);
  }
  if (x1 <= x0 || y1 <= y0) return todos;
  return todos.map((c) => {
    const r = lienzo(x1 - x0, y1 - y0);
    r.getContext("2d").drawImage(c, -x0, -y0);
    return r;
  });
}

function agregarSecuencia(cuadros, nombre) {
  const id = "nuevo-" + ++nNuevo, c0 = cuadros[0];
  const r = Math.min(420 / c0.width, 300 / c0.height, 1);
  OBJETOS.push({ id, nombre: nombre.slice(0, 20), imagen: true, nuevo: true, secuencia: true, anclado: true, grupo: id + "-ancla", cx: 900, cy: 219 });
  ED.orig[id] = [{ t: 0, o: 1, s: 1, x: 0, y: 0, c: "linear" }];
  ED.est[id] = { img: c0, cuadros, archivo: nombre, escala: 1, dx: 0, dy: 0, claves: null, cache: {}, cacheC: cuadros.map(() => ({})),
    caja: { w: c0.width * r, h: c0.height * r }, seq: { fps: 24, inicio: 1, modo: "una", fin: "oculta", paso: 1 } };
  ED.capas.push({ k: id, bloques: [id + "-ajuste"] });
  dibujarChips();
  seleccionar(id);
  estado(`Secuencia «${nombre}» agregada: ${cuadros.length} cuadros a 24 por segundo, empieza al segundo 1. Arrástrala a su lugar.`);
  programar();
}

async function leerImagen(file, recortar, maximo = 3000) {
  if (!file || !/^image\//.test(file.type)) throw new Error("ese archivo no es una imagen (usa PNG, WebP o JPG)");
  const url = URL.createObjectURL(file);
  try {
    const im = await cargarImagen(url);
    let c = lienzo(im.naturalWidth, im.naturalHeight);
    c.getContext("2d").drawImage(im, 0, 0);
    if (Math.max(c.width, c.height) > maximo) c = reducir(c, (c.width * maximo) / Math.max(c.width, c.height));
    return recortar ? recortarVacio(c) : c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function recortarVacio(c) {
  const [x0, y0, x1, y1] = cajaVisible(c);
  const rec = lienzo(x1 - x0, y1 - y0);
  rec.getContext("2d").drawImage(c, -x0, -y0);
  return rec;
}

// cambia la imagen del objeto elegido
async function cargarArchivo(file) {
  const o = obj(ED.sel), e = ED.est[o.id];
  if (!o.imagen) { estado("Al monto no se le cambia la imagen: se arma con los números. Elige el botón u otro objeto.", true); return; }
  if (o.secuencia) { estado("A una secuencia no se le cambia la imagen: quítala y carga la nueva con «Imagen nueva».", true); return; }
  try {
    const img = await leerImagen(file, !o.fondo);
    if (o.nuevo) {
      const r = Math.min(e.caja.w / img.width, e.caja.h / img.height);
      Object.assign(e, { img, archivo: file.name, cache: {}, caja: { w: img.width * r, h: img.height * r } });
    } else if (o.fondo) {
      Object.assign(e, { img, archivo: file.name, cache: {}, zona: null });
    } else {
      // dónde está el dibujo dentro de la imagen original
      const t = tagImagen(PLANTILLA, o.id);
      const io = await cargarImagen(t.href);
      const co = lienzo(io.naturalWidth, io.naturalHeight);
      co.getContext("2d").drawImage(io, 0, 0);
      const [a0, b0, a1, b1] = cajaVisible(co);
      const r = Math.min(t.w / co.width, t.h / co.height), ox = t.x + (t.w - co.width * r) / 2, oy = t.y + (t.h - co.height * r) / 2;
      Object.assign(e, { img, archivo: file.name, cache: {},
        zona: { x: ox + a0 * r, y: oy + b0 * r, w: (a1 - a0) * r, h: (b1 - b0) * r } });
    }
    dibujarProps();
    dibujarLinea();
    programar();
  } catch (err) {
    estado("No se pudo usar la imagen: " + err.message, true);
  }
}

// ---------------------------------------------------------------- imagen nueva: elemento nuevo o fondo
async function elegirNueva(files) {
  files = files.filter((f) => /^image\//.test(f.type));
  if (!files.length) { estado("Elige imágenes PNG, WebP o JPG.", true); return; }
  try {
    if (files.length === 1) {
      ED.nueva = { img: await leerImagen(files[0], false), archivo: files[0].name };
    } else {
      if (files.length > 150) throw new Error(`son ${files.length} imágenes; el máximo es 150`);
      files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      const cuadros = [];
      for (let i = 0; i < files.length; i++) {
        estado(`Leyendo cuadro ${i + 1} de ${files.length}…`);
        cuadros.push(await leerImagen(files[i], false, 900));
      }
      const nombre = files[0].name.replace(/\.[^.]+$/, "").replace(/[\s_.-]*\d+$/, "") || "secuencia";
      const unidos = unirCuadros(cuadros);
      ED.nueva = { cuadros: unidos, img: unidos[Math.floor(unidos.length / 2)], archivo: nombre };
      estado(`${files.length} cuadros leídos.`);
    }
  } catch (err) {
    estado("No se pudo usar: " + err.message, true);
    return;
  }
  const N = ED.nueva, mini = reducir(N.img, Math.min(N.img.width, 240));
  $("nuevaMini").src = mini.toDataURL("image/png");
  $("nuevaNombre").textContent = N.cuadros
    ? `${N.archivo} · secuencia de ${N.cuadros.length} cuadros (${N.img.width}×${N.img.height}), en orden de nombre`
    : `${N.archivo} (${N.img.width}×${N.img.height})`;
  $("bComoElemento").textContent = N.cuadros ? `＋ Agregar como animación (${N.cuadros.length} cuadros)` : "＋ Agregar como elemento nuevo";
  $("bComoFondo").hidden = !!N.cuadros;
  $("elegirNueva").hidden = false;
}

function agregarElemento(img, archivo) {
  const id = "nuevo-" + ++nNuevo;
  const r = Math.min(420 / img.width, 300 / img.height, 1);
  const nombre = archivo.replace(/\.[^.]+$/, "").slice(0, 20) || "Imagen " + nNuevo;
  OBJETOS.push({ id, nombre, imagen: true, nuevo: true, anclado: true, grupo: id + "-ancla", cx: 900, cy: 219 });
  ED.orig[id] = generar("pop", 0.5, 0.6, 0.12, 1.06, 2, true);
  ED.est[id] = { img, archivo, escala: 1, dx: 0, dy: 0, claves: null, cache: {}, caja: { w: img.width * r, h: img.height * r } };
  ED.capas.push({ k: id, bloques: [id + "-ajuste"] });   // entra al frente
  dibujarChips();
  seleccionar(id);
  estado(`Elemento nuevo «${nombre}» agregado al centro, con un pop-up. Arrástralo a su lugar.`);
  programar();
}

function quitarElemento() {
  const o = obj(ED.sel);
  if (!o || !o.nuevo) return;
  descartarPose();
  OBJETOS.splice(OBJETOS.indexOf(o), 1);
  delete ED.est[o.id];
  delete ED.orig[o.id];
  ED.capas = ED.capas.filter((c) => c.k !== o.id);
  dibujarChips();
  seleccionar(OBJETOS[0].id);
  estado(`Elemento «${o.nombre}» quitado.`);
  programar();
}

function dibujarChips() {
  $("objChips").innerHTML = OBJETOS.map((o) =>
    `<button type="button" class="chip${o.nuevo ? " nuevo" : ""}" data-id="${o.id}">${xml(o.nombre)}</button>`).join("");
}

// ---------------------------------------------------------------- vista previa animada (dentro de un shadow DOM)
function mostrarVista(svg) {
  if (ED.drag) { ED.pendiente = svg; return; }
  ED.pendiente = null;
  const t = tiempoActual();
  if (!ED.raiz) ED.raiz = $("vista").attachShadow({ mode: "open" });
  ED.raiz.innerHTML = "<style>:host{display:block}svg{display:block;width:100%;height:auto}</style>" + svg.replace(/^<\?xml[^>]*>\s*/, "");
  ED.svg = ED.raiz.querySelector("svg");
  ED.anims = ED.svg.getAnimations({ subtree: true });
  irA(t, ED.pausado);
  if (ED.pose) {
    const w = ED.raiz.getElementById(ED.pose.id + "-ajuste");
    if (w) w.setAttribute("transform", transformPose(obj(ED.pose.id), ED.est[ED.pose.id], ED.pose));
  }
}

function tiempoActual() {
  const a = ED.anims[0];
  if (!a || a.currentTime == null) return ED.tVista;
  return (a.currentTime / 1000) % C.ciclo;
}

function irA(t, pausar) {
  if (ED.pose && (!pausar || Math.abs(t - ED.pose.t) > 0.001)) {
    descartarPose();
    estado("La pose sin guardar se descartó (no pulsaste ◆ Marcar fotograma).");
  }
  ED.tVista = Math.max(0, Math.min(C.ciclo - 0.001, t));
  ED.pausado = pausar;
  for (const a of ED.anims) {
    a.currentTime = ED.tVista * 1000;
    if (pausar) a.pause(); else a.play();
  }
  $("bPlay").textContent = pausar ? "▶" : "⏸";
}

function cuadro() {
  const t = tiempoActual();
  $("tiempo").textContent = seg(t);
  $("cabezal").style.left = pc(t) + "%";
  const m = $("marco"), a = $("anclaje"), el = ED.raiz && ED.raiz.getElementById(ED.sel);
  if (el && $("verMarco").checked) {
    const r = el.getBoundingClientRect(), v = m.parentElement.getBoundingClientRect();
    m.hidden = r.width < 2;
    m.classList.toggle("tenue", +getComputedStyle(el).opacity < 0.05);
    Object.assign(m.style, { left: r.left - v.left - 1 + "px", top: r.top - v.top - 1 + "px", width: r.width + "px", height: r.height + "px" });
    const ps = ED.drag && ED.drag.clave ? ED.drag.p : ED.pose && ED.pose.id === ED.sel ? ED.pose : null;
    const pv = ps ? punto(ps.px, ps.py, ED.raiz.getElementById(ED.sel + "-ajuste").getScreenCTM()) : pivoteCapa(obj(ED.sel), el);
    a.hidden = m.hidden;
    Object.assign(a.style, { left: pv.x - v.left + "px", top: pv.y - v.top + "px" });
  } else m.hidden = a.hidden = true;
  requestAnimationFrame(cuadro);
}

// ---------------------------------------------------------------- línea de tiempo
function dibujarLinea() {
  let r = "";
  for (let s = 0; s <= C.ciclo + 1e-6; s += 0.5) {
    const entero = Math.abs(s - Math.round(s)) < 1e-6;
    r += `<span class="marca${entero ? " m1" : ""}" style="left:${pc(s)}%">${entero ? Math.round(s) : ""}</span>`;
  }
  $("regla").innerHTML = r;
  let h = "";
  for (const o of [...OBJETOS].sort((a, b) => zDe(b.id) - zDe(a.id))) {
    const cl = claves(o.id), sel = o.id === ED.sel, e = ED.est[o.id];
    const tramos = visibles(cl).map(([a, b]) => `<div class="tramo" style="left:${pc(a)}%;width:${pc(b - a)}%"></div>`).join("");
    const puntos = cl.map((k, i) => sel
      ? `<div class="rombo${i === ED.clave ? " act" : ""}" data-i="${i}" style="left:${pc(k.t)}%" title="${seg(k.t)}"></div>`
      : `<div class="punto" style="left:${pc(k.t)}%"></div>`).join("");
    const marcas = (e.claves ? "<em>animación propia</em>" : "") + (e.img ? "<em>imagen nueva</em>" : "") + (e.escala !== 1 || e.dx || e.dy ? "<em>escala/posición</em>" : "");
    let seq = "";
    if (o.secuencia) {
      const { L } = tiemposSeq(e), S = e.seq;
      const a = S.modo === "una" ? S.inicio : 0, b = S.modo === "una" ? Math.min(C.ciclo, S.inicio + L) : C.ciclo;
      seq = `<div class="seq" style="left:${pc(a)}%;width:${pc(b - a)}%" title="Cuadros de la secuencia"></div>` +
        (S.modo === "una" && S.fin === "queda" ? `<div class="seq queda" style="left:${pc(b)}%;width:${pc(C.ciclo - b)}%"></div>` : "");
    }
    h += `<div class="carril${sel ? " sel" : ""}" data-id="${o.id}"><div class="eti"><b>${xml(o.nombre)}</b>${marcas}</div>` +
      `<div class="pista">${tramos}${seq}${sel ? curvaSvg(cl) : ""}${puntos}</div></div>`;
  }
  $("carriles").innerHTML = h;
}

function curvaSvg(cl) {
  const N = 300, ss = [];
  for (let i = 0; i <= N; i++) ss.push(valor(cl, (i / N) * C.ciclo));
  const smin = Math.min(0.9, ...ss.map((v) => v.s)), smax = Math.max(1.1, ...ss.map((v) => v.s));
  const ys = (s) => 92 - ((s - smin) / (smax - smin)) * 84;
  const pts = (f) => ss.map((v, i) => `${((i / N) * 1000).toFixed(1)},${f(v).toFixed(1)}`).join(" ");
  return `<svg class="curva" viewBox="0 0 1000 100" preserveAspectRatio="none">` +
    `<line x1="0" x2="1000" y1="${ys(1)}" y2="${ys(1)}" class="uno"/>` +
    `<polyline points="${pts((v) => 92 - v.o * 84)}" class="cop"/><polyline points="${pts((v) => ys(v.s))}" class="cesc"/></svg>`;
}

// ---------------------------------------------------------------- panel del objeto
function seleccionar(id) {
  if (ED.pose && ED.pose.id !== id) descartarPose();
  ED.sel = id;
  ED.capaSel = id;
  ED.clave = -1;
  const cl = ED.orig[id], i = cl.findIndex((k) => k.o > 0.02);
  const emp = i > 0 ? cl[i - 1].t : 0;
  $("pEmp").value = emp.toFixed(2);
  dibujarProps();
  dibujarLinea();
  dibujarCapas();
}

function dibujarProps() {
  const o = obj(ED.sel), e = ED.est[o.id], cl = claves(o.id);
  document.querySelectorAll("#objChips .chip").forEach((b) => b.classList.toggle("act", b.dataset.id === o.id));
  $("objNombre").textContent = o.nombre;
  const tr = visibles(cl);
  $("objInfo").textContent = tr.length
    ? `Aparece a los ${seg(tr[0][0])} · se va a los ${seg(tr[tr.length - 1][1])} · ${cl.length} fotogramas`
    : "No se ve en ningún momento (opacidad 0)";
  $("zonaImagen").hidden = !o.imagen;
  $("imgNombre").textContent = e.img ? `${e.archivo} (${e.img.width}×${e.img.height})` : "Imagen original de la plantilla";
  $("bImgOriginal").disabled = !e.img;
  $("bImgOriginal").hidden = !!o.nuevo;
  $("lblImagen").hidden = !!o.secuencia;
  $("cajaSeq").hidden = !o.secuencia;
  if (o.secuencia) {
    const S = e.seq;
    $("seqFps").value = S.fps; $("seqIni").value = S.inicio; $("seqModo").value = S.modo; $("seqFin").value = S.fin; $("seqPaso").value = S.paso;
    infoSeq(e);
  }
  $("bQuitarElem").hidden = !o.nuevo;
  $("notaImagen").textContent = o.fondo ? "La imagen cubre todo el banner (1800×438); lo que sobre se recorta."
    : o.secuencia ? "Secuencia de cuadros agregada por ti. Ajusta su velocidad abajo, en «Secuencia»."
    : o.nuevo ? "Elemento agregado por ti. Puedes cambiar su imagen o quitarlo."
    : "PNG con fondo transparente. También puedes arrastrarla aquí. Se ajusta sola al tamaño del objeto original.";
  $("escala").value = $("escalaN").value = e.escala;
  $("movX").value = e.dx;
  $("movY").value = e.dy;
  $("modoAnim").textContent = e.claves ? "Animación propia (editada)" : "Animación original de la plantilla";
  $("bAnimOriginal").disabled = !e.claves;
  dibujarTabla();
}

function infoSeq(e) {
  const { u, dt, L } = tiemposSeq(e), S = e.seq;
  $("seqInfo").textContent = `${e.cuadros.length} cuadros · usa ${u.length} · dura ${seg(L)}` +
    (S.modo === "una" ? ` · del ${seg(S.inicio)} al ${seg(Math.min(C.ciclo, S.inicio + L))}` : " · se repite todo el ciclo") +
    (S.modo === "una" && u.length < Math.ceil(e.cuadros.length / S.paso) ? " · ⚠ no alcanzan todos antes de que termine el ciclo" : "");
  $("seqFin").disabled = S.modo !== "una";
  if (e.peso) $("seqPeso").textContent = Math.round(e.peso / 1024) + " KB";
}

function dibujarTabla() {
  const cl = claves(ED.sel);
  const opc = (v) => {
    const l = CURVAS.some(([c]) => c === v) ? CURVAS : [...CURVAS, [v, "Personalizada"]];
    return l.map(([c, n]) => `<option value="${c}"${c === v ? " selected" : ""}>${n}</option>`).join("");
  };
  const num = (i, k, v, st) => `<input type="number" data-i="${i}" data-k="${k}" value="${+(+v).toFixed(3)}" step="${st}">`;
  $("tablaClaves").innerHTML = cl.map((k, i) =>
    `<tr data-i="${i}" class="${i === ED.clave ? "act" : ""}"><td>${i + 1}</td><td>${num(i, "t", k.t, 0.05)}</td><td>${num(i, "s", k.s, 0.01)}</td>` +
    `<td>${num(i, "o", k.o, 0.1)}</td><td>${num(i, "x", k.x, 1)}</td><td>${num(i, "y", k.y, 1)}</td>` +
    `<td><select data-i="${i}" data-k="c">${opc(k.c)}</select></td></tr>`).join("");
  $("bMenosClave").disabled = $("bBorrar").disabled = ED.clave < 0;
}

function cambiado() {
  dibujarLinea();
  programar();
}

function ordenarClaves(k) {
  const cl = propias(ED.sel);
  cl.sort((a, b) => a.t - b.t);
  ED.clave = cl.indexOf(k);
}

function conectar() {
  $("objChips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (b) seleccionar(b.dataset.id); });
  $("bPlay").addEventListener("click", () => irA(tiempoActual(), !ED.pausado));
  $("bInicio").addEventListener("click", () => irA(0, ED.pausado));
  document.addEventListener("keydown", (ev) => {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (ev.code === "Space" && document.activeElement.tagName !== "BUTTON") {
      ev.preventDefault();
      irA(tiempoActual(), !ED.pausado);
    } else if (ev.key === "Delete" || ev.key === "Backspace") {
      ev.preventDefault();
      borrarClave();
    } else if (ev.key === "Escape" && ED.pose) {
      descartarPose();
      estado("Pose descartada.");
    }
  });

  // imagen
  $("fImagen").addEventListener("change", (ev) => { cargarArchivo(ev.target.files[0]); ev.target.value = ""; });
  const zona = $("panelObjeto");
  zona.addEventListener("dragover", (ev) => { ev.preventDefault(); zona.classList.add("soltar"); });
  zona.addEventListener("dragleave", () => zona.classList.remove("soltar"));
  zona.addEventListener("drop", (ev) => { ev.preventDefault(); zona.classList.remove("soltar"); cargarArchivo(ev.dataTransfer.files[0]); });
  $("bImgOriginal").addEventListener("click", () => {
    Object.assign(ED.est[ED.sel], { img: null, archivo: "", cache: {}, zona: null });
    dibujarProps(); cambiado();
  });

  // escala y posición
  const ponerEscala = (v) => {
    ED.est[ED.sel].escala = Math.max(0.1, Math.min(4, +v || 1));
    $("escala").value = $("escalaN").value = ED.est[ED.sel].escala;
    cambiado();
  };
  $("escala").addEventListener("input", (ev) => ponerEscala(ev.target.value));
  $("escalaN").addEventListener("change", (ev) => ponerEscala(ev.target.value));
  $("movX").addEventListener("input", (ev) => { ED.est[ED.sel].dx = +ev.target.value || 0; cambiado(); });
  $("movY").addEventListener("input", (ev) => { ED.est[ED.sel].dy = +ev.target.value || 0; cambiado(); });
  $("bCentrar").addEventListener("click", () => { Object.assign(ED.est[ED.sel], { escala: 1, dx: 0, dy: 0 }); dibujarProps(); cambiado(); });

  // animación automática
  $("bAplicar").addEventListener("click", () => {
    const n = (id, d) => (isNaN(parseFloat($(id).value)) ? d : parseFloat($(id).value));
    ED.est[ED.sel].claves = generar($("pTipo").value, n("pEmp", 0), Math.max(0.1, n("pDur", 0.6)), n("pReb", 0.12),
      n("pTam", 1.06), n("pCada", 2), $("pSalida").checked);
    ED.clave = -1;
    dibujarProps(); cambiado();
  });
  $("bAnimOriginal").addEventListener("click", () => { ED.est[ED.sel].claves = null; ED.clave = -1; dibujarProps(); cambiado(); });

  // tabla de fotogramas
  const tabla = $("tablaClaves");
  tabla.addEventListener("input", (ev) => {
    const el = ev.target, i = +el.dataset.i, k = el.dataset.k;
    if (!k || k === "t") return;
    const cl = propias(ED.sel);
    cl[i][k] = k === "c" ? el.value : +el.value || 0;
    $("modoAnim").textContent = "Animación propia (editada)";
    $("bAnimOriginal").disabled = false;
    cambiado();
  });
  tabla.addEventListener("change", (ev) => {
    const el = ev.target;
    if (el.dataset.k !== "t") return;
    const cl = propias(ED.sel), k = cl[+el.dataset.i];
    k.t = r3(Math.max(0, Math.min(C.ciclo, +el.value || 0)));
    ordenarClaves(k);
    dibujarProps(); cambiado();
  });
  tabla.addEventListener("click", (ev) => {
    const tr = ev.target.closest("tr");
    if (!tr) return;
    ED.clave = +tr.dataset.i;
    tabla.querySelectorAll("tr").forEach((f) => f.classList.toggle("act", f === tr));
    $("bMenosClave").disabled = $("bBorrar").disabled = false;
    if (ev.target.tagName === "TD") irA(claves(ED.sel)[ED.clave].t, true);
    dibujarLinea();
  });
  $("bMasClave").addEventListener("click", marcarAqui);
  $("bMarcar").addEventListener("click", marcarAqui);
  conectarMano();
  const lista = $("listaCapas");
  lista.addEventListener("click", (ev) => {
    const li = ev.target.closest("li");
    if (!li) return;
    const b = ev.target.closest("button");
    if (b) { moverCapa(li.dataset.k, +b.dataset.a); return; }
    if (obj(li.dataset.k)) seleccionar(li.dataset.k);
    else { ED.capaSel = li.dataset.k; dibujarCapas(); }
  });
  lista.addEventListener("dragstart", (ev) => { ED.capaArr = ev.target.closest("li").dataset.k; ev.dataTransfer.effectAllowed = "move"; });
  lista.addEventListener("dragover", (ev) => {
    const li = ev.target.closest("li");
    if (!li || !ED.capaArr) return;
    ev.preventDefault();
    lista.querySelectorAll("li").forEach((x) => x.classList.toggle("sobre", x === li));
  });
  lista.addEventListener("drop", (ev) => {
    ev.preventDefault();
    const li = ev.target.closest("li");
    if (li && ED.capaArr) moverCapa(ED.capaArr, String(zDe(li.dataset.k)));
    ED.capaArr = null;
  });
  lista.addEventListener("dragend", () => { ED.capaArr = null; lista.querySelectorAll("li").forEach((x) => x.classList.remove("sobre")); });
  $("bAlFrente").addEventListener("click", () => moverCapa(ED.capaSel, "frente"));
  $("bAlFondo").addEventListener("click", () => moverCapa(ED.capaSel, "fondo"));
  $("bSubir").addEventListener("click", () => moverCapa(ED.capaSel, 1));
  $("bBajar").addEventListener("click", () => moverCapa(ED.capaSel, -1));
  $("bMenosClave").addEventListener("click", borrarClave);
  $("bBorrar").addEventListener("click", borrarClave);
  $("bQuitarElem").addEventListener("click", quitarElemento);
  $("fNueva").addEventListener("change", (ev) => { elegirNueva([...ev.target.files]); ev.target.value = ""; });
  $("bComoElemento").addEventListener("click", () => {
    $("elegirNueva").hidden = true;
    if (ED.nueva.cuadros) agregarSecuencia(ED.nueva.cuadros, ED.nueva.archivo);
    else agregarElemento(recortarVacio(ED.nueva.img), ED.nueva.archivo);
  });
  const leerSeq = () => {
    const e = ED.est[ED.sel];
    if (!e || !e.seq) return;
    const n = (id, d, a, b) => Math.max(a, Math.min(b, isNaN(parseFloat($(id).value)) ? d : parseFloat($(id).value)));
    Object.assign(e.seq, { fps: n("seqFps", 24, 1, 60), inicio: n("seqIni", 0, 0, C.ciclo - 0.05), modo: $("seqModo").value,
      fin: $("seqFin").value, paso: +$("seqPaso").value || 1 });
    infoSeq(e);
    cambiado();
  };
  ["seqFps", "seqIni"].forEach((id) => $(id).addEventListener("input", leerSeq));
  ["seqModo", "seqFin", "seqPaso"].forEach((id) => $(id).addEventListener("change", leerSeq));
  $("bComoFondo").addEventListener("click", () => {
    $("elegirNueva").hidden = true;
    Object.assign(ED.est["fondo-fijo"], { img: ED.nueva.img, archivo: ED.nueva.archivo, cache: {}, zona: null });
    seleccionar("fondo-fijo");
    estado("Fondo cambiado. Para volver al de la plantilla elige «Fondo» y pulsa «Volver a la original».");
    programar();
  });
  $("bNuevaCancelar").addEventListener("click", () => ($("elegirNueva").hidden = true));

  // línea de tiempo: arrastrar el cabezal, elegir objeto y mover fotogramas
  const linea = $("linea");
  const tEn = (ev) => {
    const r = $("regla").getBoundingClientRect();
    return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * C.ciclo;
  };
  linea.addEventListener("pointerdown", (ev) => {
    const rombo = ev.target.closest(".rombo"), carril = ev.target.closest(".carril");
    if (rombo) {
      ED.clave = +rombo.dataset.i;
      ED.arrI = ED.clave;
      linea.setPointerCapture(ev.pointerId);
      irA(claves(ED.sel)[ED.clave].t, true);
      dibujarProps(); dibujarLinea();
      ev.preventDefault();
      return;
    }
    if (carril && carril.dataset.id !== ED.sel) seleccionar(carril.dataset.id);
    if (ev.target.closest(".pista") || ev.target.closest("#regla")) {
      ED.scrub = true;
      linea.setPointerCapture(ev.pointerId);
      irA(tEn(ev), true);
    }
  });
  linea.addEventListener("pointermove", (ev) => {
    if (ED.arrI != null && !ED.arr) ED.arr = propias(ED.sel)[ED.arrI];
    if (ED.arr) {
      ED.arr.t = r3(ev.altKey ? tEn(ev) : Math.round(tEn(ev) * 20) / 20);
      ordenarClaves(ED.arr);
      irA(ED.arr.t, true);
      dibujarLinea(); dibujarTabla();
    } else if (ED.scrub) irA(tEn(ev), true);
  });
  const soltar = () => {
    if (ED.arr) { ED.arr = null; dibujarProps(); cambiado(); }
    ED.arrI = null;
    ED.scrub = false;
  };
  linea.addEventListener("pointerup", soltar);
  linea.addEventListener("pointercancel", soltar);
}

// ---------------------------------------------------------------- mover y escalar a mano en la vista (como en After Effects)
// valores que tiene la capa en este momento (lo que realmente se ve, con sus curvas)
function estadoCapa(el) {
  const cs = getComputedStyle(el);
  const m = new DOMMatrix(cs.transform === "none" ? undefined : cs.transform);
  return { s: r3(Math.hypot(m.a, m.b)), x: r3(m.e), y: r3(m.f), o: r3(+cs.opacity) };
}

function punto(x, y, ctm) {
  const p = ED.svg.createSVGPoint();
  p.x = x; p.y = y;
  return p.matrixTransform(ctm);
}

// punto fijo al escalar la animación (el ancla del objeto)
function pivoteCapa(o, el) {
  if (o.anclado) return punto(0, 0, el.getScreenCTM());
  const b = el.getBBox();
  return punto(b.x + b.width / 2, b.y + b.height / 2, el.getScreenCTM());
}

const modoMano = () => document.querySelector("input[name=modoMano]:checked").value;

function marcar(id, t, v) {
  const cl = propias(id);
  let k = cl.find((q) => Math.abs(q.t - t) < 0.03);
  if (k) Object.assign(k, { s: v.s, x: v.x, y: v.y, o: v.o });
  else { k = { t, o: v.o, s: v.s, x: v.x, y: v.y, c: "ease-in-out" }; cl.push(k); }
  ordenarClaves(k);
}

function borrarClave() {
  const cl = claves(ED.sel);
  if (ED.clave < 0 || ED.clave >= cl.length) { estado("Elige primero un fotograma (clic en un ◆ de la línea de tiempo o en una fila).", true); return; }
  if (cl.length <= 1) { estado("Tiene que quedar al menos un fotograma.", true); return; }
  const lista = propias(ED.sel), t = lista[ED.clave].t;
  lista.splice(ED.clave, 1);
  ED.clave = -1;
  estado(`Fotograma de los ${seg(t)} borrado.`);
  dibujarProps(); cambiado();
}

// La pose se muestra moviendo el grupo que envuelve al objeto (un atributo SVG que todo navegador redibuja al tiro),
// sin tocar su animación: así se ve en vivo y no depende de cómo cada navegador maneja las animaciones en pausa.
// p.bx/by/bs = lo que la animación tiene en ese momento; p.x/y/s = la pose nueva; p.px/py = el ancla (punto fijo al escalar).
function transformPose(o, e, p) {
  const k = p.s / Math.max(0.001, p.bs);
  return `${transformBase(o, e)} translate(${f1(p.px + p.x - p.bx)} ${f1(p.py + p.y - p.by)}) scale(${r3(k)}) translate(${f1(-p.px)} ${f1(-p.py)})`;
}

function avisoPose(si) {
  $("bMarcar").classList.toggle("pendiente", si);
  $("bMarcar").textContent = si ? "◆ Marcar fotograma (pose sin guardar)" : "◆ Marcar fotograma";
}

function descartarPose() {
  if (!ED.pose) return;
  const id = ED.pose.id, w = ED.raiz && ED.raiz.getElementById(id + "-ajuste");
  ED.pose = null;
  if (w && ED.est[id]) w.setAttribute("transform", transformBase(obj(id), ED.est[id]));
  avisoPose(false);
}

function marcarAqui() {
  const el = ED.raiz && ED.raiz.getElementById(ED.sel);
  if (!el) return;
  let t, v;
  if (ED.pose && ED.pose.id === ED.sel) {
    ({ t } = ED.pose);
    v = { x: ED.pose.x, y: ED.pose.y, s: ED.pose.s, o: ED.pose.o };
    ED.pose = null;
    avisoPose(false);
  } else {
    t = r3(tiempoActual());
    irA(t, true);
    v = estadoCapa(el);
  }
  marcar(ED.sel, t, v);
  estado(`◆ Fotograma marcado a los ${seg(t)} (${obj(ED.sel).nombre}): X ${v.x} · Y ${v.y} · escala ${v.s.toFixed(2)}`);
  dibujarProps(); cambiado();
}

function empezarMano(ev, tipo) {
  const o = obj(ED.sel), e = ED.est[o.id];
  const el = ED.raiz.getElementById(o.id), w = ED.raiz.getElementById(o.id + "-ajuste");
  if (!el || !w) return;
  ev.preventDefault();
  const t = r3(tiempoActual());
  irA(t, true);
  const d = { tipo, el, w, o, e, t, x0: ev.clientX, y0: ev.clientY, cambio: false, ev: null, raf: 0,
    k: C.viewbox[0] / ED.svg.getBoundingClientRect().width, clave: modoMano() === "clave" };
  if (d.clave) {
    // se parte de la pose sin guardar (si hay) o de lo que se ve en este momento
    if (ED.pose && ED.pose.id === o.id) d.p = { ...ED.pose };
    else {
      descartarPose();
      const v = estadoCapa(el);
      let px = o.cx + v.x, py = o.cy + v.y;
      if (!o.anclado) { const b = el.getBBox(); px = b.x + b.width / 2 + v.x; py = b.y + b.height / 2 + v.y; }
      d.p = { id: o.id, t, o: v.o, bx: v.x, by: v.y, bs: v.s, x: v.x, y: v.y, s: v.s, px, py };
      if (v.o < 0.05) estado("Ojo: en este momento el objeto es invisible (opacidad 0). Ve a un tiempo donde se vea.", true);
    }
    d.piv = punto(d.p.px, d.p.py, w.getScreenCTM());
  } else {
    descartarPose();
    d.b = { dx: e.dx, dy: e.dy, s: e.escala };
    d.piv = punto(o.cx + e.dx, o.cy + e.dy, ED.svg.getScreenCTM());
  }
  d.r0 = Math.hypot(ev.clientX - d.piv.x, ev.clientY - d.piv.y) || 1;
  ED.drag = d;
  document.body.classList.add("arrastrando");
}

// los movimientos del mouse se juntan y se dibujan una vez por cuadro de pantalla
function moverMano(ev) {
  const d = ED.drag;
  if (!d) return;
  d.ev = ev;
  if (!d.raf) d.raf = requestAnimationFrame(() => { d.raf = 0; if (d.ev) aplicarMano(d, d.ev); });
}

function aplicarMano(d, ev) {
  d.ev = null;
  let dx = (ev.clientX - d.x0) * d.k, dy = (ev.clientY - d.y0) * d.k;
  if (Math.abs(ev.clientX - d.x0) + Math.abs(ev.clientY - d.y0) > 2) d.cambio = true;
  if (!d.cambio) return;
  if (ev.shiftKey && d.tipo === "mover") { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
  const ratio = Math.hypot(ev.clientX - d.piv.x, ev.clientY - d.piv.y) / d.r0;
  if (d.clave) {
    const p = d.p, q = ED.pose && ED.pose.id === p.id ? ED.pose : p;   // punto de partida de este arrastre
    if (!d.ini) d.ini = { x: q.x, y: q.y, s: q.s };
    if (d.tipo === "mover") { p.x = Math.round(d.ini.x + dx / d.e.escala); p.y = Math.round(d.ini.y + dy / d.e.escala); }
    else p.s = r3(Math.max(0.05, d.ini.s * ratio));
    d.w.setAttribute("transform", transformPose(d.o, d.e, p));
    estado(`${seg(d.t)} · X ${p.x} · Y ${p.y} · escala ${p.s.toFixed(2)}`);
  } else {
    if (d.tipo === "mover") Object.assign(d.e, { dx: Math.round(d.b.dx + dx), dy: Math.round(d.b.dy + dy) });
    else d.e.escala = r3(Math.max(0.05, d.b.s * ratio));
    d.w.setAttribute("transform", transformBase(d.o, d.e));
    $("escala").value = $("escalaN").value = d.e.escala;
    $("movX").value = d.e.dx;
    $("movY").value = d.e.dy;
    estado(`Todo el objeto · X ${d.e.dx} · Y ${d.e.dy} · escala ${d.e.escala.toFixed(2)}`);
  }
}

function soltarMano() {
  const d = ED.drag;
  if (!d) return;
  if (d.raf) { cancelAnimationFrame(d.raf); d.raf = 0; }
  if (d.ev) aplicarMano(d, d.ev);          // el último movimiento que quedó pendiente
  ED.drag = null;
  document.body.classList.remove("arrastrando");
  if (d.clave) {
    if (d.cambio) {
      // queda como pose sin guardar: solo se vuelve fotograma con «Marcar fotograma»
      ED.pose = { ...d.p };
      avisoPose(true);
      estado(`Pose sin guardar a los ${seg(d.t)}: X ${d.p.x} · Y ${d.p.y} · escala ${d.p.s.toFixed(2)} — pulsa ◆ Marcar fotograma para guardarla (Esc la descarta).`);
    }
  } else if (d.cambio) {
    dibujarProps(); cambiado();
  }
  if (ED.pendiente) mostrarVista(ED.pendiente);
}

function conectarMano() {
  const objetoEn = (x, y) => {
    for (const n of ED.raiz.elementsFromPoint(x, y)) {
      for (let p = n; p && p !== ED.svg; p = p.parentNode) {
        const o = p.id && obj(p.id);
        if (o && !o.fondo && (+getComputedStyle(p).opacity > 0.05 || (ED.pose && ED.pose.id === o.id))) return o.id;
      }
    }
    return null;
  };
  $("vista").addEventListener("pointerdown", (ev) => {
    if (!ED.raiz) return;
    const id = objetoEn(ev.clientX, ev.clientY);
    if (!id) return;
    if (id !== ED.sel) seleccionar(id);
    empezarMano(ev, "mover");
  });
  $("marco").addEventListener("pointerdown", (ev) => empezarMano(ev, ev.target.classList.contains("asa") ? "escalar" : "mover"));
  window.addEventListener("pointermove", moverMano);
  window.addEventListener("pointerup", soltarMano);
  window.addEventListener("pointercancel", soltarMano);
}
