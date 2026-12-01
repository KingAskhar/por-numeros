import { deltaE2000, type ImagenLab } from './color';
import { type Centros, kmeans } from './quantize';

/** Tonos finos con los que se empieza; la fusión decide cuántos colores quedan. */
export const TONOS_INICIALES = 240;
const MUESTRA_KMEANS = 24000;
const MUESTRA_PESOS = 60000;

export interface ParametrosColor {
  /** dos tonos más parecidos que esto (ΔE2000) se vuelven un solo color */
  umbralDeltaE: number;
  /** un color que cubre menos de esta fracción de la imagen se absorbe en el más parecido */
  fraccionMinima: number;
}

/**
 * Calcula la paleta según la imagen, como Happy Color: en lugar de pedir N colores,
 * agrupa la imagen en muchos tonos finos y une, de a pares y empezando por los más
 * parecidos, los que el ojo no distingue (ΔE2000 < umbral). Luego absorbe los tonos
 * que casi no ocupan superficie. Un dibujo plano queda con pocos colores y una foto
 * con muchos. Determinista dado `rng`.
 */
export function coloresAutomaticos(
  lab: ImagenLab,
  n: number,
  params: ParametrosColor,
  rng: () => number,
): Centros {
  const inicial = kmeans(lab, n, Math.min(TONOS_INICIALES, n), rng, MUESTRA_KMEANS);
  const K = inicial.cL.length;
  const cl = Float64Array.from(inicial.cL);
  const ca = Float64Array.from(inicial.cA);
  const cb = Float64Array.from(inicial.cB);
  const peso = pesos(lab, n, inicial);
  const vivo = new Uint8Array(K).fill(1);

  const d = new Float32Array(K * K);
  const distancia = (i: number, j: number): number => deltaE2000(cl[i], ca[i], cb[i], cl[j], ca[j], cb[j]);
  for (let i = 0; i < K; i++) {
    for (let j = i + 1; j < K; j++) {
      const v = distancia(i, j);
      d[i * K + j] = v;
      d[j * K + i] = v;
    }
  }

  /** Une j en i (promedio ponderado por superficie) y actualiza las distancias de i. */
  const unir = (i: number, j: number): void => {
    const total = peso[i] + peso[j];
    if (total > 0) {
      cl[i] = (cl[i] * peso[i] + cl[j] * peso[j]) / total;
      ca[i] = (ca[i] * peso[i] + ca[j] * peso[j]) / total;
      cb[i] = (cb[i] * peso[i] + cb[j] * peso[j]) / total;
    }
    peso[i] = total;
    vivo[j] = 0;
    for (let q = 0; q < K; q++) {
      if (!vivo[q] || q === i) continue;
      const v = distancia(i, q);
      d[i * K + q] = v;
      d[q * K + i] = v;
    }
  };

  // 1) Unir los pares indistinguibles, siempre el más parecido primero.
  for (;;) {
    let mi = -1;
    let mj = -1;
    let dmin = Infinity;
    for (let i = 0; i < K; i++) {
      if (!vivo[i]) continue;
      for (let j = i + 1; j < K; j++) {
        if (vivo[j] && d[i * K + j] < dmin) {
          dmin = d[i * K + j];
          mi = i;
          mj = j;
        }
      }
    }
    if (mi < 0 || dmin >= params.umbralDeltaE) break;
    unir(mi, mj);
  }

  // 2) Absorber los tonos con muy poca superficie en su vecino de color más cercano.
  let total = 0;
  for (let i = 0; i < K; i++) total += peso[i];
  const minimo = total * params.fraccionMinima;
  for (;;) {
    let menor = -1;
    let vivos = 0;
    for (let i = 0; i < K; i++) {
      if (!vivo[i]) continue;
      vivos++;
      if (peso[i] < minimo && (menor < 0 || peso[i] < peso[menor])) menor = i;
    }
    if (menor < 0 || vivos <= 2) break;
    let destino = -1;
    for (let q = 0; q < K; q++) {
      if (vivo[q] && q !== menor && (destino < 0 || d[menor * K + q] < d[menor * K + destino])) destino = q;
    }
    unir(destino, menor);
  }

  const quedan: number[] = [];
  for (let i = 0; i < K; i++) if (vivo[i]) quedan.push(i);
  return {
    cL: Float32Array.from(quedan, (i) => cl[i]),
    cA: Float32Array.from(quedan, (i) => ca[i]),
    cB: Float32Array.from(quedan, (i) => cb[i]),
  };
}

/** Superficie aproximada de cada centro, contando una muestra regular de píxeles. */
function pesos(lab: ImagenLab, n: number, c: Centros): Float64Array {
  const K = c.cL.length;
  const peso = new Float64Array(K);
  const paso = Math.max(1, Math.floor(n / MUESTRA_PESOS));
  const { L, A, B } = lab;
  for (let p = 0; p < n; p += paso) {
    let mejor = 0;
    let bd = Infinity;
    for (let k = 0; k < K; k++) {
      const dl = L[p] - c.cL[k];
      const da = A[p] - c.cA[k];
      const db = B[p] - c.cB[k];
      const dd = dl * dl + da * da + db * db;
      if (dd < bd) {
        bd = dd;
        mejor = k;
      }
    }
    peso[mejor]++;
  }
  return peso;
}
