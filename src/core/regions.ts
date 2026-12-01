import { transformadaDistancia } from './distance';

export interface Componentes {
  /** id de componente por píxel */
  zona: Int32Array;
  area: Int32Array;
  /** etiqueta de color de cada componente */
  color: Int32Array;
  total: number;
}

/** Componentes conexas con vecindad 4 (relleno por pila, sin recursión). */
export function componentes(etiqueta: Int32Array, W: number, H: number): Componentes {
  const n = W * H;
  const zona = new Int32Array(n).fill(-1);
  const pila = new Int32Array(n);
  const areas: number[] = [];
  const colores: number[] = [];
  let c = 0;
  for (let i = 0; i < n; i++) {
    if (zona[i] !== -1) continue;
    const col = etiqueta[i];
    let sp = 0;
    let area = 0;
    pila[sp++] = i;
    zona[i] = c;
    while (sp) {
      const p = pila[--sp];
      area++;
      const x = p % W;
      if (x > 0 && zona[p - 1] === -1 && etiqueta[p - 1] === col) {
        zona[p - 1] = c;
        pila[sp++] = p - 1;
      }
      if (x < W - 1 && zona[p + 1] === -1 && etiqueta[p + 1] === col) {
        zona[p + 1] = c;
        pila[sp++] = p + 1;
      }
      if (p >= W && zona[p - W] === -1 && etiqueta[p - W] === col) {
        zona[p - W] = c;
        pila[sp++] = p - W;
      }
      if (p < n - W && zona[p + W] === -1 && etiqueta[p + W] === col) {
        zona[p + W] = c;
        pila[sp++] = p + W;
      }
    }
    areas.push(area);
    colores.push(col);
    c++;
  }
  return { zona, area: Int32Array.from(areas), color: Int32Array.from(colores), total: c };
}

/** Decide si una zona debe fusionarse, según su área y su radio interior máximo. */
export type CriterioFusion = (area: number, radioMax: number) => boolean;

/**
 * Una pasada de fusión: cada zona que cumple el criterio toma el color del vecino más grande
 * con el que comparte más borde. Devuelve una etiqueta nueva o `null` si no hubo cambios.
 */
export function pasadaFusion(
  etiqueta: Int32Array,
  W: number,
  H: number,
  criterio: CriterioFusion,
  necesitaRadio: boolean,
): Int32Array | null {
  const cc = componentes(etiqueta, W, H);
  const n = W * H;
  let radioMax: Float32Array | null = null;
  if (necesitaRadio) {
    const dt = transformadaDistancia(cc.zona, W, H);
    radioMax = new Float32Array(cc.total);
    for (let p = 0; p < n; p++) {
      const c = cc.zona[p];
      if (dt[p] > radioMax[c]) radioMax[c] = dt[p];
    }
  }
  const marcada = new Uint8Array(cc.total);
  let alguna = false;
  for (let c = 0; c < cc.total; c++) {
    if (criterio(cc.area[c], radioMax ? radioMax[c] : 0)) {
      marcada[c] = 1;
      alguna = true;
    }
  }
  if (!alguna) return null;

  // Borde compartido con cada vecino, solo para las zonas marcadas.
  const vecinos = new Map<number, Map<number, number>>();
  const sumar = (c: number, q: number): void => {
    let m = vecinos.get(c);
    if (!m) {
      m = new Map();
      vecinos.set(c, m);
    }
    m.set(q, (m.get(q) ?? 0) + 1);
  };
  const z = cc.zona;
  for (let p = 0; p < n; p++) {
    const c = z[p];
    if (!marcada[c]) continue;
    const x = p % W;
    if (x > 0 && z[p - 1] !== c) sumar(c, z[p - 1]);
    if (x < W - 1 && z[p + 1] !== c) sumar(c, z[p + 1]);
    if (p >= W && z[p - W] !== c) sumar(c, z[p - W]);
    if (p < n - W && z[p + W] !== c) sumar(c, z[p + W]);
  }

  const destino = new Int32Array(cc.total).fill(-1);
  let cambio = false;
  for (const [c, m] of vecinos) {
    let mejor = -1;
    let mejorBorde = -1;
    for (const [q, borde] of m) {
      const mayor = cc.area[q] > cc.area[c] || (cc.area[q] === cc.area[c] && q < c);
      if (mayor && borde > mejorBorde) {
        mejorBorde = borde;
        mejor = q;
      }
    }
    if (mejor >= 0) {
      destino[c] = cc.color[mejor];
      cambio = true;
    }
  }
  if (!cambio) return null;
  const out = new Int32Array(etiqueta);
  for (let p = 0; p < n; p++) {
    const t = destino[z[p]];
    if (t >= 0) out[p] = t;
  }
  return out;
}

/** Repite pasadas de fusión hasta `maxPasadas` o hasta que no haya cambios. */
export function fusionar(
  etiqueta: Int32Array,
  W: number,
  H: number,
  criterio: CriterioFusion,
  necesitaRadio: boolean,
  maxPasadas: number,
): Int32Array {
  let actual = etiqueta;
  for (let i = 0; i < maxPasadas; i++) {
    const siguiente = pasadaFusion(actual, W, H, criterio, necesitaRadio);
    if (!siguiente) break;
    actual = siguiente;
  }
  return actual;
}
