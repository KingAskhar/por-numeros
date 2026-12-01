import type { RGB } from '../types';

/** sRGB 0–255 → componente lineal 0–1, precalculado. */
export const SRGB_A_LINEAL = (() => {
  const t = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    t[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  return t;
})();

const fLab = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

export interface ImagenLab {
  L: Float32Array;
  A: Float32Array;
  B: Float32Array;
}

/** Convierte píxeles RGBA a CIELAB (iluminante D65). */
export function rgbaALab(px: Uint8ClampedArray, n: number): ImagenLab {
  const L = new Float32Array(n);
  const A = new Float32Array(n);
  const B = new Float32Array(n);
  const lin = SRGB_A_LINEAL;
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const r = lin[px[j]];
    const g = lin[px[j + 1]];
    const b = lin[px[j + 2]];
    const fx = fLab((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
    const fy = fLab(r * 0.2126 + g * 0.7152 + b * 0.0722);
    const fz = fLab((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
    L[i] = 116 * fy - 16;
    A[i] = 500 * (fx - fy);
    B[i] = 200 * (fy - fz);
  }
  return { L, A, B };
}

/** Luminancia percibida aproximada (0–255), para ordenar la paleta y elegir texto claro u oscuro. */
export const luminancia = (c: RGB): number => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

/** Empaqueta RGB en un entero ABGR (orden de memoria de ImageData en little-endian). */
export const empaquetar = (r: number, g: number, b: number): number =>
  ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;

export const rgbCss = (c: RGB): string => `rgb(${c[0]},${c[1]},${c[2]})`;

export const hex = (c: RGB): string =>
  '#' +
  c
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
