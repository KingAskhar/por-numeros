import type { Lamina } from '../types';

/**
 * Un solo estilo de línea, como en un libro para colorear: entre zonas de números distintos,
 * una línea gris oscura, fina y pareja; entre piezas del mismo número (cortes de zonas grandes),
 * una línea muy suave para que no parezcan fronteras.
 */
export const ESTILO_LINEA = [
  // piezas del mismo número
  { color: '#E3E6EC', grosor: 0.6, anchoTrabajo: 0.3 },
  // borde entre números distintos
  { color: '#3A4150', grosor: 1.1, anchoTrabajo: 0.8 },
] as const;
/*
 * `grosor`: múltiplo del trazo base del PDF y el SVG. `anchoTrabajo`: ancho en el tablero, en
 * píxeles de trabajo (se escala con K y con el zoom). Con la lámina entera en un teléfono el
 * tablero se ve a un cuarto de su tamaño o menos: un ancho fijo de ~1 px de lienzo quedaba en
 * una fracción de píxel, tenue y entrecortado. 0,8 px de trabajo son 2–3 px de lienzo.
 */

/**
 * Nivel de línea de cada cadena: 0 si separa piezas del mismo color (el mismo número, o el mismo
 * color con otro número porque cae en otra parte de la imagen), 1 si no.
 */
export function nivelesDeLinea(l: Lamina): Uint8Array {
  const c = l.contornos;
  const rgb = l.paleta.map(([r, g, b]) => (r << 16) | (g << 8) | b);
  const niveles = new Uint8Array(c.zonaA.length);
  for (let k = 0; k < c.zonaA.length; k++) {
    const za = c.zonaA[k];
    const zb = c.zonaB[k];
    if (za < 0 || zb < 0) continue;
    niveles[k] = rgb[l.colorDeZona[za]] === rgb[l.colorDeZona[zb]] ? 0 : 1;
  }
  return niveles;
}
