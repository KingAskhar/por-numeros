import type { RGB } from '../types';
import { luminancia } from './color';

/**
 * Color promedio RGB de cada grupo, ordenado de oscuro a claro, sin grupos vacíos.
 * Los píxeles marcados en `excluir` (trazos, tonos de borde) no tiñen el color; si un grupo solo
 * tiene píxeles excluidos, se promedian esos para no dejarlo sin color.
 */
export function calcularPaleta(
  px: Uint8ClampedArray,
  etiqueta: Int32Array,
  n: number,
  k: number,
  excluir: Uint8Array,
): { paleta: RGB[]; remap: Int32Array } {
  const suma = new Float64Array(k * 4);
  const sumaTodo = new Float64Array(k * 4);
  for (let p = 0, j = 0; p < n; p++, j += 4) {
    const q = etiqueta[p] * 4;
    const destino = excluir[p] ? sumaTodo : suma;
    destino[q] += px[j];
    destino[q + 1] += px[j + 1];
    destino[q + 2] += px[j + 2];
    destino[q + 3]++;
  }
  const grupos: { c: number; rgb: RGB }[] = [];
  for (let c = 0; c < k; c++) {
    const s = suma[c * 4 + 3] > 0 ? suma : sumaTodo;
    const cnt = s[c * 4 + 3];
    if (cnt > 0) {
      grupos.push({
        c,
        rgb: [Math.round(s[c * 4] / cnt), Math.round(s[c * 4 + 1] / cnt), Math.round(s[c * 4 + 2] / cnt)],
      });
    }
  }
  grupos.sort((a, b) => luminancia(a.rgb) - luminancia(b.rgb) || a.c - b.c);
  const remap = new Int32Array(k).fill(-1);
  grupos.forEach((g, i) => (remap[g.c] = i));
  return { paleta: grupos.map((g) => g.rgb), remap };
}
