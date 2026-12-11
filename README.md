# SVGneitor 3000

Página para armar el banner animado del Kino (SVG) cambiando el **monto del pozo** y los **datos del sorteo**, y descargarlo.

**Abrir:** https://rodneydelvalle.github.io/svgneitor3000/

## Cómo se usa

1. Escribe el monto (solo números; el «$» y los puntos se ponen solos).
2. Escribe la fecha y el número de sorteo de la barra roja.
3. Ajusta el brillo si quieres (color, intensidad, cuándo pasa).
4. Elige el **peso del archivo**: Alta (~0,7 MB, recomendado), Media (~0,45 MB), Liviana (~0,3 MB) u Original (~2,5 MB, sin comprimir). La guía de la web pide menos de 1,5 MB.
5. Pulsa **Descargar banner**: el SVG queda en tu carpeta de Descargas.

Todo se arma en el navegador; no se sube nada a ningún servidor y no hace falta Photoshop.

## Objetos y animación (como en After Effects)

- **Línea de tiempo**: muestra la duración total (8,8 s, en bucle), cuándo se ve cada objeto y sus fotogramas ◆. Clic en la regla para ir a un momento; ▶/⏸ o barra espaciadora para reproducir.
- **Mover y escalar a mano**: haz clic en un objeto de la vista y arrástralo; las esquinas del marco lo escalan (Shift = en línea recta). Con «prepara un fotograma» la pose queda sin guardar hasta pulsar **◆ Marcar fotograma** (Esc la descarta); con «mueve el objeto en toda la animación» cambia su lugar y tamaño base.
- **Una línea por propiedad**: el objeto elegido muestra 4 líneas (Escala, Opacidad, Posición X y Posición Y), cada una con sus propios fotogramas y su curva. **◆+** marca solo esa propiedad en el tiempo actual; **◆ Marcar fotograma** guarda lo que cambiaste con el mouse (o las 4 si no hay cambios).
- **Fotogramas**: se editan en la tabla (con una pestaña por propiedad: tiempo, valor y curva), se arrastran en la línea de tiempo y se borran con **✕ Borrar fotograma** o la tecla Supr.
- **〰 Suavizar** (como el Easy Ease de After): clic en un ◆ → llega y sale suave, solo al llegar o solo al salir, con fuerza ajustable; **Suavizar todos** suaviza todas las líneas del objeto.
- **Animación automática**: pop-up, pop-up + latidos, sube con rebote, zoom suave, latido continuo, aparecer o fijo, con su inicio, duración y rebote.
- **Cambiar imagen**: cada objeto (botón Jugar, millones, auto, regalos, fondo) puede llevar una imagen nueva, que se ajusta sola al tamaño del original.
- **🖼️ Imagen nueva**: agrega un elemento nuevo o cambia el fondo. Si eliges varias imágenes a la vez, entran como **secuencia de cuadros** (por ejemplo una explosión), ordenadas por nombre, con cuadros por segundo, inicio, una vez o en bucle, y la opción de usar 1 de cada 2 o 3 cuadros para alivianar.
- **Capas**: el orden en que se ven (la de arriba, por delante). Se cambia arrastrando una fila sobre otra; también se pueden reordenar las partes fijas de la plantilla. El fondo queda siempre atrás.
- **Eliminar (Supr)**: borra lo último que tocaste. Si fue un fotograma ◆, borra el fotograma; si fue un elemento (en la vista, los botones de objetos o Capas), lo saca del banner. Los elementos agregados se quitan; las partes de la plantilla quedan en Capas con 🚫 para volver a ponerlas. **Ctrl+Z** deshace.
- **Plantillas y 💾 Guardar**: la **Base** (el banner original) nunca cambia. Con «Guardar como plantilla nueva» todo lo hecho (monto, datos, brillo, imágenes, elementos, animaciones y capas) queda guardado con un nombre; quien la abra después ve esos cambios, y «Guardar» los actualiza. Si otra persona guardó mientras la tenías abierta, la página avisa antes de pisar sus cambios.
- **➕ Banner nuevo**: pide un nombre y crea un banner **en blanco** (sin fondo ni partes del Kino), guardado al tiro para todos. Se arma con «🖼️ Imagen nueva» (como elemento o como fondo) y se guarda con 💾.

## Cómo está hecho

- `datos/glifos/`: cada número y el «$» dibujados en Photoshop con los efectos de `MONTO.psd` (capa A = sombra y borde, capa B = cara). La página los pega letra por letra con el interletraje de la fuente.
- `datos/barra.png`: la barra roja de `datos_sorteo.psd` sin texto; el texto se escribe encima con Alfa Slab One.
- `datos/plantilla.svg`: el banner con marcas donde van el monto, la barra y el brillo.
- `datos/config.json`: medidas y posiciones.
- `editor.js`: objetos, capas, fotogramas y línea de tiempo.
- `nube.js` + `nube-config.js`: plantillas guardadas. Con `SVGN_NUBE = null` se guardan solo en el navegador (IndexedDB); con la configuración de Firebase se comparten (Firestore, en partes de 900 KB) y se entra con un enlace al correo de Lotería, solo los correos autorizados (panel 👥 Accesos). Reglas en `firestore.rules`.
- `img/banner_animado.webm` / `.mp4`: la animación de la cabecera (1280×720, en loop).

Estos archivos se generan con `web/construir_web.py` del kit privado (necesita Photoshop y los PSD). Si cambian los PSD o el banner, se vuelve a generar y se sube aquí.

La fuente Alfa Slab One se distribuye con la licencia SIL Open Font License (`fuentes/OFL.txt`).
