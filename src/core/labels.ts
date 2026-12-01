import type { Etiquetas } from '../types';

export interface DatosEtiquetas {
  etiquetas: Etiquetas;
  /** minX, minY, maxX, maxY por zona (inclusive) */
  bbox: Int32Array;
}

/** Un punto cuenta como «casi tan interior» como el polo si su distancia llega a este factor. */
const FACTOR_CASI_POLO = 0.9;

/**
 * Coloca la etiqueta de cada zona cerca de su punto más interior (polo de inaccesibilidad
 * aproximado con la transformada de distancia). Entre los puntos casi tan interiores como el
 * polo elige el más cercano al centro de masa, así en franjas largas el número queda centrado
 * y no pegado a un extremo. También calcula la caja delimitadora de cada zona.
 */
export function calcularEtiquetas(
  zona: Int32Array,
  distancia: Float32Array,
  W: number,
  H: number,
  total: number,
): DatosEtiquetas {
  const x = new Int32Array(total);
  const y = new Int32Array(total);
  const radio = new Float32Array(total);
  const maximo = new Float32Array(total);
  const sx = new Float64Array(total);
  const sy = new Float64Array(total);
  const area = new Int32Array(total);
  const bbox = new Int32Array(total * 4);
  for (let z = 0; z < total; z++) {
    bbox[z * 4] = W;
    bbox[z * 4 + 1] = H;
    bbox[z * 4 + 2] = -1;
    bbox[z * 4 + 3] = -1;
  }
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const p = py * W + px;
      const z = zona[p];
      if (distancia[p] > maximo[z]) maximo[z] = distancia[p];
      sx[z] += px;
      sy[z] += py;
      area[z]++;
      const b = z * 4;
      if (px < bbox[b]) bbox[b] = px;
      if (py < bbox[b + 1]) bbox[b + 1] = py;
      if (px > bbox[b + 2]) bbox[b + 2] = px;
      if (py > bbox[b + 3]) bbox[b + 3] = py;
    }
  }
  const mejor = new Float64Array(total).fill(Infinity);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const p = py * W + px;
      const z = zona[p];
      const d = distancia[p];
      if (d < maximo[z] * FACTOR_CASI_POLO) continue;
      const dx = px - sx[z] / area[z];
      const dy = py - sy[z] / area[z];
      const d2 = dx * dx + dy * dy;
      if (d2 < mejor[z]) {
        mejor[z] = d2;
        x[z] = px;
        y[z] = py;
        radio[z] = d;
      }
    }
  }
  return { etiquetas: { x, y, radio }, bbox };
}
