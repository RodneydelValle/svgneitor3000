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

## Cómo está hecho

- `datos/glifos/`: cada número y el «$» dibujados en Photoshop con los efectos de `MONTO.psd` (capa A = sombra y borde, capa B = cara). La página los pega letra por letra con el interletraje de la fuente.
- `datos/barra.png`: la barra roja de `datos_sorteo.psd` sin texto; el texto se escribe encima con Alfa Slab One.
- `datos/plantilla.svg`: el banner con marcas donde van el monto, la barra y el brillo.
- `datos/config.json`: medidas y posiciones.

Estos archivos se generan con `web/construir_web.py` del kit privado (necesita Photoshop y los PSD). Si cambian los PSD o el banner, se vuelve a generar y se sube aquí.

La fuente Alfa Slab One se distribuye con la licencia SIL Open Font License (`fuentes/OFL.txt`).
