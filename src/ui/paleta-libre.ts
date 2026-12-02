import type { RGB } from '../types';

/**
 * Colores para la pintura libre: tonos vivos, pasteles y oscuros de todo el círculo
 * cromático, más tonos de piel, cafés y neutros. Van ordenados como una caja de lápices.
 */
export const PALETA_LIBRE: RGB[] = [
  [229, 57, 53],
  [244, 143, 177],
  [255, 112, 67],
  [255, 167, 38],
  [255, 213, 79],
  [255, 241, 118],
  [174, 213, 129],
  [102, 187, 106],
  [46, 125, 50],
  [77, 182, 172],
  [0, 151, 167],
  [129, 212, 250],
  [66, 165, 245],
  [21, 101, 192],
  [26, 35, 126],
  [179, 157, 219],
  [126, 87, 194],
  [74, 20, 140],
  [206, 147, 216],
  [173, 20, 87],
  [255, 224, 189],
  [234, 192, 134],
  [198, 134, 66],
  [141, 85, 36],
  [93, 64, 55],
  [255, 255, 255],
  [189, 189, 189],
  [117, 117, 117],
  [55, 71, 79],
  [33, 33, 33],
];

/** RGB → 0xRRGGBB, como se guarda el color de cada zona. */
export const empaquetarRgb = ([r, g, b]: RGB): number => (r << 16) | (g << 8) | b;
