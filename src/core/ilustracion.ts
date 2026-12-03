import type { ImagenLab } from './color';
import type { Centros } from './quantize';

/**
 * Ilustraciones de colores planos con líneas (anime, caricaturas, logos): casi toda la imagen
 * está pintada con unos pocos colores exactos y lo demás son bordes (antialias, compresión).
 * Para estas imágenes los colores son solo los «picos» del histograma, y los tonos intermedios
 * del borde se reparten entre las zonas vecinas en lugar de volverse zonas propias.
 */

/** Píxeles de muestra para el histograma. */
const MUESTRA = 40000;
/** Lado de cada celda del histograma, en unidades Lab. */
const PASO_CELDA = 4;
const CELDAS_L = Math.ceil(101 / PASO_CELDA);
const CELDAS_AB = Math.ceil(256 / PASO_CELDA);
/** Dos picos más cercanos que esto (distancia Lab) son el mismo color. */
const SEPARACION_PICOS = 12;
/** Un pico debe juntar al menos esta fracción de la muestra. */
const FRACCION_PICO = 0.003;
const MAX_CANDIDATOS = 48;
/** Alrededor de un color plano, casi todos sus píxeles caen a menos de esto (ruido de compresión). */
const RADIO_NUCLEO = 6;
/** Radio con el que se mide si el pico es nítido o es parte de un degradado. */
const RADIO_EXTENDIDO = 16;
/** Fracción mínima núcleo / extendido para que un pico sea un color plano. */
const NITIDEZ_MINIMA = 0.7;
/** Con más colores planos que esto, la imagen ya no se trata como ilustración. */
const MAX_COLORES = 24;
/** Fracción de la imagen que deben cubrir los colores planos. */
const COBERTURA_MINIMA = 0.8;
/** Un píxel más lejos que esto de todo color plano es un tono intermedio (borde). */
const RADIO_ASIGNACION = 10;
/** Dos píxeles vecinos más parecidos que esto (distancia Lab) son «lisos» entre sí. */
const UMBRAL_VECINO = 6;
/** Fracción mínima de vecinos lisos: descarta fotos con grano o textura. */
const LISURA_MINIMA = 0.8;

export interface ColoresPlanos extends Centros {
  /** fracción de la muestra que cae en el núcleo de algún color plano */
  cobertura: number;
  /** fracción de la muestra cuyo vecino de la derecha tiene casi el mismo color */
  lisura: number;
}

interface Picos {
  cL: Float64Array;
  cA: Float64Array;
  cB: Float64Array;
  k: number;
}

const celda = (L: number, a: number, b: number): number => {
  const iL = Math.min(CELDAS_L - 1, Math.max(0, Math.floor(L / PASO_CELDA)));
  const ia = Math.min(CELDAS_AB - 1, Math.max(0, Math.floor((a + 128) / PASO_CELDA)));
  const ib = Math.min(CELDAS_AB - 1, Math.max(0, Math.floor((b + 128) / PASO_CELDA)));
  return (iL * CELDAS_AB + ia) * CELDAS_AB + ib;
};

/** Índice del pico más cercano al píxel p; su distancia² queda en `dist2[0]`. */
function masCercano(lab: ImagenLab, p: number, picos: Picos, dist2: Float64Array): number {
  let mejor = -1;
  let bd = Infinity;
  for (let c = 0; c < picos.k; c++) {
    const dl = lab.L[p] - picos.cL[c];
    const da = lab.A[p] - picos.cA[c];
    const db = lab.B[p] - picos.cB[c];
    const dd = dl * dl + da * da + db * db;
    if (dd < bd) {
      bd = dd;
      mejor = c;
    }
  }
  dist2[0] = bd;
  return mejor;
}

/** Celdas más pobladas del histograma Lab, separadas entre sí. Determinista. */
function candidatos(lab: ImagenLab, n: number, paso: number, S: number): Picos {
  const cuenta = new Int32Array(CELDAS_L * CELDAS_AB * CELDAS_AB);
  for (let p = 0; p < n; p += paso) cuenta[celda(lab.L[p], lab.A[p], lab.B[p])]++;
  const minimo = FRACCION_PICO * S;
  const pobladas: number[] = [];
  for (let i = 0; i < cuenta.length; i++) if (cuenta[i] >= minimo) pobladas.push(i);
  pobladas.sort((a, b) => cuenta[b] - cuenta[a] || a - b);
  const picos: Picos = {
    cL: new Float64Array(MAX_CANDIDATOS),
    cA: new Float64Array(MAX_CANDIDATOS),
    cB: new Float64Array(MAX_CANDIDATOS),
    k: 0,
  };
  for (const i of pobladas) {
    if (picos.k === MAX_CANDIDATOS) break;
    const L = (Math.floor(i / (CELDAS_AB * CELDAS_AB)) + 0.5) * PASO_CELDA;
    const a = ((Math.floor(i / CELDAS_AB) % CELDAS_AB) + 0.5) * PASO_CELDA - 128;
    const b = ((i % CELDAS_AB) + 0.5) * PASO_CELDA - 128;
    let lejos = true;
    for (let c = 0; c < picos.k && lejos; c++) {
      if (Math.hypot(L - picos.cL[c], a - picos.cA[c], b - picos.cB[c]) < SEPARACION_PICOS) lejos = false;
    }
    if (!lejos) continue;
    picos.cL[picos.k] = L;
    picos.cA[picos.k] = a;
    picos.cB[picos.k] = b;
    picos.k++;
  }
  return picos;
}

/** Mueve cada pico al promedio de las muestras de su núcleo. */
function afinar(lab: ImagenLab, n: number, paso: number, picos: Picos): void {
  const { k } = picos;
  const suma = new Float64Array(k * 4);
  const dist2 = new Float64Array(1);
  const radio2 = (RADIO_NUCLEO * 1.5) ** 2;
  for (let p = 0; p < n; p += paso) {
    const c = masCercano(lab, p, picos, dist2);
    if (c < 0 || dist2[0] > radio2) continue;
    suma[c * 4] += lab.L[p];
    suma[c * 4 + 1] += lab.A[p];
    suma[c * 4 + 2] += lab.B[p];
    suma[c * 4 + 3]++;
  }
  for (let c = 0; c < k; c++) {
    const cnt = suma[c * 4 + 3];
    if (!cnt) continue;
    picos.cL[c] = suma[c * 4] / cnt;
    picos.cA[c] = suma[c * 4 + 1] / cnt;
    picos.cB[c] = suma[c * 4 + 2] / cnt;
  }
}

/**
 * Colores planos de la imagen: los picos nítidos del histograma (un color exacto con un poco de
 * ruido), no los tonos de un degradado. Función pura y determinista.
 */
export function coloresPlanos(lab: ImagenLab, W: number, H: number): ColoresPlanos {
  const n = W * H;
  const paso = Math.max(1, Math.floor(n / MUESTRA));
  const S = Math.ceil(n / paso);
  const picos = candidatos(lab, n, paso, S);
  afinar(lab, n, paso, picos);

  // Nitidez: qué parte de lo que rodea al pico está concentrada en su núcleo.
  const { k } = picos;
  const nucleo = new Float64Array(k);
  const extendido = new Float64Array(k);
  const dist2 = new Float64Array(1);
  for (let p = 0; p < n; p += paso) {
    const c = masCercano(lab, p, picos, dist2);
    if (c < 0) continue;
    if (dist2[0] <= RADIO_EXTENDIDO * RADIO_EXTENDIDO) extendido[c]++;
    if (dist2[0] <= RADIO_NUCLEO * RADIO_NUCLEO) nucleo[c]++;
  }
  const quedan: number[] = [];
  let cubiertas = 0;
  for (let c = 0; c < k; c++) {
    if (nucleo[c] >= FRACCION_PICO * S && nucleo[c] >= NITIDEZ_MINIMA * extendido[c]) {
      quedan.push(c);
      cubiertas += nucleo[c];
    }
  }
  return {
    cL: Float32Array.from(quedan, (c) => picos.cL[c]),
    cA: Float32Array.from(quedan, (c) => picos.cA[c]),
    cB: Float32Array.from(quedan, (c) => picos.cB[c]),
    cobertura: S ? cubiertas / S : 0,
    lisura: lisura(lab, W, n, paso),
  };
}

/** Fracción de píxeles de muestra casi iguales a su vecino de la derecha (el grano la baja). */
function lisura(lab: ImagenLab, W: number, n: number, paso: number): number {
  let lisos = 0;
  let total = 0;
  const limite = UMBRAL_VECINO * UMBRAL_VECINO;
  // Con un paso múltiplo del ancho se medirían siempre las mismas columnas: se corre en uno.
  const salto = paso > 1 && W % paso === 0 ? paso + 1 : paso;
  for (let p = 0; p < n; p += salto) {
    if (p % W === W - 1) continue;
    const dl = lab.L[p] - lab.L[p + 1];
    const da = lab.A[p] - lab.A[p + 1];
    const db = lab.B[p] - lab.B[p + 1];
    total++;
    if (dl * dl + da * da + db * db < limite) lisos++;
  }
  return total ? lisos / total : 0;
}

/** ¿Los colores planos alcanzan para tratar la imagen como ilustración? */
export const esPlana = (c: ColoresPlanos): boolean =>
  c.cL.length >= 2 &&
  c.cL.length <= MAX_COLORES &&
  c.cobertura >= COBERTURA_MINIMA &&
  c.lisura >= LISURA_MINIMA;

/** ¿La imagen es una ilustración de colores planos (anime, caricatura, logo)? */
export const esIlustracionPlana = (lab: ImagenLab, W: number, H: number): boolean =>
  esPlana(coloresPlanos(lab, W, H));

/**
 * Cada píxel toma el color plano más cercano si está cerca de alguno; los tonos intermedios del
 * borde y los trazos del dibujo quedan en -1 (sin decidir).
 */
export function asignarPlanos(lab: ImagenLab, n: number, c: Centros, trazo: Uint8Array): Int32Array {
  const k = c.cL.length;
  const etiqueta = new Int32Array(n).fill(-1);
  const limite = RADIO_ASIGNACION * RADIO_ASIGNACION;
  for (let p = 0; p < n; p++) {
    if (trazo[p]) continue;
    let mejor = -1;
    let bd = limite;
    for (let j = 0; j < k; j++) {
      const dl = lab.L[p] - c.cL[j];
      const da = lab.A[p] - c.cA[j];
      const db = lab.B[p] - c.cB[j];
      const dd = dl * dl + da * da + db * db;
      if (dd <= bd) {
        bd = dd;
        mejor = j;
      }
    }
    etiqueta[p] = mejor;
  }
  return etiqueta;
}
