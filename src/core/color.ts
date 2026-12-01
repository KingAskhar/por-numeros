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

const RAD = Math.PI / 180;
const POT25_7 = Math.pow(25, 7);

/**
 * Diferencia de color CIEDE2000 entre dos colores Lab: ≈1 es apenas perceptible,
 * ≈2–3 se nota al comparar de cerca, > 5 son colores claramente distintos.
 */
export function deltaE2000(L1: number, a1: number, b1: number, L2: number, a2: number, b2: number): number {
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cm = (C1 + C2) / 2;
  const Cm7 = Math.pow(Cm, 7);
  const G = 0.5 * (1 - Math.sqrt(Cm7 / (Cm7 + POT25_7)));
  const ap1 = a1 * (1 + G);
  const ap2 = a2 * (1 + G);
  const Cp1 = Math.hypot(ap1, b1);
  const Cp2 = Math.hypot(ap2, b2);
  let hp1 = Math.atan2(b1, ap1) / RAD;
  if (hp1 < 0) hp1 += 360;
  let hp2 = Math.atan2(b2, ap2) / RAD;
  if (hp2 < 0) hp2 += 360;

  const dL = L2 - L1;
  const dC = Cp2 - Cp1;
  let dh = 0;
  if (Cp1 * Cp2 !== 0) {
    dh = hp2 - hp1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh / 2) * RAD);

  const Lm = (L1 + L2) / 2;
  const Cpm = (Cp1 + Cp2) / 2;
  let hm = hp1 + hp2;
  if (Cp1 * Cp2 !== 0) {
    if (Math.abs(hp1 - hp2) > 180) hm += hm < 360 ? 360 : -360;
    hm /= 2;
  }
  const T =
    1 -
    0.17 * Math.cos((hm - 30) * RAD) +
    0.24 * Math.cos(2 * hm * RAD) +
    0.32 * Math.cos((3 * hm + 6) * RAD) -
    0.2 * Math.cos((4 * hm - 63) * RAD);
  const dTheta = 30 * Math.exp(-Math.pow((hm - 275) / 25, 2));
  const Cpm7 = Math.pow(Cpm, 7);
  const Rc = 2 * Math.sqrt(Cpm7 / (Cpm7 + POT25_7));
  const Lm50 = (Lm - 50) * (Lm - 50);
  const Sl = 1 + (0.015 * Lm50) / Math.sqrt(20 + Lm50);
  const Sc = 1 + 0.045 * Cpm;
  const Sh = 1 + 0.015 * Cpm * T;
  const Rt = -Math.sin(2 * dTheta * RAD) * Rc;
  const tl = dL / Sl;
  const tc = dC / Sc;
  const th = dH / Sh;
  return Math.sqrt(tl * tl + tc * tc + th * th + Rt * tc * th);
}
