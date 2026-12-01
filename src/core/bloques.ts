import type { ImagenLab } from './color';

/** Peso de la cercanía frente al color (como la «compacidad» de SLIC): más alto, bloques más redondos. */
const COMPACIDAD = 65;
const ITERACIONES = 10;
const MUESTRA_OBJETIVO = 40000;

export interface Bloques {
  /** bloque de cada zona; los bloques ya vienen ordenados (0 = el primero que se pinta) */
  bloqueDeZona: Int32Array;
  total: number;
}

/**
 * Agrupa las zonas en bloques que siguen formas reales de la imagen (cara, cuerpo, fondo),
 * para pintar por partes como en Happy Color. Es un k-means sobre posición + color Lab
 * (al estilo SLIC, con pocos centros grandes) en una muestra regular de píxeles; cada zona
 * va al bloque de la mayoría de sus píxeles. Los bloques se ordenan en un recorrido continuo
 * desde el centro (el motivo principal suele estar ahí). Determinista.
 */
export function calcularBloques(
  lab: ImagenLab,
  zona: Int32Array,
  totalZonas: number,
  W: number,
  H: number,
  objetivo: number,
): Bloques {
  if (objetivo <= 1 || totalZonas === 0) return { bloqueDeZona: new Int32Array(totalZonas), total: 1 };
  const { L, A, B } = lab;
  const paso = Math.max(1, Math.round(Math.sqrt((W * H) / MUESTRA_OBJETIVO)));

  // Centros iniciales en una rejilla proporcional a la imagen.
  const cols = Math.max(1, Math.round(Math.sqrt((objetivo * W) / H)));
  const filas = Math.max(1, Math.round(objetivo / cols));
  const K = cols * filas;
  const cx = new Float64Array(K);
  const cy = new Float64Array(K);
  const cl = new Float64Array(K);
  const ca = new Float64Array(K);
  const cb = new Float64Array(K);
  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < cols; c++) {
      const k = f * cols + c;
      cx[k] = ((c + 0.5) * W) / cols;
      cy[k] = ((f + 0.5) * H) / filas;
      const p = Math.min(H - 1, Math.floor(cy[k])) * W + Math.min(W - 1, Math.floor(cx[k]));
      cl[k] = L[p];
      ca[k] = A[p];
      cb[k] = B[p];
    }
  }
  const S2 = (W * H) / K;
  const pesoEspacial = (COMPACIDAD * COMPACIDAD) / S2;
  const masCercano = (p: number, x: number, y: number): number => {
    let mejor = 0;
    let dmin = Infinity;
    for (let k = 0; k < K; k++) {
      const dl = L[p] - cl[k];
      const da = A[p] - ca[k];
      const db = B[p] - cb[k];
      const dx = x - cx[k];
      const dy = y - cy[k];
      const d = dl * dl + da * da + db * db + (dx * dx + dy * dy) * pesoEspacial;
      if (d < dmin) {
        dmin = d;
        mejor = k;
      }
    }
    return mejor;
  };

  const s = new Float64Array(K * 6);
  for (let it = 0; it < ITERACIONES; it++) {
    s.fill(0);
    for (let y = 0; y < H; y += paso) {
      for (let x = 0; x < W; x += paso) {
        const p = y * W + x;
        const k = masCercano(p, x, y) * 6;
        s[k] += x;
        s[k + 1] += y;
        s[k + 2] += L[p];
        s[k + 3] += A[p];
        s[k + 4] += B[p];
        s[k + 5]++;
      }
    }
    for (let k = 0; k < K; k++) {
      const c = s[k * 6 + 5];
      if (!c) continue;
      cx[k] = s[k * 6] / c;
      cy[k] = s[k * 6 + 1] / c;
      cl[k] = s[k * 6 + 2] / c;
      ca[k] = s[k * 6 + 3] / c;
      cb[k] = s[k * 6 + 4] / c;
    }
  }

  // Votos de cada zona por bloque (todos los píxeles, así ninguna zona queda sin bloque).
  const votos = new Int32Array(totalZonas * K);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      votos[zona[p] * K + masCercano(p, x, y)]++;
    }
  }
  const crudo = new Int32Array(totalZonas);
  const peso = new Float64Array(K * 3); // área, Σx, Σy por bloque
  for (let z = 0; z < totalZonas; z++) {
    let mejor = 0;
    for (let k = 1; k < K; k++) if (votos[z * K + k] > votos[z * K + mejor]) mejor = k;
    crudo[z] = mejor;
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = crudo[zona[y * W + x]] * 3;
      peso[k]++;
      peso[k + 1] += x;
      peso[k + 2] += y;
    }
  }

  // Orden: un recorrido continuo que empieza en el bloque más cercano al centro y sigue
  // siempre con el bloque pendiente más próximo; así números seguidos quedan uno al lado
  // del otro. Los bloques vacíos desaparecen.
  const centros: { k: number; x: number; y: number }[] = [];
  for (let k = 0; k < K; k++) {
    const a = peso[k * 3];
    if (a) centros.push({ k, x: peso[k * 3 + 1] / a / W, y: peso[k * 3 + 2] / a / H });
  }
  const usados: { k: number }[] = [];
  let actual = { x: 0.5, y: 0.5 };
  const pendientes = [...centros];
  while (pendientes.length) {
    let mejor = 0;
    let dmin = Infinity;
    pendientes.forEach((c, i) => {
      const d = (c.x - actual.x) ** 2 + (c.y - actual.y) ** 2;
      if (d < dmin) {
        dmin = d;
        mejor = i;
      }
    });
    const [siguiente] = pendientes.splice(mejor, 1);
    usados.push(siguiente);
    actual = siguiente;
  }
  const orden = new Int32Array(K).fill(-1);
  usados.forEach((u, i) => (orden[u.k] = i));
  const bloqueDeZona = new Int32Array(totalZonas);
  for (let z = 0; z < totalZonas; z++) bloqueDeZona[z] = orden[crudo[z]];
  return { bloqueDeZona, total: usados.length };
}
