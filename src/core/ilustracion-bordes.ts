import type { ImagenLab } from './color';
import type { Centros } from './quantize';

/** Opacidad de los píxeles al lado del trazo de 1 px: da un borde suave a la línea. */
export const LATERAL_LINEA = 90;

/**
 * Reparte los píxeles sin decidir (-1: tonos intermedios del borde y trazos) entre sus vecinos,
 * por capas desde las zonas seguras. En cada capa, el píxel toma, de entre sus vecinos ya
 * decididos, el color plano más parecido al suyo; los trazos toman el primero que encuentran.
 * Así el antialias se une a la zona de la que viene y no queda una tira fina pegada a la línea.
 * Devuelve una copia; función pura y determinista.
 */
export function rellenarInciertos(
  etiqueta: Int32Array,
  lab: ImagenLab,
  c: Centros,
  trazo: Uint8Array,
  W: number,
  H: number,
): Int32Array {
  const n = W * H;
  const out = new Int32Array(etiqueta);
  const marcado = new Uint8Array(n);
  let frente = new Int32Array(n);
  let siguiente = new Int32Array(n);
  let largo = 0;
  for (let p = 0; p < n; p++) {
    if (out[p] < 0) continue;
    marcado[p] = 1;
    frente[largo++] = p;
  }
  if (largo === 0) return out.fill(0);

  const elegida = new Int32Array(n);
  while (largo > 0) {
    let cuantos = 0;
    for (let i = 0; i < largo; i++) {
      const p = frente[i];
      for (let v = 0; v < 4; v++) {
        const q = vecino(p, v, W, n);
        if (q < 0 || marcado[q]) continue;
        marcado[q] = 1;
        siguiente[cuantos++] = q;
      }
    }
    // Primero se decide toda la capa y después se escribe: el orden de recorrido no influye.
    for (let i = 0; i < cuantos; i++) elegida[i] = mejorVecino(siguiente[i], out, lab, c, trazo, W, n);
    for (let i = 0; i < cuantos; i++) out[siguiente[i]] = elegida[i];
    const t = frente;
    frente = siguiente;
    siguiente = t;
    largo = cuantos;
  }
  return out;
}

/** Vecino v (0 izquierda, 1 derecha, 2 arriba, 3 abajo) del píxel p, o -1 fuera de la imagen. */
function vecino(p: number, v: number, W: number, n: number): number {
  if (v === 0) return p % W > 0 ? p - 1 : -1;
  if (v === 1) return p % W < W - 1 ? p + 1 : -1;
  if (v === 2) return p >= W ? p - W : -1;
  return p < n - W ? p + W : -1;
}

/** Etiqueta del vecino decidido con el color plano más parecido al del píxel (el primero, si es trazo). */
function mejorVecino(
  p: number,
  out: Int32Array,
  lab: ImagenLab,
  c: Centros,
  trazo: Uint8Array,
  W: number,
  n: number,
): number {
  let mejor = -1;
  let bd = Infinity;
  for (let v = 0; v < 4; v++) {
    const q = vecino(p, v, W, n);
    if (q < 0 || out[q] < 0) continue;
    const e = out[q];
    if (trazo[p]) return e;
    const dl = lab.L[p] - c.cL[e];
    const da = lab.A[p] - c.cA[e];
    const db = lab.B[p] - c.cB[e];
    const dd = dl * dl + da * da + db * db;
    if (dd < bd) {
      bd = dd;
      mejor = e;
    }
  }
  return mejor;
}

/**
 * Líneas parejas: adelgaza los trazos del dibujo hasta su eje (Zhang-Suen) y los vuelve a
 * dibujar con el mismo grosor en toda la lámina: el eje opaco y sus vecinos con `LATERAL_LINEA`.
 * Recibe la opacidad de las líneas detectadas (0 = sin línea) y devuelve la nueva.
 */
export function lineasParejas(opacidad: Uint8Array, W: number, H: number): Uint8Array {
  const n = W * H;
  const eje = new Uint8Array(n);
  for (let p = 0; p < n; p++) eje[p] = opacidad[p] ? 1 : 0;
  adelgazar(eje, W, H);
  const out = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (!eje[p]) continue;
    out[p] = 255;
    const x = p % W;
    if (x > 0 && !eje[p - 1]) out[p - 1] = LATERAL_LINEA;
    if (x < W - 1 && !eje[p + 1]) out[p + 1] = LATERAL_LINEA;
    if (p >= W && !eje[p - W]) out[p - W] = LATERAL_LINEA;
    if (p < n - W && !eje[p + W]) out[p + W] = LATERAL_LINEA;
  }
  return out;
}

/** Adelgazamiento de Zhang-Suen sobre una máscara 0/1, en el lugar. El borde de la imagen cuenta como 0. */
export function adelgazar(m: Uint8Array, W: number, H: number): void {
  const borrar = new Int32Array(W * H);
  for (let cambio = true; cambio;) {
    cambio = false;
    for (let sub = 0; sub < 2; sub++) {
      let cuantos = 0;
      for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
          const p = y * W + x;
          if (!m[p]) continue;
          // Vecinos en sentido horario desde arriba: P2..P9.
          const p2 = m[p - W];
          const p3 = m[p - W + 1];
          const p4 = m[p + 1];
          const p5 = m[p + W + 1];
          const p6 = m[p + W];
          const p7 = m[p + W - 1];
          const p8 = m[p - 1];
          const p9 = m[p - W - 1];
          const b = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (b < 2 || b > 6) continue;
          // Transiciones 0 → 1 alrededor del píxel.
          const a =
            (p3 & ~p2 & 1) +
            (p4 & ~p3 & 1) +
            (p5 & ~p4 & 1) +
            (p6 & ~p5 & 1) +
            (p7 & ~p6 & 1) +
            (p8 & ~p7 & 1) +
            (p9 & ~p8 & 1) +
            (p2 & ~p9 & 1);
          if (a !== 1) continue;
          if (sub === 0 ? p2 * p4 * p6 || p4 * p6 * p8 : p2 * p4 * p8 || p2 * p6 * p8) continue;
          borrar[cuantos++] = p;
        }
      }
      for (let i = 0; i < cuantos; i++) m[borrar[i]] = 0;
      if (cuantos) cambio = true;
    }
  }
}
