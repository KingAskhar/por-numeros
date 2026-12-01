const DIAGONAL = 1.4142;
const INFINITO = 1e9;

/**
 * Transformada de distancia chamfer (1, √2) dentro de cada zona:
 * los píxeles de borde valen 1 y el resto, la distancia al borde más cercano.
 */
export function transformadaDistancia(zona: Int32Array, W: number, H: number): Float32Array {
  const d = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      const c = zona[p];
      const borde =
        x === 0 ||
        y === 0 ||
        x === W - 1 ||
        y === H - 1 ||
        zona[p - 1] !== c ||
        zona[p + 1] !== c ||
        zona[p - W] !== c ||
        zona[p + W] !== c;
      d[p] = borde ? 1 : INFINITO;
    }
  }
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const p = y * W + x;
      if (d[p] === 1) continue;
      const c = zona[p];
      let v = d[p];
      if (d[p - 1] + 1 < v) v = d[p - 1] + 1;
      if (d[p - W] + 1 < v) v = d[p - W] + 1;
      if (zona[p - W - 1] === c && d[p - W - 1] + DIAGONAL < v) v = d[p - W - 1] + DIAGONAL;
      if (zona[p - W + 1] === c && d[p - W + 1] + DIAGONAL < v) v = d[p - W + 1] + DIAGONAL;
      d[p] = v;
    }
  }
  for (let y = H - 2; y >= 1; y--) {
    for (let x = W - 2; x >= 1; x--) {
      const p = y * W + x;
      if (d[p] === 1) continue;
      const c = zona[p];
      let v = d[p];
      if (d[p + 1] + 1 < v) v = d[p + 1] + 1;
      if (d[p + W] + 1 < v) v = d[p + W] + 1;
      if (zona[p + W + 1] === c && d[p + W + 1] + DIAGONAL < v) v = d[p + W + 1] + DIAGONAL;
      if (zona[p + W - 1] === c && d[p + W - 1] + DIAGONAL < v) v = d[p + W - 1] + DIAGONAL;
      d[p] = v;
    }
  }
  return d;
}
