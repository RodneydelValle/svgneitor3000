// SVGneitor 3000 — plantillas guardadas y compartidas.
// La «Base» (datos/plantilla.svg) nunca se modifica: lo que se guarda va a una plantilla con nombre, que todos ven.
// Con nube-config.js en null se guarda solo en este computador (IndexedDB), para probar sin la base compartida.
// Con Firebase: inicio de sesión con un enlace al correo de Lotería; solo entran los correos autorizados.
"use strict";

const FB_VER = "13.5.0";
const PARTE = 900000;   // Firestore acepta hasta 1 MiB por documento: lo guardado se corta en partes
const NB = { modo: "local", yo: "", id: "", version: 0, nombre: "", sucio: false, listo: false, lista: [], fb: null };

// ---------------------------------------------------------------- guardar solo en este computador (IndexedDB)
const LOCAL = {
  db: null,
  abrir() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((ok, mal) => {
      const r = indexedDB.open("svgneitor", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("plantillas", { keyPath: "id" });
      r.onsuccess = () => ok((this.db = r.result));
      r.onerror = () => mal(r.error);
    });
  },
  async op(modo, f) {
    const db = await this.abrir();
    return new Promise((ok, mal) => {
      const q = f(db.transaction("plantillas", modo).objectStore("plantillas"));
      q.onsuccess = () => ok(q.result);
      q.onerror = () => mal(q.error);
    });
  },
  async listar() {
    return (await this.op("readonly", (s) => s.getAll())).map(({ datos, ...m }) => m);
  },
  async cargar(id) {
    const r = await this.op("readonly", (s) => s.get(id));
    if (!r) throw new Error("esa plantilla ya no existe");
    return { meta: r, datos: JSON.parse(r.datos) };
  },
  async guardar(id, nombre, texto, base, forzar) {
    const prev = id ? await this.op("readonly", (s) => s.get(id)) : null;
    if (prev && !forzar && prev.version !== base) throw Object.assign(new Error("conflicto"), { meta: prev });
    const meta = { id: id || "p" + Date.now().toString(36), nombre, version: (prev ? prev.version : 0) + 1,
      por: NB.yo || "este computador", en: Date.now(), tam: texto.length };
    await this.op("readwrite", (s) => s.put({ ...meta, datos: texto }));
    return meta;
  },
  async borrar(id) { await this.op("readwrite", (s) => s.delete(id)); },
  escuchar() { return () => {}; },
  registrar() {},
};

// ---------------------------------------------------------------- base compartida (Firebase: Auth + Firestore)
async function cargarFirebase(cfg) {
  const u = (m) => `https://www.gstatic.com/firebasejs/${FB_VER}/firebase-${m}.js`;
  const [A, AU, F] = await Promise.all([import(u("app")), import(u("auth")), import(u("firestore"))]);
  const app = A.initializeApp(cfg.firebase);
  return { AU, F, auth: AU.getAuth(app), db: F.getFirestore(app) };
}

const NUBE = {
  listar: async () => {
    const { F, db } = NB.fb;
    const r = await F.getDocs(F.collection(db, "plantillas"));
    return r.docs.map((d) => ({ id: d.id, ...d.data(), en: d.data().en ? d.data().en.toMillis() : 0 }));
  },
  async cargar(id) {
    const { F, db } = NB.fb;
    const m = await F.getDoc(F.doc(db, "plantillas", id));
    if (!m.exists()) throw new Error("esa plantilla ya no existe");
    const meta = { id, ...m.data(), en: m.data().en ? m.data().en.toMillis() : 0 };
    const partes = await Promise.all([...Array(meta.partes).keys()].map((i) => F.getDoc(F.doc(db, "plantillas", id, "partes", `${meta.lote}_${i}`))));
    return { meta, datos: JSON.parse(partes.map((p) => p.data().d).join("")) };
  },
  async guardar(id, nombre, texto, base, forzar) {
    const { F, db } = NB.fb;
    id = id || "p" + Date.now().toString(36);
    const lote = Math.random().toString(36).slice(2, 10), n = Math.ceil(texto.length / PARTE);
    // primero las partes (en un lote nuevo, así nadie lee una mezcla), después la ficha que apunta a ellas
    for (let i = 0; i < n; i += 8) {
      const b = F.writeBatch(db);
      for (let j = i; j < Math.min(n, i + 8); j++)
        b.set(F.doc(db, "plantillas", id, "partes", `${lote}_${j}`), { d: texto.slice(j * PARTE, (j + 1) * PARTE) });
      await b.commit();
    }
    const ref = F.doc(db, "plantillas", id);
    let viejo = null, meta;
    await F.runTransaction(db, async (tx) => {
      const prev = await tx.get(ref);
      const p = prev.exists() ? prev.data() : null;
      if (p && !forzar && p.version !== base) throw Object.assign(new Error("conflicto"), { meta: { ...p, en: p.en ? p.en.toMillis() : 0 } });
      viejo = p;
      meta = { nombre, version: (p ? p.version : 0) + 1, por: NB.yo, en: F.serverTimestamp(), partes: n, lote, tam: texto.length };
      tx.set(ref, meta);
    });
    if (viejo && viejo.lote) {   // borrar las partes de la versión anterior
      const b = F.writeBatch(db);
      for (let j = 0; j < viejo.partes; j++) b.delete(F.doc(db, "plantillas", id, "partes", `${viejo.lote}_${j}`));
      b.commit().catch(() => {});
    }
    return { id, ...meta, en: Date.now() };
  },
  async borrar(id) {
    const { F, db } = NB.fb;
    const m = await F.getDoc(F.doc(db, "plantillas", id));
    if (m.exists()) {
      const b = F.writeBatch(db);
      for (let j = 0; j < m.data().partes; j++) b.delete(F.doc(db, "plantillas", id, "partes", `${m.data().lote}_${j}`));
      b.delete(m.ref);
      await b.commit();
    }
  },
  escuchar(id, cb) {
    const { F, db } = NB.fb;
    return F.onSnapshot(F.doc(db, "plantillas", id), (d) => d.exists() && cb({ id, ...d.data(), en: d.data().en ? d.data().en.toMillis() : Date.now() }));
  },
  registrar(accion, detalle) {
    const { F, db } = NB.fb;
    F.addDoc(F.collection(db, "registro"), { accion, detalle: detalle || "", plantilla: NB.nombre || "Base", por: NB.yo, en: F.serverTimestamp() }).catch(() => {});
  },
};

const almacen = () => (NB.modo === "nube" ? NUBE : LOCAL);

// ---------------------------------------------------------------- inicio de sesión (enlace al correo, sin contraseña)
function pantallaAcceso(msj, error) {
  $("cargando").hidden = true;
  $("acceso").hidden = false;
  $("accMsj").textContent = msj || "";
  $("accMsj").className = error ? "acc-msj error" : "acc-msj";
}

async function iniciarSesion(cfg) {
  NB.fb = await cargarFirebase(cfg);
  const { AU, auth, F, db } = NB.fb;
  await AU.setPersistence(auth, AU.browserLocalPersistence);
  // página abierta: entra sola (sesión anónima, sin pedir nada); las reglas solo exigen esa sesión
  if (cfg.abierto) {
    await AU.signInAnonymously(auth);
    NB.yo = "equipo";
    NB.admin = false;
    return true;
  }
  // volver desde el enlace del correo
  if (AU.isSignInWithEmailLink(auth, location.href)) {
    let correo = localStorage.getItem("svgn_correo");
    if (!correo) correo = (prompt("Para confirmar, escribe tu correo de Lotería:") || "").trim().toLowerCase();
    try {
      await AU.signInWithEmailLink(auth, correo, location.href);
      localStorage.removeItem("svgn_correo");
    } catch (e) {
      pantallaAcceso("Ese enlace ya se usó o venció. Pide uno nuevo.", true);
    }
    history.replaceState(null, "", location.pathname + location.search.replace(/[?&](apiKey|oobCode|mode|lang|continueUrl)=[^&]*/g, "").replace(/^&/, "?"));
  }
  const usuario = await new Promise((ok) => { const fin = AU.onAuthStateChanged(auth, (u) => { fin(); ok(u); }); });
  $("accEnviar").onclick = async () => {
    const correo = $("accCorreo").value.trim().toLowerCase();
    if (!/^[^@\s]+@loteria\.cl$/.test(correo)) { pantallaAcceso("Usa tu correo de Lotería (…@loteria.cl).", true); return; }
    $("accEnviar").disabled = true;
    try {
      await AU.sendSignInLinkToEmail(auth, correo, { url: location.origin + location.pathname + location.search, handleCodeInApp: true });
      localStorage.setItem("svgn_correo", correo);
      pantallaAcceso(`Listo: te mandamos un enlace a ${correo}. Ábrelo en este mismo navegador para entrar. ` +
        "Si no llega en un par de minutos, revisa la carpeta de correo no deseado o la cuarentena.");
    } catch (e) {
      pantallaAcceso("No se pudo enviar el enlace: " + e.message, true);
    }
    $("accEnviar").disabled = false;
  };
  if (!usuario) { pantallaAcceso("Escribe tu correo de Lotería y te llegará un enlace para entrar (sin contraseña)."); return false; }
  NB.yo = usuario.email.toLowerCase();
  NB.admin = (cfg.admins || []).map((x) => x.toLowerCase()).includes(NB.yo);
  // ¿está autorizado? (las reglas de Firestore solo dejan leer la ficha propia en «acceso»)
  try {
    const a = await F.getDoc(F.doc(db, "acceso", NB.yo));
    if (!a.exists() && !NB.admin) throw new Error("no");
  } catch (e) {
    pantallaAcceso(`El correo ${NB.yo} todavía no tiene acceso. Pídele a quien administra la página que lo agregue.`, true);
    $("accSalir").hidden = false;
    $("accSalir").onclick = () => AU.signOut(auth).then(() => location.reload());
    return false;
  }
  $("bSalir").onclick = () => AU.signOut(auth).then(() => location.reload());
  return true;
}

// ---------------------------------------------------------------- accesos (solo administradores)
async function dibujarAccesos() {
  const { F, db } = NB.fb;
  const r = await F.getDocs(F.collection(db, "acceso"));
  const lista = r.docs.map((d) => d.id).sort();
  $("accLista").innerHTML = lista.length ? lista.map((c) => `<li><span>${xml(c)}</span><button type="button" class="sec" data-quitar="${xml(c)}">Quitar</button></li>`).join("")
    : "<li><span>Todavía no hay nadie autorizado (además de los administradores).</span></li>";
}

function conectarAccesos() {
  const { F, db } = NB.fb;
  $("bAccesos").hidden = !NB.admin;
  $("bAccesos").onclick = () => { $("panelAccesos").hidden = !$("panelAccesos").hidden; if (!$("panelAccesos").hidden) dibujarAccesos(); };
  $("accAgregar").onclick = async () => {
    const c = $("accNuevo").value.trim().toLowerCase();
    if (!/^[^@\s]+@loteria\.cl$/.test(c)) { estado("Escribe un correo …@loteria.cl", true); return; }
    await F.setDoc(F.doc(db, "acceso", c), { agregadoPor: NB.yo, en: F.serverTimestamp() });
    $("accNuevo").value = "";
    estado(`✓ ${c} ya puede entrar.`);
    dibujarAccesos();
  };
  $("accLista").onclick = async (ev) => {
    const b = ev.target.closest("button[data-quitar]");
    if (!b) return;
    await F.deleteDoc(F.doc(db, "acceso", b.dataset.quitar));
    estado(`${b.dataset.quitar} ya no puede entrar.`);
    dibujarAccesos();
  };
}

// ---------------------------------------------------------------- barra de plantillas
const hora = (ms) => new Date(ms).toLocaleString("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const quien = (c) => (c || "").split("@")[0];

function marcarSucio() {
  if (!NB.listo || NB.sucio) return;
  NB.sucio = true;
  pintarBarra();
}

function pintarBarra() {
  const s = $("plSelect");
  s.innerHTML = `<option value="">Base · original (no se modifica)</option>` +
    NB.lista.sort((a, b) => a.nombre.localeCompare(b.nombre)).map((p) => `<option value="${xml(p.id)}">${xml(p.nombre)}</option>`).join("");
  s.value = NB.id;
  const m = NB.lista.find((p) => p.id === NB.id);
  $("plInfo").textContent = (NB.id
    ? m ? `Guardada${m.por && m.por !== "equipo" ? " por " + quien(m.por) : ""} · ${hora(m.en)}` : ""
    : "Para guardar cambios, guárdalos como plantilla nueva.") + (NB.sucio ? " · ● cambios sin guardar" : "");
  $("plInfo").classList.toggle("sucio", NB.sucio);
  $("bGuardar").textContent = NB.id ? "💾 Guardar" : "💾 Guardar como plantilla nueva";
  $("bGuardarComo").hidden = !NB.id;
  $("bBorrarPl").hidden = !NB.id;
  $("plModo").textContent = NB.modo === "nube" ? (window.SVGN_NUBE.abierto ? "☁ Compartida con todo el equipo" : `☁ Compartida · ${NB.yo}`)
    : "💻 Solo en este computador (falta conectar la base compartida)";
  $("bSalir").hidden = NB.modo !== "nube" || !!window.SVGN_NUBE.abierto;
}

function irAPlantilla(id) {
  if (NB.sucio && !confirm("Tienes cambios sin guardar. ¿Cambiar de plantilla igual y perderlos?")) { pintarBarra(); return; }
  const u = new URL(location.href);
  if (id) u.searchParams.set("p", id); else u.searchParams.delete("p");
  NB.sucio = false;
  location.href = u.toString();
}

function pedirNombre(sugerido, titulo) {
  return new Promise((ok) => {
    $("plNombreTit").textContent = titulo || "Nombre de la plantilla";
    $("plNombre").value = sugerido || "";
    $("plNombreCaja").hidden = false;
    $("plNombre").focus();
    $("plNombre").select();
    const fin = (v) => { $("plNombreCaja").hidden = true; $("plNombreOk").onclick = $("plNombreNo").onclick = $("plNombre").onkeydown = null; ok(v); };
    $("plNombreOk").onclick = () => fin($("plNombre").value.trim());
    $("plNombreNo").onclick = () => fin("");
    $("plNombre").onkeydown = (ev) => { if (ev.key === "Enter") fin($("plNombre").value.trim()); if (ev.key === "Escape") fin(""); };
  });
}

// ➕ Banner nuevo: pide el nombre y abre la página en blanco, que se guarda sola con ese nombre
async function bannerNuevo() {
  const nombre = await pedirNombre("", "Nombre del banner nuevo");
  if (!nombre) return;
  if (NB.lista.some((p) => p.nombre.toLowerCase() === nombre.toLowerCase())) { estado(`Ya hay una plantilla «${nombre}». Usa otro nombre.`, true); return; }
  if (NB.sucio && !confirm("Tienes cambios sin guardar en este banner. ¿Crear el nuevo igual y perderlos?")) return;
  NB.sucio = false;
  const u = new URL(location.href);
  u.searchParams.delete("p");
  u.searchParams.set("nuevo", nombre);
  location.href = u.toString();
}

async function guardar(como, nombreDado) {
  let id = como ? "" : NB.id, nombre = nombreDado || NB.nombre;
  if (!id && !nombreDado) {
    nombre = await pedirNombre(como ? NB.nombre + " (copia)" : "");
    if (!nombre) return;
    if (NB.lista.some((p) => p.nombre.toLowerCase() === nombre.toLowerCase())) { estado(`Ya hay una plantilla «${nombre}». Usa otro nombre.`, true); return; }
  }
  $("bGuardar").disabled = true;
  estado("Guardando…");
  try {
    const texto = JSON.stringify(exportarEstado());
    let meta;
    try {
      meta = await almacen().guardar(id, nombre, texto, id ? NB.version : 0, false);
    } catch (e) {
      if (e.message !== "conflicto") throw e;
      if (!confirm(`${quien(e.meta.por)} guardó esta plantilla (${hora(e.meta.en)}) después de que la abriste.\n\n` +
        "Aceptar = guardar lo tuyo encima (se pierde lo de esa persona).\nCancelar = no guardar (puedes «Guardar como» otra).")) { estado("No se guardó."); return; }
      meta = await almacen().guardar(id, nombre, texto, NB.version, true);
    }
    Object.assign(NB, { id: meta.id, version: meta.version, nombre: meta.nombre, sucio: false });
    NB.lista = NB.lista.filter((p) => p.id !== meta.id).concat({ ...meta, por: NB.yo || meta.por });
    const u = new URL(location.href);
    u.searchParams.set("p", meta.id);
    history.replaceState(null, "", u);
    escuchar();
    almacen().registrar("guardar", `versión ${meta.version} · ${Math.round(texto.length / 1024)} KB`);
    estado(`✓ «${meta.nombre}» guardada (versión ${meta.version}, ${Math.round(texto.length / 1024)} KB).` +
      (NB.modo === "nube" ? " Todos ven ahora estos cambios." : " Por ahora solo en este computador."));
  } catch (e) {
    console.error(e);
    estado("No se pudo guardar: " + e.message, true);
  } finally {
    $("bGuardar").disabled = false;
    pintarBarra();
  }
}

// avisa (o carga sola si no hay cambios propios) cuando otra persona guarda la plantilla abierta
function escuchar() {
  if (NB.parar) NB.parar();
  if (!NB.id) return;
  NB.parar = almacen().escuchar(NB.id, (m) => {
    if (m.version <= NB.version) return;
    const i = NB.lista.findIndex((p) => p.id === m.id);
    if (i >= 0) NB.lista[i] = m;
    if (!NB.sucio) { location.reload(); return; }
    $("plAviso").hidden = false;
    $("plAvisoTxt").textContent = `${quien(m.por)} guardó cambios en «${m.nombre}» (${hora(m.en)}).`;
  });
}

// ---------------------------------------------------------------- arranque (lo llama app.js antes de mostrar el editor)
async function iniciarNube() {
  const cfg = window.SVGN_NUBE;
  if (cfg && cfg.firebase) {
    NB.modo = "nube";
    try {
      if (!(await iniciarSesion(cfg))) return false;
    } catch (e) {
      pantallaAcceso("No se pudo conectar con la base compartida: " + e.message, true);
      return false;
    }
    conectarAccesos();
  }
  try { NB.lista = await almacen().listar(); } catch (e) { console.error(e); NB.lista = []; }
  $("plSelect").onchange = () => irAPlantilla($("plSelect").value);
  $("bGuardar").onclick = () => guardar(false);
  $("bGuardarComo").onclick = () => guardar(true);
  $("bNuevo").onclick = bannerNuevo;
  $("bBorrarPl").onclick = async () => {
    if (!confirm(`¿Borrar la plantilla «${NB.nombre}» para todos? Esto no se puede deshacer.`)) return;
    await almacen().borrar(NB.id);
    NB.sucio = false;
    location.replace(location.pathname);   // vuelve a la base
  };
  $("plAvisoCargar").onclick = () => { NB.sucio = false; location.reload(); };
  window.addEventListener("beforeunload", (ev) => { if (NB.sucio) { ev.preventDefault(); ev.returnValue = ""; } });
  return true;
}

// después de iniciarEditor: abre la plantilla pedida en la dirección (?p=…)
async function abrirPlantillaPedida() {
  const q = new URLSearchParams(location.search), id = q.get("p"), nuevo = q.get("nuevo");
  if (nuevo && !id) {
    dejarEnBlanco();
    pintarBarra();
    const u = new URL(location.href);
    u.searchParams.delete("nuevo");
    history.replaceState(null, "", u);
    await guardar(true, nuevo.slice(0, 60));
    if (NB.id) estado(`✓ Banner nuevo «${NB.nombre}» creado en blanco y guardado. Empieza con «🖼️ Imagen nueva» (elemento o fondo).`);
  } else if (id) {
    try {
      estado("Abriendo la plantilla…");
      const { meta, datos } = await almacen().cargar(id);
      await importarEstado(datos);
      Object.assign(NB, { id, version: meta.version, nombre: meta.nombre });
    } catch (e) {
      console.error(e);
      estado("No se pudo abrir la plantilla: " + e.message + ". Se muestra la base.", true);
    }
  }
  pintarBarra();
  escuchar();
  setTimeout(() => (NB.listo = true), 800);   // lo que se arme al abrir no cuenta como cambio
}
