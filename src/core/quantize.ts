import type { ImagenLab } from './color';

const MUESTRA_MAX = 16000;
const ITERACIONES_MAX = 24;

export interface Centros {
  cL: Float32Array;
  cA: Float32Array;
  cB: Float32Array;
}

/** k-means++ en espacio Lab sobre una muestra de píxeles. Determinista dado `rng`. */
export function kmeans(lab: ImagenLab, n: number, k: number, rng: () => number): Centros {
  const { L, A, B } = lab;
  const S = Math.min(n, MUESTRA_MAX);
  const idx = new Int32Array(S);
  for (let i = 0; i < S; i++) idx[i] = Math.floor(rng() * n);

  const cL = new Float32Array(k);
  const cA = new Float32Array(k);
  const cB = new Float32Array(k);
  const p0 = idx[Math.floor(rng() * S)];
  cL[0] = L[p0];
  cA[0] = A[p0];
  cB[0] = B[p0];

  // Siembra k-means++: cada centro nuevo con probabilidad proporcional a la distancia².
  const dmin = new Float32Array(S).fill(Infinity);
  for (let c = 1; c < k; c++) {
    let suma = 0;
    for (let s = 0; s < S; s++) {
      const p = idx[s];
      const dl = L[p] - cL[c - 1];
      const da = A[p] - cA[c - 1];
      const db = B[p] - cB[c - 1];
      const dd = dl * dl + da * da + db * db;
      if (dd < dmin[s]) dmin[s] = dd;
      suma += dmin[s];
    }
    let r = rng() * suma;
    let elegido = S - 1;
    for (let s = 0; s < S; s++) {
      r -= dmin[s];
      if (r <= 0) {
        elegido = s;
        break;
      }
    }
    const p = idx[elegido];
    cL[c] = L[p];
    cA[c] = A[p];
    cB[c] = B[p];
  }

  const sL = new Float64Array(k);
  const sA = new Float64Array(k);
  const sB = new Float64Array(k);
  const cnt = new Int32Array(k);
  for (let it = 0; it < ITERACIONES_MAX; it++) {
    sL.fill(0);
    sA.fill(0);
    sB.fill(0);
    cnt.fill(0);
    for (let s = 0; s < S; s++) {
      const p = idx[s];
      let mejor = 0;
      let bd = Infinity;
      for (let c = 0; c < k; c++) {
        const dl = L[p] - cL[c];
        const da = A[p] - cA[c];
        const db = B[p] - cB[c];
        const dd = dl * dl + da * da + db * db;
        if (dd < bd) {
          bd = dd;
          mejor = c;
        }
      }
      sL[mejor] += L[p];
      sA[mejor] += A[p];
      sB[mejor] += B[p];
      cnt[mejor]++;
    }
    let movimiento = 0;
    for (let c = 0; c < k; c++) {
      if (cnt[c] === 0) {
        const p = idx[Math.floor(rng() * S)];
        cL[c] = L[p];
        cA[c] = A[p];
        cB[c] = B[p];
        movimiento += 100;
        continue;
      }
      const nl = sL[c] / cnt[c];
      const na = sA[c] / cnt[c];
      const nb = sB[c] / cnt[c];
      movimiento += Math.abs(nl - cL[c]) + Math.abs(na - cA[c]) + Math.abs(nb - cB[c]);
      cL[c] = nl;
      cA[c] = na;
      cB[c] = nb;
    }
    if (movimiento < 0.05 * k) break;
  }
  return { cL, cA, cB };
}

/** Asigna cada píxel al centro más cercano. */
export function asignar(lab: ImagenLab, n: number, centros: Centros): Int32Array {
  const { L, A, B } = lab;
  const { cL, cA, cB } = centros;
  const k = cL.length;
  const etiqueta = new Int32Array(n);
  for (let p = 0; p < n; p++) {
    let mejor = 0;
    let bd = Infinity;
    for (let c = 0; c < k; c++) {
      const dl = L[p] - cL[c];
      const da = A[p] - cA[c];
      const db = B[p] - cB[c];
      const dd = dl * dl + da * da + db * db;
      if (dd < bd) {
        bd = dd;
        mejor = c;
      }
    }
    etiqueta[p] = mejor;
  }
  return etiqueta;
}

/**
 * Une los centros que no se distinguen a simple vista (distancia Lab ΔE76 < `umbral`).
 * En imágenes planas (dibujos, logos) evita tener varios números para el «mismo» color.
 * Determinista: conserva el primer centro de cada grupo, en orden.
 */
export function fusionarCentrosCercanos(centros: Centros, umbral: number): Centros {
  const { cL, cA, cB } = centros;
  const umbral2 = umbral * umbral;
  const conservar: number[] = [];
  for (let c = 0; c < cL.length; c++) {
    let duplicado = false;
    for (const q of conservar) {
      const dl = cL[c] - cL[q];
      const da = cA[c] - cA[q];
      const db = cB[c] - cB[q];
      if (dl * dl + da * da + db * db < umbral2) {
        duplicado = true;
        break;
      }
    }
    if (!duplicado) conservar.push(c);
  }
  return {
    cL: Float32Array.from(conservar, (c) => cL[c]),
    cA: Float32Array.from(conservar, (c) => cA[c]),
    cB: Float32Array.from(conservar, (c) => cB[c]),
  };
}
