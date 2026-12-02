import type { Dificultad } from '../types';
import { rgbaALab } from './color';

/** Dos píxeles vecinos con una diferencia de color (ΔE76) mayor que esto forman un borde. */
const UMBRAL_BORDE = 12;
/** Máximo de números en una lámina con dificultad automática. */
export const TOPE_COLORES_AUTO = 150;

/**
 * Qué tan detallada es la imagen: fracción de pares de píxeles vecinos con un borde entre ellos.
 * Se calcula sobre la vista previa pequeña (resolución de «fácil»).
 */
export function densidadDeBordes(px: Uint8ClampedArray, W: number, H: number): number {
  const { L, A, B } = rgbaALab(px, W * H);
  let bordes = 0;
  let total = 0;
  for (let y = 0; y < H - 1; y++) {
    for (let x = 0; x < W - 1; x++) {
      const p = y * W + x;
      const q = p + 1;
      const r = p + W;
      const dx = Math.hypot(L[p] - L[q], A[p] - A[q], B[p] - B[q]);
      const dy = Math.hypot(L[p] - L[r], A[p] - A[r], B[p] - B[r]);
      total++;
      if (dx + dy > UMBRAL_BORDE) bordes++;
    }
  }
  return total ? bordes / total : 0;
}

/** Límites de densidad de bordes entre fácil → media → difícil (calibrados con la biblioteca). */
export const LIMITES_DIFICULTAD = { media: 0.1, dificil: 0.4 };

/**
 * Dificultad automática: más detalle en la imagen, zonas más pequeñas para que se reconozca;
 * nunca «experto», para que no resulte demasiado difícil. Determinista.
 */
export function dificultadAutomatica(px: Uint8ClampedArray, W: number, H: number): Dificultad {
  const d = densidadDeBordes(px, W, H);
  if (d < LIMITES_DIFICULTAD.media) return 'facil';
  if (d < LIMITES_DIFICULTAD.dificil) return 'media';
  return 'dificil';
}
