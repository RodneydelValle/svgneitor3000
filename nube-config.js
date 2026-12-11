// SVGneitor 3000 — conexión con la base compartida (Firebase de Lotería).
// Mientras esto sea null, «Guardar» guarda solo en este computador (para probar).
// Cuando exista el proyecto de Firebase, pega aquí su firebaseConfig (no es secreto: lo que protege son las reglas)
// y escribe en «admins» los correos que pueden dar y quitar accesos.
window.SVGN_NUBE = null;
/* Ejemplo:
window.SVGN_NUBE = {
  firebase: {
    apiKey: "…",
    authDomain: "svgneitor-loteria.firebaseapp.com",
    projectId: "svgneitor-loteria",
    appId: "…",
  },
  admins: ["tu.correo@loteria.cl"],
};
*/
