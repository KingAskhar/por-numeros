import type { Lamina } from '../types';

/**
 * Un solo estilo de línea, como en un libro para colorear: entre zonas de números distintos,
 * una línea gris oscura, fina y pareja; entre piezas del mismo número (cortes de zonas grandes),
 * una línea muy suave para que no parezcan fronteras.
 */
export const ESTILO_LINEA = [
  { color: '#E3E6EC', grosor: 0.6 }, // piezas del mismo número
  { color: '#3A4150', grosor: 1.1 }, // borde entre números distintos
] as const;

/** Nivel de línea de cada cadena: 0 si separa piezas del mismo número, 1 si no. */
export function nivelesDeLinea(l: Lamina): Uint8Array {
  const c = l.contornos;
  const niveles = new Uint8Array(c.zonaA.length);
  for (let k = 0; k < c.zonaA.length; k++) {
    const za = c.zonaA[k];
    const zb = c.zonaB[k];
    if (za < 0 || zb < 0) continue;
    niveles[k] = l.colorDeZona[za] === l.colorDeZona[zb] ? 0 : 1;
  }
  return niveles;
}
