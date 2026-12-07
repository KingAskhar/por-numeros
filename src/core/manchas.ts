import { transformadaDistancia } from './distance';

/** Profundidad mínima del centro de una mancha, en múltiplos del radio de la apertura. */
const ANCHO_CENTRO = 1.5;
/** Un punto es «redondo» si su área es menor a este múltiplo de π × profundidad². */
const REDONDEZ = 2;

/**
 * Manchas negras de un dibujo (manchas de la jirafa, sombras rellenas): partes de la tinta tan
 * gruesas que no son un trazo. Impresas encima tapaban lo que había que pintar; ahora son zonas
 * propias. Una mancha es lo que queda de la tinta tras una apertura morfológica con un disco de
 * radio `radio` (erosionar y dilatar dentro de la tinta), sin las de menos de `areaMin` píxeles
 * (pupilas, puntos: siguen siendo tinta) y sin las que no tienen un centro de al menos
 * `ANCHO_CENTRO` × `radio` de profundidad (tramos gruesos de un contorno, no manchas).
 * Función pura; devuelve 1 donde hay mancha.
 */
export function manchasDelDibujo(
  lineas: Uint8Array,
  W: number,
  H: number,
  radio: number,
  areaMin: number,
): Uint8Array {
  const d = profundidadDeTinta(lineas, W, H);
  return sinManchasChicas(abrir(lineas, d, W, H, radio), d, W, H, areaMin, radio * ANCHO_CENTRO, Infinity);
}

/**
 * Puntos negros redondos (los de una mariquita, una pupila grande): más finos que una mancha pero
 * compactos. Apertura con un disco de radio `radio`, y quedan las componentes de al menos
 * `areaMin` píxeles, con centro de al menos `centroMin` de profundidad y casi redondas (área menor
 * a `REDONDEZ` × π × profundidad²): un tramo grueso de un contorno es alargado y no pasa.
 */
export function puntosDelDibujo(
  lineas: Uint8Array,
  W: number,
  H: number,
  radio: number,
  areaMin: number,
  centroMin: number,
): Uint8Array {
  const d = profundidadDeTinta(lineas, W, H);
  return sinManchasChicas(abrir(lineas, d, W, H, radio), d, W, H, areaMin, centroMin, REDONDEZ);
}

/** Distancia de cada píxel de tinta al borde de la tinta. */
function profundidadDeTinta(lineas: Uint8Array, W: number, H: number): Float32Array {
  const n = W * H;
  const tinta = new Int32Array(n);
  for (let p = 0; p < n; p++) tinta[p] = lineas[p];
  return transformadaDistancia(tinta, W, H);
}

/** Apertura morfológica de la tinta con un disco de radio `radio` (`d`: profundidad de la tinta). */
function abrir(lineas: Uint8Array, d: Float32Array, W: number, H: number, radio: number): Uint8Array {
  const n = W * H;
  // Disco de radio `radio` (sin el centro).
  const dx: number[] = [];
  const dy: number[] = [];
  const r = Math.ceil(radio);
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if ((x || y) && x * x + y * y <= radio * radio) {
        dx.push(x);
        dy.push(y);
      }
    }
  }
  const k = dx.length;
  const abierta = new Uint8Array(n);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (!lineas[p] || d[p] <= radio) continue;
      abierta[p] = 1;
      for (let i = 0; i < k; i++) {
        const xx = x + dx[i];
        const yy = y + dy[i];
        if (xx >= 0 && yy >= 0 && xx < W && yy < H && lineas[yy * W + xx]) abierta[yy * W + xx] = 1;
      }
    }
  }
  return abierta;
}

/** Recorre la componente (vecindad 4) de `inicio` en `m`; deja sus píxeles en `miembros` y devuelve cuántos son. */
function componente(
  m: Uint8Array,
  W: number,
  inicio: number,
  visto: Uint8Array,
  pila: Int32Array,
  miembros: Int32Array,
): number {
  const n = m.length;
  let sp = 0;
  let total = 0;
  visto[inicio] = 1;
  pila[sp++] = inicio;
  while (sp) {
    const p = pila[--sp];
    miembros[total++] = p;
    const x = p % W;
    for (let v = 0; v < 4; v++) {
      const q = v === 0 ? (x > 0 ? p - 1 : -1) : v === 1 ? (x < W - 1 ? p + 1 : -1) : v === 2 ? p - W : p + W;
      if (q < 0 || q >= n || !m[q] || visto[q]) continue;
      visto[q] = 1;
      pila[sp++] = q;
    }
  }
  return total;
}

/**
 * Quita las componentes de menos de `areaMin` píxeles, cuyo punto más profundo (`d`, distancia
 * al borde de la tinta) no llega a `centroMin`, o de área mayor a `redondez` × π × profundidad².
 * Modifica y devuelve `m`.
 */
function sinManchasChicas(
  m: Uint8Array,
  d: Float32Array,
  W: number,
  H: number,
  areaMin: number,
  centroMin: number,
  redondez: number,
): Uint8Array {
  const n = W * H;
  const visto = new Uint8Array(n);
  const pila = new Int32Array(n);
  const miembros = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (!m[i] || visto[i]) continue;
    const total = componente(m, W, i, visto, pila, miembros);
    let centro = 0;
    for (let j = 0; j < total; j++) if (d[miembros[j]] > centro) centro = d[miembros[j]];
    if (total < areaMin || centro < centroMin || total > redondez * Math.PI * centro * centro)
      for (let j = 0; j < total; j++) m[miembros[j]] = 0;
  }
  return m;
}

/**
 * Da a cada mancha (componente de `manchas`) una región propia, con ids que siguen al mayor de
 * `regiones`. Devuelve una copia.
 */
export function regionesDeManchas(regiones: Int32Array, manchas: Uint8Array, W: number): Int32Array {
  const n = regiones.length;
  const out = new Int32Array(regiones);
  let id = 0;
  for (let p = 0; p < n; p++) if (regiones[p] >= id) id = regiones[p] + 1;
  const visto = new Uint8Array(n);
  const pila = new Int32Array(n);
  const miembros = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (!manchas[i] || visto[i]) continue;
    const total = componente(manchas, W, i, visto, pila, miembros);
    for (let j = 0; j < total; j++) out[miembros[j]] = id;
    id++;
  }
  return out;
}
