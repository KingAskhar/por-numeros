import type { RGB } from '../types';
import { deltaE2000, luminancia, rgbaALab } from './color';

/** Solo cuentan los píxeles a esta distancia del borde de su zona (la guía puede estar corrida 1–3 px). */
const MARGEN_BORDE = 3;

export interface ColoresGuia {
  /** paleta base, de oscuro a claro */
  paleta: RGB[];
  /** índice en `paleta` de cada grupo de color */
  remap: Int32Array;
  /** grupo de color de cada zona */
  colorDeZona: Int32Array;
}

/**
 * Colores de un dibujo tomados de una imagen guía alineada con él (la versión coloreada por el
 * ilustrador): el color de cada zona es el promedio de la guía en su interior, lejos de los
 * bordes; después las zonas de colores casi iguales (ΔE2000 < `umbral`) se agrupan en un solo
 * color, de la zona más grande a la más chica. Función pura y determinista.
 */
export function coloresDesdeGuia(
  guia: Uint8ClampedArray,
  zona: Int32Array,
  dist: Float32Array,
  lineas: Uint8Array,
  totalZonas: number,
  areaDeZona: Int32Array,
  umbral: number,
): ColoresGuia {
  const n = zona.length;
  const R = totalZonas;
  // Promedios RGB por zona: primero solo el interior; si una zona no tiene interior, toda la zona.
  const suma = new Float64Array(R * 4);
  const sumaTodo = new Float64Array(R * 4);
  for (let p = 0, j = 0; p < n; p++, j += 4) {
    if (lineas[p]) continue;
    const z = zona[p] * 4;
    sumaTodo[z] += guia[j];
    sumaTodo[z + 1] += guia[j + 1];
    sumaTodo[z + 2] += guia[j + 2];
    sumaTodo[z + 3]++;
    if (dist[p] < MARGEN_BORDE) continue;
    suma[z] += guia[j];
    suma[z + 1] += guia[j + 1];
    suma[z + 2] += guia[j + 2];
    suma[z + 3]++;
  }
  const media = new Uint8ClampedArray(R * 4);
  for (let z = 0; z < R; z++) {
    const s = suma[z * 4 + 3] > 0 ? suma : sumaTodo;
    const c = s[z * 4 + 3] || 1;
    media[z * 4] = Math.round(s[z * 4] / c);
    media[z * 4 + 1] = Math.round(s[z * 4 + 1] / c);
    media[z * 4 + 2] = Math.round(s[z * 4 + 2] / c);
    media[z * 4 + 3] = 255;
  }
  const lab = rgbaALab(media, R);

  // Agrupar: de la zona más grande a la más chica, cada zona va al grupo más parecido si está
  // dentro del umbral; si no, abre un grupo. El grupo guarda el promedio ponderado por área.
  const orden = Array.from({ length: R }, (_, z) => z).sort((a, b) => areaDeZona[b] - areaDeZona[a] || a - b);
  const gL: number[] = [];
  const gA: number[] = [];
  const gB: number[] = [];
  const gRGB: number[][] = [];
  const gPeso: number[] = [];
  const grupo = new Int32Array(R);
  for (const z of orden) {
    let mejor = -1;
    let dmin = umbral;
    for (let g = 0; g < gL.length; g++) {
      const d = deltaE2000(lab.L[z], lab.A[z], lab.B[z], gL[g], gA[g], gB[g]);
      if (d < dmin) {
        dmin = d;
        mejor = g;
      }
    }
    const w = Math.max(1, areaDeZona[z]);
    if (mejor < 0) {
      mejor = gL.length;
      gL.push(lab.L[z]);
      gA.push(lab.A[z]);
      gB.push(lab.B[z]);
      gRGB.push([media[z * 4] * w, media[z * 4 + 1] * w, media[z * 4 + 2] * w]);
      gPeso.push(w);
    } else {
      // El tono del grupo lo fija su primera zona (la más grande); el RGB final es el promedio.
      gRGB[mejor][0] += media[z * 4] * w;
      gRGB[mejor][1] += media[z * 4 + 1] * w;
      gRGB[mejor][2] += media[z * 4 + 2] * w;
      gPeso[mejor] += w;
    }
    grupo[z] = mejor;
  }

  const colores: RGB[] = gRGB.map((c, g) => [
    Math.round(c[0] / gPeso[g]),
    Math.round(c[1] / gPeso[g]),
    Math.round(c[2] / gPeso[g]),
  ]);
  const indices = colores.map((_, i) => i);
  indices.sort((a, b) => luminancia(colores[a]) - luminancia(colores[b]) || a - b);
  const remap = new Int32Array(colores.length);
  indices.forEach((g, i) => (remap[g] = i));
  return { paleta: indices.map((g) => colores[g]), remap, colorDeZona: grupo };
}
