// SVGneitor 3000 — objetos del banner: cambiar la imagen, escalar, mover y animar por fotogramas con línea de tiempo.
// Usa lo que ya cargó app.js (C, PLANTILLA, nivel, aDatos, reducir, lienzo, programar, cargarImagen).
"use strict";

const OBJETOS = [
  { id: "boton-jugar", nombre: "Botón Jugar", imagen: true },
  { id: "pozo", nombre: "Monto", imagen: false },
  { id: "millones", nombre: "Millones", imagen: true },
  { id: "auto", nombre: "Auto", imagen: true },
  { id: "regalos-derecha", nombre: "Regalos", imagen: true },
  { id: "logo", nombre: "Logo", imagen: true },
  { id: "fondo-fijo", nombre: "Fondo", imagen: true, fondo: true },
];
let nNuevo = 0;
const CURVAS = [
  ["ease-in-out", "Suave"], ["ease-out", "Frena al llegar"], ["ease-in", "Acelera"], ["linear", "Lineal"],
  ["cubic-bezier(.34,1.56,.64,1)", "Con rebote"], ["step-end", "Salto (sin transición)"], ["ease", "Normal"],
];
const ED = { sel: "boton-jugar", pista: "s", clave: -1, foco: "elemento", deshacer: [], orig: {}, origP: {}, est: {}, anims: [], pausado: false, tVista: 0, raiz: null, svg: null };
// cada propiedad tiene su propia línea de animación, con sus fotogramas y curvas (como en After Effects)
const PROPS = [
  { k: "s", n: "Escala", def: 1, paso: 0.01, cls: "cesc", ver: (v) => v.toFixed(2).replace(".", ",") },
  { k: "o", n: "Opacidad", def: 1, paso: 0.1, cls: "cop", ver: (v) => Math.round(v * 100) + " %" },
  { k: "x", n: "Posición X", def: 0, paso: 1, cls: "cx", ver: (v) => Math.round(v) + " px" },
  { k: "y", n: "Posición Y", def: 0, paso: 1, cls: "cy", ver: (v) => Math.round(v) + " px" },
];
const prop = (k) => PROPS.find((p) => p.k === k);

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
    fijarOrig(o.id, regla ? leerKeyframes(css, regla[1], def) : [{ t: 0, o: 1, s: 1, x: 0, y: 0, c: "linear" }]);
    const ancla = PLANTILLA.match(new RegExp('<g id="' + o.id + '-ancla" transform="translate\\(([-\\d.]+) ([-\\d.]+)\\)"'));
    if (ancla) Object.assign(o, { grupo: o.id + "-ancla", cx: +ancla[1], cy: +ancla[2], anclado: true });
    else {
      const t = tagImagen(PLANTILLA, o.id);
      Object.assign(o, { grupo: o.id, cx: t ? t.x + t.w / 2 : 900, cy: t ? t.y + t.h / 2 : 219, anclado: false });
    }
    ED.est[o.id] = { img: null, archivo: "", escala: 1, dx: 0, dy: 0, pistas: null, cache: {} };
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

// ---------------------------------------------------------------- fotogramas: una lista {t, v, c} por propiedad
// Separa una animación de fotogramas combinados ({t,o,s,x,y,c}) en una línea por propiedad, sin los fotogramas
// que no cambian nada en esa propiedad (los que quedan en medio de dos con el mismo valor).
function aPistas(cl) {
  const P = {}, igual = (a, b) => Math.abs(a - b) < 1e-6;
  for (const { k, def } of PROPS) {
    const l = (cl.length ? cl : [{ t: 0, [k]: def, c: "linear" }]).map((q) => ({ t: q.t, v: q[k], c: q.c }));
    let r = l.filter((q, i) => i === 0 || i === l.length - 1 || !(igual(q.v, l[i - 1].v) && igual(q.v, l[i + 1].v)));
    if (r.every((q) => igual(q.v, r[0].v))) r = [r[0]];
    P[k] = r;
  }
  return P;
}
function fijarOrig(id, cl) {
  ED.orig[id] = cl;
  ED.origP[id] = aPistas(cl);
}
const pistas = (id) => ED.est[id].pistas || ED.origP[id];
const pista = (id, k = ED.pista) => pistas(id)[k];
const contarClaves = (P) => PROPS.reduce((n, p) => n + P[p.k].length, 0);

// ---------------------------------------------------------------- curvas y suavizado (como el «Easy Ease» de After)
// Cada tramo entre dos fotogramas tiene una curva cubic-bezier(x1,y1,x2,y2): (x1,y1) es cómo sale del fotograma de la
// izquierda y (x2,y2) cómo llega al de la derecha. Suavizar un fotograma = salir y llegar con velocidad cero.
const BEZ = { linear: [0, 0, 1, 1], ease: [0.25, 0.1, 0.25, 1], "ease-in": [0.42, 0, 1, 1], "ease-out": [0, 0, 0.58, 1], "ease-in-out": [0.42, 0, 0.58, 1] };
function aBezier(c) {
  if (BEZ[c]) return [...BEZ[c]];
  const m = /cubic-bezier\(([^)]+)\)/.exec(c || "");
  if (m) { const v = m[1].split(",").map(Number); if (v.length === 4 && v.every(isFinite)) return v; }
  return [0, 0, 1, 1];
}
function deBezier(v) {
  const r = v.map((x) => Math.round(x * 1000) / 1000);
  for (const [k, b] of Object.entries(BEZ)) if (b.every((x, i) => Math.abs(x - r[i]) < 1e-3)) return k;
  return `cubic-bezier(${r.join(",")})`;
}
function facil(c, u) {
  if (c === "linear") return u;
  if (c === "step-end") return 0;
  const [x1, y1, x2, y2] = aBezier(c);
  const bz = (s, a, b) => 3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s;
  let lo = 0, hi = 1, s = u;
  for (let i = 0; i < 24; i++) { s = (lo + hi) / 2; if (bz(s, x1, x2) < u) lo = s; else hi = s; }
  return bz(s, y1, y2);
}
const llegaSuave = (cl, i) => i > 0 && cl[i - 1].c !== "step-end" && (aBezier(cl[i - 1].c)[2] < 0.999 || aBezier(cl[i - 1].c)[3] < 0.999);
const saleSuave = (cl, i) => i < cl.length - 1 && cl[i].c !== "step-end" && (aBezier(cl[i].c)[0] > 0.001 || aBezier(cl[i].c)[1] > 0.001);

function suavizar(p, i, modo, fuerza) {
  const cl = propias(ED.sel)[p], k = cl[i];
  if (!k) return;
  const f = Math.max(0.05, Math.min(0.95, fuerza));
  const entrada = modo === "ambos" || modo === "entrada" || modo === "lineal";
  const salida = modo === "ambos" || modo === "salida" || modo === "lineal";
  if (entrada && i > 0) {
    const b = aBezier(cl[i - 1].c);
    [b[2], b[3]] = modo === "lineal" ? [1, 1] : [1 - f, 1];
    cl[i - 1].c = deBezier(b);
  }
  if (salida && i < cl.length - 1) {
    const b = aBezier(k.c);
    [b[0], b[1]] = modo === "lineal" ? [0, 0] : [f, 0];
    k.c = deBezier(b);
  }
}

function nombreCurva(v) {
  const b = aBezier(v), sale = b[0] > 0.001 && Math.abs(b[1]) < 0.001, llega = b[2] < 0.999 && Math.abs(b[3] - 1) < 0.001;
  if (b[1] > 1 || b[1] < 0 || b[3] > 1 || b[3] < 0) return "Personalizada";
  return sale && llega ? "Suavizado" : sale ? "Suave al salir" : llega ? "Suave al llegar" : "Personalizada";
}
// las líneas propias del objeto (si todavía usa la animación original, se copia para editarla)
function propias(id) {
  const e = ED.est[id];
  if (!e.pistas) {
    const o = ED.origP[id];
    e.pistas = Object.fromEntries(PROPS.map(({ k }) => [k, o[k].map((q) => ({ ...q }))]));
  }
  return e.pistas;
}

function valorP(L, t, def) {
  if (!L || !L.length) return def;
  if (t <= L[0].t) return L[0].v;
  for (let i = 0; i < L.length - 1; i++) {
    const a = L[i], b = L[i + 1];
    if (t <= b.t) {
      if (a.c === "step-end" || b.t === a.t) return a.v;
      return a.v + (b.v - a.v) * facil(a.c, (t - a.t) / (b.t - a.t));
    }
  }
  return L[L.length - 1].v;
}

function valor(id, t) {
  const P = pistas(id), r = {};
  for (const p of PROPS) r[p.k] = valorP(P[p.k], t, p.def);
  return r;
}

function visibles(id) {
  const N = 440, tramos = [], L = pistas(id).o;
  let ini = null;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * C.ciclo, ve = valorP(L, t, 1) > 0.02;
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
  // Escala y opacidad van en la capa del objeto; X e Y en dos grupos que la envuelven (#id-px y #id-py),
  // porque en CSS la posición y la escala son la misma propiedad (transform) y si no, no se podrían animar por separado.
  for (const o of OBJETOS) {
    const P = o.nuevo ? pistas(o.id) : ED.est[o.id].pistas;
    if (!P) continue;
    const an = (k) => `svgn-${o.id}-${k} ${C.ciclo}s linear infinite both`;
    css += ` #${o.id}{animation:${an("s")},${an("o")};${o.anclado ? "" : "transform-box:fill-box;transform-origin:center;"}}` +
      ` #${o.id}-px{animation:${an("x")}} #${o.id}-py{animation:${an("y")}}` +
      kfCss(`svgn-${o.id}-s`, P.s, (v) => `transform:scale(${v})`) + kfCss(`svgn-${o.id}-o`, P.o, (v) => `opacity:${v}`) +
      kfCss(`svgn-${o.id}-x`, P.x, (v) => `transform:translate(${v}px,0px)`) + kfCss(`svgn-${o.id}-y`, P.y, (v) => `transform:translate(0px,${v}px)`);
  }
  return css;
}

function kfCss(nombre, L, decl) {
  const l = [...L].sort((a, b) => a.t - b.t);
  const p = (t) => Math.max(0, Math.min(100, pc(t))).toFixed(3);
  const reg = (q, k) => `${q}%{${decl(r3(k.v))};animation-timing-function:${k.c}}`;
  const kf = [];
  if (l[0].t > 0) kf.push(reg("0", l[0]));
  for (const k of l) kf.push(reg(p(k.t), k));
  if (l[l.length - 1].t < C.ciclo) kf.push(reg("100", l[l.length - 1]));
  return `@keyframes ${nombre}{${kf.join("")}}`;
}

// mete la capa del objeto dentro de los grupos que mueven en X y en Y
function anidar(svg, id) {
  const r = rangoG(svg, id);
  if (!r) return svg;
  return svg.slice(0, r[0]) + `<g id="${id}-px"><g id="${id}-py">` + svg.slice(r[0], r[1]) + "</g></g>" + svg.slice(r[1]);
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
      svg = svg.slice(0, fin) + `<g id="${o.id}-ancla" transform="translate(${o.cx} ${o.cy})"><g id="${o.id}-px"><g id="${o.id}-py"><g id="${o.id}" class="layer">` +
        interior + `</g></g></g></g>\n` + svg.slice(fin);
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
    if (!o.nuevo && e.pistas) svg = anidar(svg, o.id);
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
      if (!c.oculta) partes.push(svg.slice(r[0], r[1]));   // una capa eliminada (oculta) no va en el banner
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

// en un banner en blanco, las partes de la plantilla Kino (ocultas) no se muestran en la lista ni en los botones
const listada = (c) => !(ED.blanco && c.oculta && c.k !== "fondo-fijo" && !(obj(c.k) && obj(c.k).nuevo));

function dibujarCapas() {
  const L = ED.capas;
  $("listaCapas").innerHTML = L.map((c, i) => {
    if (!listada(c)) return "";
    const fondo = c.k === "fondo-fijo";
    return `<li class="capa${c.k === ED.capaSel ? " act" : ""}${c.plantilla ? " plantilla" : ""}${obj(c.k) && obj(c.k).nuevo ? " nueva" : ""}${c.oculta ? " oculta" : ""}" ` +
      `data-k="${c.k}">${fondo ? "" : `<span class="asa-capa" title="Arrastra para cambiar el orden">⠿</span>`}<span class="z">${L.slice(0, i + 1).filter(listada).length}</span>` +
      `<span class="n">${xml(nombreCapa(c))}${fondo && c.oculta ? " (vacío: carga una imagen como fondo)" : ""}</span>` +
      (fondo ? `<span class="candado" title="El fondo queda siempre atrás">🔒</span>`
        : `<button type="button" data-ver="1" title="${c.oculta ? "Volver a ponerla en el banner" : "Sacarla del banner (como Supr)"}">${c.oculta ? "🚫" : "👁"}</button>`) + `</li>`;
  }).reverse().join("");
}

// Capas: se arrastran fila sobre fila (con el mouse o el dedo) y las demás se corren para hacerle espacio.
// La lista se ve al revés que ED.capas: arriba = al frente = el último del arreglo.
function conectarCapas() {
  const lista = $("listaCapas");
  let A = null;
  lista.addEventListener("pointerdown", (ev) => {
    const li = ev.target.closest("li");
    if (!li || ev.button !== 0 || ev.target.closest("button")) return;
    A = { li, k: li.dataset.k, y0: ev.clientY, activo: false };
  });
  window.addEventListener("pointermove", (ev) => {
    if (!A) return;
    const dy = ev.clientY - A.y0;
    if (!A.activo) {
      if (Math.abs(dy) < 5) return;
      if (A.k === "fondo-fijo") { estado("El fondo siempre queda atrás de todo.", true); A = null; return; }
      const items = [...lista.children];
      Object.assign(A, { activo: true, items, di: items.indexOf(A.li), h: A.li.getBoundingClientRect().height,
        max: items.length - 1 - (items[items.length - 1].dataset.k === "fondo-fijo" ? 1 : 0) });
      A.li.classList.add("arrastrando");
      lista.classList.add("ordenando");
    }
    ev.preventDefault();
    A.ti = Math.max(0, Math.min(A.max, A.di + Math.round(dy / A.h)));
    A.li.style.transform = `translateY(${dy}px)`;
    A.items.forEach((x, j) => {
      if (x === A.li) return;
      const corre = A.ti > A.di ? (j > A.di && j <= A.ti ? -A.h : 0) : (j >= A.ti && j < A.di ? A.h : 0);
      x.style.transform = corre ? `translateY(${corre}px)` : "";
    });
  });
  const soltar = () => {
    if (!A) return;
    const a = A;
    A = null;
    if (!a.activo) return;
    lista.classList.remove("ordenando");
    ED.sinClic = true;   // el clic que llega después de soltar no cuenta
    setTimeout(() => (ED.sinClic = false), 50);
    if (a.ti === undefined || a.ti === a.di) { dibujarCapas(); return; }
    const orden = a.items.map((x) => x.dataset.k);
    orden.splice(a.ti, 0, orden.splice(a.di, 1)[0]);
    const sinLista = ED.capas.filter((c) => !orden.includes(c.k));   // ocultas que no se listan: quedan atrás
    ED.capas = [...sinLista, ...orden.reverse().map((k) => ED.capas.find((c) => c.k === k))];
    if (ED.capas.some((c) => c.k === "fondo-fijo")) ED.capas = [ED.capas.find((c) => c.k === "fondo-fijo"), ...ED.capas.filter((c) => c.k !== "fondo-fijo")];
    const j = zDe(a.k), L = ED.capas, min = L[0].k === "fondo-fijo" ? 1 : 0;
    estado(`«${nombreCapa(L[j])}» ahora es la capa ${j + 1} de ${L.length} (${j === L.length - 1 ? "al frente" : j === min ? "lo más atrás" : "en medio"}).`);
    dibujarCapas(); cambiado();
  };
  window.addEventListener("pointerup", soltar);
  window.addEventListener("pointercancel", soltar);
  lista.addEventListener("click", (ev) => {
    if (ED.sinClic) return;
    const li = ev.target.closest("li");
    if (!li) return;
    const k = li.dataset.k, c = ED.capas.find((x) => x.k === k);
    if (ev.target.closest("button[data-ver]")) {
      if (c.oculta) mostrarCapa(k); else quitarElemento(k);
      return;
    }
    if (obj(k)) seleccionar(k);
    else { ED.capaSel = k; dibujarCapas(); }
  });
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
  fijarOrig(id, [{ t: 0, o: 1, s: 1, x: 0, y: 0, c: "linear" }]);
  ED.est[id] = { img: c0, cuadros, archivo: nombre, escala: 1, dx: 0, dy: 0, pistas: null, cache: {}, cacheC: cuadros.map(() => ({})),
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
  fijarOrig(id, generar("pop", 0.5, 0.6, 0.12, 1.06, 2, true));
  ED.est[id] = { img, archivo, escala: 1, dx: 0, dy: 0, pistas: null, cache: {}, caja: { w: img.width * r, h: img.height * r } };
  ED.capas.push({ k: id, bloques: [id + "-ajuste"] });   // entra al frente
  dibujarChips();
  seleccionar(id);
  estado(`Elemento nuevo «${nombre}» agregado al centro, con un pop-up. Arrástralo a su lugar.`);
  programar();
}

// Eliminar (Supr): un elemento agregado se quita del todo; una parte de la plantilla se saca del banner (queda en Capas
// con 🚫 para volver a ponerla). Todo se puede deshacer con Ctrl+Z.
function quitarElemento(k = ED.sel) {
  const c = ED.capas.find((x) => x.k === k);
  if (!c) return;
  if (k === "fondo-fijo") { estado("El fondo no se elimina: si quieres otro, cárgale una imagen nueva.", true); return; }
  const o = obj(k), nombre = nombreCapa(c);
  if (ED.pose) descartarPose();
  cerrarMenuClave();
  if (o && o.nuevo) {
    ED.deshacer.push({ tipo: "quitar", o, oi: OBJETOS.indexOf(o), est: ED.est[k], orig: ED.orig[k], origP: ED.origP[k], c, ci: zDe(k) });
    OBJETOS.splice(OBJETOS.indexOf(o), 1);
    delete ED.est[k]; delete ED.orig[k]; delete ED.origP[k];
    ED.capas = ED.capas.filter((x) => x !== c);
    dibujarChips();
    if (ED.sel === k) seleccionar(primeroVisible()); else dibujarCapas();
  } else {
    if (c.oculta) return;
    ED.deshacer.push({ tipo: "ocultar", k });
    c.oculta = true;
    dibujarChips(); dibujarCapas(); if (o) dibujarProps();
  }
  estado(`🗑 «${nombre}» eliminado del banner. Ctrl+Z para recuperarlo.`);
  cambiado();
}

function mostrarCapa(k) {
  const c = ED.capas.find((x) => x.k === k);
  if (!c || !c.oculta) return;
  c.oculta = false;
  estado(`«${nombreCapa(c)}» volvió al banner.`);
  dibujarChips(); dibujarCapas(); cambiado();
}

// Copiar y pegar fotogramas (Ctrl+C / Ctrl+V), como en After Effects:
// - con un fotograma elegido (◆ o fila de la tabla) se copia ese fotograma (su propiedad, valor y curva);
// - sin fotograma elegido se copia la pose del objeto en el tiempo del cabezal (sus 4 propiedades).
// Se pega en el tiempo del cabezal, en el objeto elegido (puede ser otro); si ya hay un fotograma ahí, se reemplaza.
function copiarClaves() {
  const o = obj(ED.sel);
  if (!o) return;
  const L = pista(ED.sel);
  if (ED.foco === "clave" && ED.clave >= 0 && L[ED.clave]) {
    const q = L[ED.clave];
    ED.copia = { claves: [{ k: ED.pista, v: q.v, c: q.c }], de: o.nombre };
    estado(`📋 Copiado: ${prop(ED.pista).n.toLowerCase()} ${prop(ED.pista).ver(q.v)} (fotograma de los ${seg(q.t)} de «${o.nombre}»). ` +
      "Mueve el cabezal (o elige otro objeto) y pulsa Ctrl+V.");
  } else {
    const t = r3(tiempoActual()), P = pistas(ED.sel);
    ED.copia = { claves: PROPS.map((p) => {
      const L2 = P[p.k], q = L2.find((x) => Math.abs(x.t - t) < 0.03);
      return { k: p.k, v: r3(valorP(L2, t, p.def)), c: q ? q.c : "linear" };
    }), de: o.nombre };
    estado(`📋 Copiada la pose de «${o.nombre}» a los ${seg(t)}: ` +
      ED.copia.claves.map((c) => `${prop(c.k).n.toLowerCase()} ${prop(c.k).ver(c.v)}`).join(" · ") + ". Mueve el cabezal y pulsa Ctrl+V.");
  }
}

function pegarClaves() {
  if (!ED.copia) { estado("No hay fotogramas copiados: elige un ◆ (o deja el cabezal en un momento) y pulsa Ctrl+C.", true); return; }
  const o = obj(ED.sel);
  if (!o) return;
  if (ED.pose) descartarPose();
  cerrarMenuClave();
  const e = ED.est[ED.sel];
  ED.deshacer.push({ tipo: "pistas", id: ED.sel, antes: e.pistas ? JSON.parse(JSON.stringify(e.pistas)) : null });
  const t = r3(tiempoActual()), P = propias(ED.sel);
  let primera = null;
  for (const c of ED.copia.claves) {
    const L = P[c.k];
    let q = L.find((x) => Math.abs(x.t - t) < 0.03);
    if (q) Object.assign(q, { v: c.v, c: c.c });
    else { q = { t, v: c.v, c: c.c }; L.push(q); }
    L.sort((a, b) => a.t - b.t);
    if (!primera) primera = { k: c.k, q };
  }
  ED.pista = primera.k;
  ED.clave = P[primera.k].indexOf(primera.q);
  ED.foco = "clave";
  irA(t, true);
  estado(`📌 Pegado en «${o.nombre}» a los ${seg(t)}: ` + ED.copia.claves.map((c) => `${prop(c.k).n.toLowerCase()} ${prop(c.k).ver(c.v)}`).join(" · ") +
    ". Ctrl+Z para deshacer.");
  dibujarProps(); cambiado();
}

function deshacer() {
  const u = ED.deshacer.pop();
  if (!u) { estado("No hay nada que deshacer."); return; }
  if (u.tipo === "ocultar") { mostrarCapa(u.k); return; }
  if (u.tipo === "pistas") {
    if (!ED.est[u.id]) { deshacer(); return; }
    ED.est[u.id].pistas = u.antes;
    ED.clave = -1;
    if (ED.sel !== u.id) seleccionar(u.id); else dibujarProps();
    estado("↶ Pegado deshecho.");
    cambiado();
    return;
  }
  OBJETOS.splice(Math.min(u.oi, OBJETOS.length), 0, u.o);
  Object.assign(ED.est, { [u.o.id]: u.est }); ED.orig[u.o.id] = u.orig; ED.origP[u.o.id] = u.origP;
  ED.capas.splice(Math.min(u.ci, ED.capas.length), 0, u.c);
  dibujarChips();
  seleccionar(u.o.id);
  estado(`↶ «${u.o.nombre}» recuperado.`);
  cambiado();
}

// tarjetas de monto, datos del sorteo y brillo: solo sirven con la plantilla Kino
function tarjetasKino() {
  document.querySelector(".datos-arriba").hidden = !!ED.blanco;
  const br = $("brActivo").closest("section");
  if (br) br.hidden = !!ED.blanco;
}

function dibujarChips() {
  tarjetasKino();
  const oculta = (id) => (ED.capas.find((c) => c.k === id) || {}).oculta;
  $("objChips").innerHTML = OBJETOS.filter((o) => listada(ED.capas.find((c) => c.k === o.id) || {})).map((o) =>
    `<button type="button" class="chip${o.nuevo ? " nuevo" : ""}${oculta(o.id) ? " oculto" : ""}" data-id="${o.id}"` +
    `${oculta(o.id) ? ' title="Eliminado del banner (🚫 en Capas para volver a ponerlo)"' : ""}>${xml(o.nombre)}</button>`).join("");
  document.querySelectorAll("#objChips .chip").forEach((b) => b.classList.toggle("act", b.dataset.id === ED.sel));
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
  valoresEnVivo(t);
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
    const P = pistas(o.id), sel = o.id === ED.sel, e = ED.est[o.id];
    const tramos = visibles(o.id).map(([a, b]) => `<div class="tramo" style="left:${pc(a)}%;width:${pc(b - a)}%"></div>`).join("");
    // en la fila del objeto: un punto por cada momento que tiene fotograma en alguna propiedad
    const tiempos = [...new Set(PROPS.flatMap((p) => P[p.k].map((q) => q.t.toFixed(3))))];
    const puntos = tiempos.map((t) => `<div class="punto" style="left:${pc(+t)}%"></div>`).join("");
    const marcas = (e.pistas ? "<em>animación propia</em>" : "") + (e.img ? "<em>imagen nueva</em>" : "") + (e.escala !== 1 || e.dx || e.dy ? "<em>escala/posición</em>" : "");
    let seq = "";
    if (o.secuencia) {
      const { L } = tiemposSeq(e), S = e.seq;
      const a = S.modo === "una" ? S.inicio : 0, b = S.modo === "una" ? Math.min(C.ciclo, S.inicio + L) : C.ciclo;
      seq = `<div class="seq" style="left:${pc(a)}%;width:${pc(b - a)}%" title="Cuadros de la secuencia"></div>` +
        (S.modo === "una" && S.fin === "queda" ? `<div class="seq queda" style="left:${pc(b)}%;width:${pc(C.ciclo - b)}%"></div>` : "");
    }
    h += `<div class="carril${sel ? " sel" : ""}" data-id="${o.id}"><div class="eti"><b>${xml(o.nombre)}</b>${marcas}</div>` +
      `<div class="pista">${tramos}${seq}${puntos}</div></div>`;
    if (sel) h += `<div class="subs">${PROPS.map((p) => filaPropiedad(o.id, p)).join("")}</div>`;
  }
  $("carriles").innerHTML = h;
  valoresEnVivo(tiempoActual());
}

// una línea por propiedad: su curva, sus fotogramas y un botón para marcar solo esa propiedad
function filaPropiedad(id, p) {
  const L = pista(id, p.k), act = ED.pista === p.k;
  const rombos = L.map((q, i) =>
    `<div class="rombo${act && i === ED.clave ? " act" : ""}${llegaSuave(L, i) || saleSuave(L, i) ? " suave" : ""}" data-p="${p.k}" data-i="${i}" ` +
    `style="left:${pc(q.t)}%" title="${p.n} ${p.ver(q.v)} a los ${seg(q.t)} · clic = suavizar o borrar · arrastra para moverlo · Ctrl+C copia, Ctrl+V pega en el cabezal"></div>`).join("");
  return `<div class="sub${act ? " act" : ""}" data-p="${p.k}"><div class="eti"><i class="c ${p.cls}"></i><b>${p.n}</b>` +
    `<span class="val" data-p="${p.k}"></span><button type="button" class="mas" data-p="${p.k}" ` +
    `title="Marcar solo ${p.n.toLowerCase()} en el tiempo actual">◆+</button></div>` +
    `<div class="pista">${curvaSvg(L, p)}${rombos}</div></div>`;
}

function curvaSvg(L, p) {
  const N = 300, vs = [];
  for (let i = 0; i <= N; i++) vs.push(valorP(L, (i / N) * C.ciclo, p.def));
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (p.k === "o") { lo = 0; hi = 1; }
  else if (p.k === "s") { lo = Math.min(lo, 0.9); hi = Math.max(hi, 1.1); }
  else if (hi - lo < 20) { const m = (hi + lo) / 2; lo = m - 10; hi = m + 10; }
  const y = (v) => 88 - ((v - lo) / (hi - lo || 1)) * 76;
  const ref = p.k === "o" ? "" : `<line x1="0" x2="1000" y1="${y(p.def).toFixed(1)}" y2="${y(p.def).toFixed(1)}" class="uno"/>`;
  return `<svg class="curva" viewBox="0 0 1000 100" preserveAspectRatio="none">${ref}` +
    `<polyline points="${vs.map((v, i) => `${((i / N) * 1000).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}" class="${p.cls}"/></svg>`;
}

// el valor de cada propiedad en el tiempo del cabezal, al lado de su nombre
function valoresEnVivo(t) {
  const P = ED.sel && ED.est[ED.sel] && pistas(ED.sel);
  if (!P) return;
  for (const el of $("carriles").querySelectorAll(".sub .val")) {
    const p = prop(el.dataset.p), txt = p.ver(valorP(P[p.k], t, p.def));
    if (el.textContent !== txt) el.textContent = txt;
  }
}

// ---------------------------------------------------------------- panel del objeto
function seleccionar(id) {
  if (ED.pose && ED.pose.id !== id) descartarPose();
  if (id !== ED.sel) cerrarMenuClave();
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
  const o = obj(ED.sel), e = ED.est[o.id], P = pistas(o.id);
  document.querySelectorAll("#objChips .chip").forEach((b) => b.classList.toggle("act", b.dataset.id === o.id));
  $("objNombre").textContent = o.nombre;
  const tr = visibles(o.id);
  $("objInfo").textContent = (tr.length
    ? `Aparece a los ${seg(tr[0][0])} · se va a los ${seg(tr[tr.length - 1][1])}`
    : "No se ve en ningún momento (opacidad 0)") +
    ` · fotogramas: ${PROPS.map((p) => `${p.n.toLowerCase()} ${P[p.k].length}`).join(", ")}`;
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
  const capaO = ED.capas.find((x) => x.k === o.id) || {};
  $("bQuitarElem").hidden = !!o.fondo;
  $("bQuitarElem").textContent = capaO.oculta ? "↩ Volver a ponerlo en el banner" : "🗑 Eliminar del banner (Supr)";
  $("notaImagen").textContent = o.fondo ? "La imagen cubre todo el banner (1800×438); lo que sobre se recorta."
    : o.secuencia ? "Secuencia de cuadros agregada por ti. Ajusta su velocidad abajo, en «Secuencia»."
    : o.nuevo ? "Elemento agregado por ti. Puedes cambiar su imagen o quitarlo."
    : "PNG con fondo transparente. También puedes arrastrarla aquí. Se ajusta sola al tamaño del objeto original.";
  $("escala").value = $("escalaN").value = e.escala;
  $("movX").value = e.dx;
  $("movY").value = e.dy;
  $("modoAnim").textContent = e.pistas ? "Animación propia (editada)" : "Animación original de la plantilla";
  $("bAnimOriginal").disabled = !e.pistas;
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

// la tabla muestra los fotogramas de la propiedad elegida (pestañas arriba de la tabla)
function dibujarTabla() {
  const L = pista(ED.sel), p = prop(ED.pista);
  $("tabPistas").innerHTML = PROPS.map((q) =>
    `<button type="button" class="tab${q.k === ED.pista ? " act" : ""}" data-p="${q.k}"><i class="c ${q.cls}"></i>${q.n} ` +
    `<small>${pista(ED.sel, q.k).length}</small></button>`).join("");
  $("thValor").textContent = p.k === "o" ? "Opacidad (0-1)" : p.k === "s" ? "Escala (1 = normal)" : p.n + " (px)";
  const opc = (v) => {
    const l = CURVAS.some(([c]) => c === v) ? CURVAS : [...CURVAS, [v, nombreCurva(v)]];
    return l.map(([c, n]) => `<option value="${c}"${c === v ? " selected" : ""}>${n}</option>`).join("");
  };
  const num = (i, k, v, st) => `<input type="number" data-i="${i}" data-k="${k}" value="${+(+v).toFixed(3)}" step="${st}">`;
  $("tablaClaves").innerHTML = L.map((q, i) =>
    `<tr data-i="${i}" class="${i === ED.clave ? "act" : ""}"><td>${i + 1}</td><td>${num(i, "t", q.t, 0.05)}</td><td>${num(i, "v", q.v, p.paso)}</td>` +
    `<td><select data-i="${i}" data-k="c">${opc(q.c)}</select></td></tr>`).join("");
  $("bMenosClave").disabled = $("bBorrar").disabled = $("bSuavizar").disabled = ED.clave < 0;
}

function elegirPista(k) {
  if (ED.pista !== k) { ED.pista = k; ED.clave = -1; cerrarMenuClave(); }
  dibujarLinea(); dibujarTabla();
}

function cambiado() {
  dibujarLinea();
  programar();
}

function ordenarClaves(q, k = ED.pista) {
  const L = propias(ED.sel)[k];
  L.sort((a, b) => a.t - b.t);
  ED.pista = k;
  ED.clave = L.indexOf(q);
}

function conectar() {
  $("objChips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (b) seleccionar(b.dataset.id); });
  // qué borra Supr: lo último que se tocó (un fotograma o un elemento)
  document.addEventListener("pointerdown", (ev) => {
    const t = ev.target;
    if (t.closest(".rombo, #tablaClaves, #menuClave, #tabPistas, .sub")) ED.foco = "clave";
    else if (t.closest(".vista, #objChips, #listaCapas, #panelObjeto, .carril")) ED.foco = "elemento";
  }, true);
  $("bPlay").addEventListener("click", () => irA(tiempoActual(), !ED.pausado));
  $("bInicio").addEventListener("click", () => irA(0, ED.pausado));
  document.addEventListener("keydown", (ev) => {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (ev.code === "Space" && document.activeElement.tagName !== "BUTTON") {
      ev.preventDefault();
      irA(tiempoActual(), !ED.pausado);
    } else if (ev.key === "Delete" || ev.key === "Backspace") {
      // Supr borra lo último que tocaste: un fotograma (◆ o fila de la tabla) o el elemento del banner
      ev.preventDefault();
      if (ED.foco === "clave" && ED.clave >= 0) borrarClave();
      else quitarElemento(ED.capaSel || ED.sel);
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      deshacer();
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "c") {
      if (String(window.getSelection() || "").trim()) return;   // hay texto marcado: se copia el texto, como siempre
      ev.preventDefault();
      copiarClaves();
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "v") {
      ev.preventDefault();
      pegarClaves();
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
    ED.est[ED.sel].pistas = aPistas(generar($("pTipo").value, n("pEmp", 0), Math.max(0.1, n("pDur", 0.6)), n("pReb", 0.12),
      n("pTam", 1.06), n("pCada", 2), $("pSalida").checked));
    ED.clave = -1;
    dibujarProps(); cambiado();
  });
  $("bAnimOriginal").addEventListener("click", () => { ED.est[ED.sel].pistas = null; ED.clave = -1; dibujarProps(); cambiado(); });

  // tabla de fotogramas (de la propiedad elegida)
  $("tabPistas").addEventListener("click", (ev) => { const b = ev.target.closest("button[data-p]"); if (b) elegirPista(b.dataset.p); });
  const tabla = $("tablaClaves");
  tabla.addEventListener("input", (ev) => {
    const el = ev.target, i = +el.dataset.i, k = el.dataset.k;
    if (!k || k === "t") return;
    const L = propias(ED.sel)[ED.pista];
    L[i][k] = k === "c" ? el.value : +el.value || 0;
    $("modoAnim").textContent = "Animación propia (editada)";
    $("bAnimOriginal").disabled = false;
    cambiado();
  });
  tabla.addEventListener("change", (ev) => {
    const el = ev.target;
    if (el.dataset.k !== "t") return;
    const q = propias(ED.sel)[ED.pista][+el.dataset.i];
    q.t = r3(Math.max(0, Math.min(C.ciclo, +el.value || 0)));
    ordenarClaves(q);
    dibujarProps(); cambiado();
  });
  tabla.addEventListener("click", (ev) => {
    const tr = ev.target.closest("tr");
    if (!tr) return;
    ED.clave = +tr.dataset.i;
    tabla.querySelectorAll("tr").forEach((f) => f.classList.toggle("act", f === tr));
    $("bMenosClave").disabled = $("bBorrar").disabled = $("bSuavizar").disabled = false;
    if (ev.target.tagName === "TD") irA(pista(ED.sel)[ED.clave].t, true);
    dibujarLinea();
  });
  $("bMasClave").addEventListener("click", () => marcarAqui());
  $("bMarcar").addEventListener("click", () => marcarAqui());
  conectarMano();
  conectarCapas();
  $("bAlFrente").addEventListener("click", () => moverCapa(ED.capaSel, "frente"));
  $("bAlFondo").addEventListener("click", () => moverCapa(ED.capaSel, "fondo"));
  $("menuClave").addEventListener("pointerdown", (ev) => ev.stopPropagation());
  $("menuClave").addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-s]");
    if (!b) return;
    if (b.dataset.s === "borrar") { cerrarMenuClave(); borrarClave(); return; }
    aplicarSuavizado(b.dataset.s);
  });
  $("mcFuerza").addEventListener("input", () => {
    $("mcFuerzaN").textContent = $("mcFuerza").value + " %";
    if (ED.ultimoSuave) aplicarSuavizado(ED.ultimoSuave, true);   // ajustar en vivo el último suavizado
  });
  document.addEventListener("pointerdown", (ev) => {
    if (!$("menuClave").hidden && !ev.target.closest("#menuClave") && !ev.target.closest(".rombo")) cerrarMenuClave();
  });
  $("bSuavizar").addEventListener("click", () => { if (ED.clave >= 0) aplicarSuavizado("ambos"); });
  $("bSuavizarTodos").addEventListener("click", () => {
    const P = propias(ED.sel);
    for (const { k } of PROPS) for (let i = 0; i < P[k].length; i++) suavizar(k, i, "ambos", +$("mcFuerza").value / 100);
    estado(`〰 Se suavizaron los ${contarClaves(P)} fotogramas de «${obj(ED.sel).nombre}» (todas sus líneas).`);
    dibujarProps(); cambiado();
  });
  $("bMenosClave").addEventListener("click", borrarClave);
  $("bBorrar").addEventListener("click", borrarClave);
  $("bQuitarElem").addEventListener("click", () => {
    const c = ED.capas.find((x) => x.k === ED.sel);
    if (c && c.oculta) mostrarCapa(ED.sel); else quitarElemento(ED.sel);
  });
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
    const cf = ED.capas.find((c) => c.k === "fondo-fijo");
    if (cf) cf.oculta = false;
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
    const rombo = ev.target.closest(".rombo"), carril = ev.target.closest(".carril"), sub = ev.target.closest(".sub");
    if (ev.target.closest(".mas")) {
      ev.preventDefault();
      marcarAqui(ev.target.closest(".mas").dataset.p);
      return;
    }
    if (rombo) {
      ED.pista = rombo.dataset.p;
      ED.clave = +rombo.dataset.i;
      ED.arrI = ED.clave;
      ED.arrX = ev.clientX;
      cerrarMenuClave();
      linea.setPointerCapture(ev.pointerId);
      irA(pista(ED.sel)[ED.clave].t, true);
      dibujarProps(); dibujarLinea();
      ev.preventDefault();
      return;
    }
    if (sub && sub.dataset.p !== ED.pista) elegirPista(sub.dataset.p);
    if (carril && carril.dataset.id !== ED.sel) seleccionar(carril.dataset.id);
    if (ev.target.closest(".pista") || ev.target.closest("#regla")) {
      ED.scrub = true;
      linea.setPointerCapture(ev.pointerId);
      irA(tEn(ev), true);
    }
  });
  linea.addEventListener("pointermove", (ev) => {
    if (ED.arrI != null && !ED.arr && Math.abs(ev.clientX - ED.arrX) > 3) ED.arr = propias(ED.sel)[ED.pista][ED.arrI];
    if (ED.arr) {
      ED.arr.t = r3(ev.altKey ? tEn(ev) : Math.round(tEn(ev) * 20) / 20);
      ordenarClaves(ED.arr);
      irA(ED.arr.t, true);
      dibujarLinea(); dibujarTabla();
    } else if (ED.scrub) irA(tEn(ev), true);
  });
  const soltar = () => {
    if (ED.arr) { ED.arr = null; dibujarProps(); cambiado(); }
    else if (ED.arrI != null) abrirMenuClave(ED.pista, ED.arrI);
    ED.arrI = null;
    ED.scrub = false;
  };
  linea.addEventListener("pointerup", soltar);
  linea.addEventListener("pointercancel", soltar);
}

// ---------------------------------------------------------------- mover y escalar a mano en la vista (como en After Effects)
// valores que tiene la capa en este momento (lo que realmente se ve, con sus curvas)
// (la posición suma lo que mueven los grupos de X y de Y, si el objeto los tiene)
function estadoCapa(id) {
  const mat = (el) => {
    const t = el ? getComputedStyle(el).transform : "none";
    return new DOMMatrix(t === "none" ? undefined : t);
  };
  const el = ED.raiz.getElementById(id), m = mat(el);
  const gx = mat(ED.raiz.getElementById(id + "-px")), gy = mat(ED.raiz.getElementById(id + "-py"));
  return { s: r3(Math.hypot(m.a, m.b)), x: r3(m.e + gx.e + gy.e), y: r3(m.f + gx.f + gy.f), o: r3(+getComputedStyle(el).opacity) };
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

// guarda un fotograma en cada propiedad pedida (si ya hay uno en ese momento, lo actualiza)
function marcar(id, t, v, props) {
  const P = propias(id);
  for (const k of props) {
    const L = P[k];
    let q = L.find((x) => Math.abs(x.t - t) < 0.03);
    if (q) q.v = r3(v[k]);
    else { q = { t, v: r3(v[k]), c: "linear" }; L.push(q); }
    L.sort((a, b) => a.t - b.t);
    if (k === ED.pista) ED.clave = L.indexOf(q);
  }
  if (!props.includes(ED.pista)) { ED.pista = props[0]; ED.clave = P[ED.pista].findIndex((x) => Math.abs(x.t - t) < 0.03); }
}

function abrirMenuClave(p, i) {
  const L = pista(ED.sel, p), k = L[i], m = $("menuClave"), fila = $("carriles").querySelector(`.sub[data-p="${p}"]`);
  if (!k || !fila) return;
  ED.pista = p;
  ED.clave = i;
  ED.ultimoSuave = null;
  $("mcTitulo").textContent = `${prop(p).n} · fotograma ${i + 1} · ${seg(k.t)}`;
  const ll = llegaSuave(L, i), sa = saleSuave(L, i);
  $("mcEstado").textContent = ll && sa ? "Ya está suavizado." : ll ? "Llega suave; sale a velocidad pareja." : sa ? "Sale suave; llega a velocidad pareja." : "Movimiento a velocidad pareja (lineal).";
  m.hidden = false;
  const ancho = $("linea").clientWidth, x = 170 + ((ancho - 170) * pc(k.t)) / 100;
  m.style.left = Math.max(0, Math.min(ancho - m.offsetWidth, x - 20)) + "px";
  m.style.top = fila.offsetTop + fila.offsetHeight + 4 + "px";
}

function cerrarMenuClave() {
  $("menuClave").hidden = true;
  ED.ultimoSuave = null;
}

function aplicarSuavizado(modo, enVivo) {
  if (ED.clave < 0) return;
  const i = ED.clave, k = pista(ED.sel)[i];
  if (!k) return;
  suavizar(ED.pista, i, modo, +$("mcFuerza").value / 100);
  ED.ultimoSuave = modo === "lineal" ? null : modo;
  const txt = { ambos: "suavizado (llega y sale suave)", entrada: "con llegada suave", salida: "con salida suave", lineal: "sin suavizado (lineal)" }[modo];
  estado(`〰 ${prop(ED.pista).n}: fotograma de los ${seg(k.t)} ${txt}${modo === "lineal" ? "" : `, fuerza ${$("mcFuerza").value} %`}.`);
  if (!$("menuClave").hidden) {
    const cl = pista(ED.sel), ll = llegaSuave(cl, i), sa = saleSuave(cl, i);
    $("mcEstado").textContent = ll && sa ? "Suavizado ✓ (mueve la fuerza para ajustar)" : ll ? "Llega suave ✓" : sa ? "Sale suave ✓" : "Lineal ✓";
  }
  dibujarLinea(); dibujarTabla();
  if (!enVivo || !ED.tSuave) ED.tSuave = setTimeout(() => { ED.tSuave = null; cambiado(); }, enVivo ? 200 : 0);
}

function borrarClave() {
  const cl = pista(ED.sel), n = prop(ED.pista).n;
  if (ED.clave < 0 || ED.clave >= cl.length) { estado("Elige primero un fotograma (clic en un ◆ de la línea de tiempo o en una fila).", true); return; }
  if (cl.length <= 1) { estado(`${n}: tiene que quedar al menos un fotograma (con uno solo, el valor queda fijo).`, true); return; }
  const lista = propias(ED.sel)[ED.pista], t = lista[ED.clave].t;
  lista.splice(ED.clave, 1);
  ED.clave = -1;
  estado(`${n}: fotograma de los ${seg(t)} borrado.`);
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

// qué propiedades cambió la pose sin guardar
const cambiosPose = (p) => ["s", "x", "y"].filter((k) => Math.abs(p[k] - p["b" + k]) > (k === "s" ? 1e-4 : 0.01));

// Marca un fotograma. Sin «solo»: con una pose sin guardar, solo en lo que se cambió con el mouse; sin pose, en las 4 propiedades.
// Con «solo» (el ◆+ de una línea): solo en esa propiedad; si queda algo de la pose sin guardar, se mantiene para marcarlo después.
function marcarAqui(solo) {
  const el = ED.raiz && ED.raiz.getElementById(ED.sel);
  if (!el) return;
  let t, v, props;
  const pose = ED.pose && ED.pose.id === ED.sel ? ED.pose : null;
  if (pose) {
    t = pose.t;
    v = { x: pose.x, y: pose.y, s: pose.s, o: pose.o };
    props = solo ? [solo] : cambiosPose(pose);
    if (!props.length) props = PROPS.map((p) => p.k);
    for (const k of props) {
      // lo marcado ya es parte de la animación: la pose deja de sumarlo
      if (k === "x") { pose.px += pose.x - pose.bx; pose.bx = pose.x; }
      if (k === "y") { pose.py += pose.y - pose.by; pose.by = pose.y; }
      if (k === "s") pose.bs = pose.s;
    }
    if (!cambiosPose(pose).length) { ED.pose = null; avisoPose(false); }
  } else {
    t = r3(tiempoActual());
    irA(t, true);
    v = estadoCapa(ED.sel);
    props = solo ? [solo] : PROPS.map((p) => p.k);
  }
  marcar(ED.sel, t, v, props);
  estado(`◆ Fotograma marcado a los ${seg(t)} (${obj(ED.sel).nombre}): ` + props.map((k) => `${prop(k).n.toLowerCase()} ${prop(k).ver(v[k])}`).join(" · ") +
    (ED.pose ? " — aún queda parte de la pose sin guardar." : ""));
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
      const v = estadoCapa(o.id);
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

// ---------------------------------------------------------------- guardar y cargar una plantilla (lo usa nube.js)
// Todo lo que se cambió (campos, imágenes, animaciones, capas) en un objeto que se puede guardar como texto.
// Las imágenes van en WebP (o PNG si el navegador no sabe), a tamaño completo.
function exportarEstado() {
  const img = (c) => (c ? (WEBP ? c.toDataURL("image/webp", 0.92) : c.toDataURL("image/png")) : null);
  const campos = {};
  document.querySelectorAll(".tarjetas input, .tarjetas select").forEach((el) => {
    if (el.id && el.id !== "nombre") campos[el.id] = el.type === "checkbox" ? el.checked : el.value;
  });
  const est = {};
  for (const o of OBJETOS) {
    const e = ED.est[o.id];
    est[o.id] = { archivo: e.archivo || "", escala: e.escala, dx: e.dx, dy: e.dy, pistas: e.pistas || null,
      zona: e.zona || null, caja: e.caja || null, seq: e.seq || null,
      img: e.cuadros ? null : img(e.img), cuadros: e.cuadros ? e.cuadros.map(img) : null };
  }
  return {
    v: 1, ciclo: C.ciclo, nNuevo, campos, est, blanco: !!ED.blanco,
    nuevos: OBJETOS.filter((o) => o.nuevo).map((o) => ({ id: o.id, nombre: o.nombre, secuencia: !!o.secuencia, cx: o.cx, cy: o.cy, orig: ED.orig[o.id] })),
    capas: ED.capas.map((c) => ({ k: c.k, oculta: !!c.oculta })),
  };
}

async function importarEstado(s) {
  const lienzoDe = async (u) => {
    if (!u) return null;
    const im = await cargarImagen(u), c = lienzo(im.naturalWidth, im.naturalHeight);
    c.getContext("2d").drawImage(im, 0, 0);
    return c;
  };
  for (const [id, v] of Object.entries(s.campos || {})) {
    const el = $(id);
    if (!el) continue;
    if (el.type === "checkbox") el.checked = !!v; else el.value = v;
    el.dispatchEvent(new Event("change"));
  }
  nNuevo = Math.max(nNuevo, s.nNuevo || 0);
  for (const n of s.nuevos || []) {
    OBJETOS.push({ id: n.id, nombre: n.nombre, imagen: true, nuevo: true, secuencia: n.secuencia, anclado: true, grupo: n.id + "-ancla", cx: n.cx, cy: n.cy });
    fijarOrig(n.id, n.orig);
  }
  for (const o of OBJETOS) {
    const g = (s.est || {})[o.id];
    if (!g) continue;
    const cuadros = g.cuadros ? await Promise.all(g.cuadros.map(lienzoDe)) : null;
    ED.est[o.id] = { archivo: g.archivo, escala: g.escala, dx: g.dx, dy: g.dy, pistas: g.pistas, cache: {},
      img: cuadros ? cuadros[0] : await lienzoDe(g.img), cuadros, cacheC: cuadros ? cuadros.map(() => ({})) : undefined,
      ...(g.zona ? { zona: g.zona } : {}), ...(g.caja ? { caja: g.caja } : {}), ...(g.seq ? { seq: g.seq } : {}) };
  }
  if (s.capas) {
    const viejas = ED.capas, nuevas = [];
    for (const { k, oculta } of s.capas) {
      const c = viejas.find((x) => x.k === k) || (obj(k) ? { k, bloques: [k + "-ajuste"] } : null);
      if (c) { c.oculta = oculta; nuevas.push(c); }
    }
    // capas que la plantilla tenga y lo guardado no (ej. el Logo, que antes venía dentro del fondo):
    // quedan ocultas si lo guardado era un banner en blanco o tenía otro fondo
    const fondoPropio = !!(((s.est || {})["fondo-fijo"] || {}).img);
    viejas.forEach((c, i) => {
      if (nuevas.includes(c)) return;
      if (s.blanco || fondoPropio) c.oculta = true;
      nuevas.splice(i ? nuevas.indexOf(viejas[i - 1]) + 1 : 0, 0, c);   // en su lugar de la plantilla (el Logo, sobre el fondo)
    });
    ED.capas = nuevas;
  }
  ED.blanco = !!s.blanco;
  dibujarChips();
  seleccionar(primeroVisible());
}

const primeroVisible = () => (OBJETOS.find((o) => listada(ED.capas.find((c) => c.k === o.id) || {}) && o.id !== "fondo-fijo") || obj("fondo-fijo") || OBJETOS[0]).id;

// banner nuevo en blanco: se ocultan todas las partes de la plantilla Kino (también el fondo)
function dejarEnBlanco() {
  ED.blanco = true;
  for (const c of ED.capas) c.oculta = true;
  ED.deshacer = [];
  dibujarChips();
  seleccionar(primeroVisible());
}
