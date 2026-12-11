// SVGneitor 3000 — conexión con la base compartida (proyecto de Firebase «svgneitor-loteria», plan gratis Spark).
// Esta configuración no es secreta (va en toda página que use Firebase): lo que protege los datos son las reglas
// de Firestore (firestore.rules), que solo dejan entrar a los correos autorizados.
// «admins»: correos que siempre pueden entrar y que dan o quitan accesos (deben coincidir con firestore.rules).
// Si se pone window.SVGN_NUBE = null, «Guardar» vuelve a guardar solo en el computador.
window.SVGN_NUBE = {
  firebase: {
    apiKey: "AIzaSyAZCKUfOOSu2MpWYJjjoCcI4hQKuktEVwk",
    authDomain: "svgneitor-loteria.firebaseapp.com",
    projectId: "svgneitor-loteria",
    storageBucket: "svgneitor-loteria.firebasestorage.app",
    messagingSenderId: "206626778941",
    appId: "1:206626778941:web:4c7b3623b774b19a59df54",
  },
  abierto: true,   // sin inicio de sesión: la página entra sola. Con false vuelve a pedir el correo de Lotería.
  admins: ["rdelvalle@loteria.cl"],
};
