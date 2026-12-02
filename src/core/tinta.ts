import { transformadaDistancia } from './distance';

/** Un píxel es «tinta» si su luminosidad L* es menor que esto. */
const UMBRAL_L = 32;
/** Las partes oscuras más anchas que esto (radio, px de trabajo) son áreas, no trazos. */
const RADIO_TRAZO = 2.2;
/** Con menos de esta fracción de trazos, la imagen no tiene líneas de dibujo que valga la pena imprimir. */
const FRACCION_MINIMA = 0.003;
/**
 * Un trazo más corto que esto (lado mayor de su caja, en px de trabajo a 640 px de lado) es una
 * mota de textura o de ruido, no una línea del dibujo: no se imprime.
 */
const LARGO_MIN_TRAZO = 15;

export interface Tinta {
  /** 1 si el píxel es parte de un trazo del dibujo */
  trazo: Uint8Array;
  /** opacidad 0–255 de la línea impresa en cada píxel (0 fuera de los trazos) */
  opacidad: Uint8Array;
  /** fracción de la imagen que son trazos */
  fraccion: number;
}

/**
 * Detecta las líneas del dibujo (trazos oscuros y delgados), como las de un libro para colorear.
 * Las zonas oscuras gruesas (sombras, pelo negro) no son trazos: se pintan como cualquier zona.
 * Función pura sobre la luminosidad L* de la imagen original (sin suavizar).
 */
export function detectarTinta(L: Float32Array, W: number, H: number): Tinta {
  const n = W * H;
  const oscuro = new Int32Array(n);
  for (let p = 0; p < n; p++) oscuro[p] = L[p] < UMBRAL_L ? 1 : 0;

  // Núcleos gruesos: píxeles oscuros lejos del borde de su mancha oscura.
  const dOscuro = transformadaDistancia(oscuro, W, H);
  const nucleo = new Int32Array(n);
  for (let p = 0; p < n; p++) nucleo[p] = oscuro[p] && dOscuro[p] > RADIO_TRAZO ? 1 : 0;
  // Todo lo que esté a menos de RADIO_TRAZO de un núcleo pertenece a un área gruesa.
  const dNucleo = transformadaDistancia(nucleo, W, H);

  const trazo = new Uint8Array(n);
  const opacidad = new Uint8Array(n);
  let total = 0;
  for (let p = 0; p < n; p++) {
    if (!oscuro[p] || nucleo[p] || dNucleo[p] <= RADIO_TRAZO + 1) continue;
    trazo[p] = 1;
    total++;
    // Más oscuro, más opaco: el trazo conserva la intensidad del dibujo original.
    opacidad[p] = Math.min(255, Math.round(150 + ((UMBRAL_L - L[p]) / UMBRAL_L) * 105));
  }
  const fraccion = total / n;
  if (fraccion < FRACCION_MINIMA)
    return { trazo: new Uint8Array(n), opacidad: new Uint8Array(n), fraccion: 0 };
  // Las motas sueltas siguen fuera de las zonas (así los ids de zona no cambian), pero no se
  // imprimen: en el blanco se verían como suciedad.
  const largoMin = Math.max(8, Math.round((LARGO_MIN_TRAZO * Math.max(W, H)) / 640));
  return { trazo, opacidad: sinMotas(opacidad, W, H, largoMin), fraccion };
}

/**
 * Borra de la capa de líneas los grupos de píxeles (vecindad 8) cuya caja mide menos de
 * `largoMin` por su lado mayor. Devuelve una copia.
 */
export function sinMotas(opacidad: Uint8Array, W: number, H: number, largoMin: number): Uint8Array {
  const n = W * H;
  const out = new Uint8Array(opacidad);
  const visto = new Uint8Array(n);
  const pila = new Int32Array(n);
  const grupo = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (!opacidad[i] || visto[i]) continue;
    let sp = 0;
    let largo = 0;
    let x0 = W;
    let x1 = -1;
    let y0 = H;
    let y1 = -1;
    visto[i] = 1;
    pila[sp++] = i;
    while (sp) {
      const p = pila[--sp];
      grupo[largo++] = p;
      const x = p % W;
      const y = (p - x) / W;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= W) continue;
          const q = yy * W + xx;
          if (opacidad[q] && !visto[q]) {
            visto[q] = 1;
            pila[sp++] = q;
          }
        }
      }
    }
    if (Math.max(x1 - x0, y1 - y0) + 1 < largoMin) for (let k = 0; k < largo; k++) out[grupo[k]] = 0;
  }
  return out;
}

/**
 * Los trazos no son zonas para pintar: cada píxel de trazo toma la etiqueta del píxel que no es
 * trazo más cercano (recorrido en anchura desde los bordes de los trazos). Devuelve una copia.
 */
export function quitarTrazos(etiqueta: Int32Array, trazo: Uint8Array, W: number, H: number): Int32Array {
  const n = W * H;
  const out = new Int32Array(etiqueta);
  const listo = new Uint8Array(n);
  const cola = new Int32Array(n);
  let cabeza = 0;
  let fin = 0;
  for (let p = 0; p < n; p++) {
    if (!trazo[p]) {
      listo[p] = 1;
      cola[fin++] = p;
    }
  }
  if (fin === 0) return out; // todo es trazo: se deja como estaba
  const visitar = (q: number, p: number): void => {
    if (listo[q]) return;
    listo[q] = 1;
    out[q] = out[p];
    cola[fin++] = q;
  };
  while (cabeza < fin) {
    const p = cola[cabeza++];
    const x = p % W;
    if (x > 0) visitar(p - 1, p);
    if (x < W - 1) visitar(p + 1, p);
    if (p >= W) visitar(p - W, p);
    if (p < n - W) visitar(p + W, p);
  }
  return out;
}
