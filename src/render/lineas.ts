import { deltaE2000, rgbaALab } from '../core/color';
import type { Lamina } from '../types';

/**
 * Las líneas se dibujan con tres pesos según cuánto contrastan los colores a cada lado,
 * para que en la lámina en blanco se reconozca el dibujo (como en Happy Color): los
 * bordes de las figuras se marcan y las divisiones entre tonos parecidos casi no se ven.
 */
export const ESTILO_LINEA = [
  { color: '#DDE1E8', grosor: 0.7 }, // mismo color o casi igual (cortes de zonas grandes)
  { color: '#B3BAC7', grosor: 1 }, // tonos parecidos
  { color: '#6F7789', grosor: 1.7 }, // borde de figura
] as const;
const DELTA_E_SUAVE = 4;
const DELTA_E_FUERTE = 16;

/** Nivel de línea de cada cadena según la diferencia de color (ΔE2000) de las zonas que separa. */
export function nivelesDeLinea(l: Lamina): Uint8Array {
  const P = l.paleta.length;
  const px = new Uint8ClampedArray(P * 4);
  l.paleta.forEach(([r, g, b], i) => px.set([r, g, b, 255], i * 4));
  const { L, A, B } = rgbaALab(px, P);
  const c = l.contornos;
  const niveles = new Uint8Array(c.zonaA.length);
  for (let k = 0; k < c.zonaA.length; k++) {
    const za = c.zonaA[k];
    const zb = c.zonaB[k];
    if (za < 0 || zb < 0) continue;
    const i = l.colorDeZona[za];
    const j = l.colorDeZona[zb];
    const d = i === j ? 0 : deltaE2000(L[i], A[i], B[i], L[j], A[j], B[j]);
    niveles[k] = d < DELTA_E_SUAVE ? 0 : d < DELTA_E_FUERTE ? 1 : 2;
  }
  return niveles;
}
