/** Sigma de rango del filtro bilateral, en niveles 0–255 por canal. */
const SIGMA_RANGO = 28;

/**
 * Filtro bilateral sobre RGBA: suaviza texturas y ruido pero conserva los bordes,
 * a diferencia del desenfoque gaussiano del prototipo. Devuelve un arreglo nuevo.
 * `sigma` es el radio espacial (0 = sin cambios).
 */
export function bilateral(px: Uint8ClampedArray, W: number, H: number, sigma: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(px);
  if (sigma <= 0) return out;
  const radioBase = Math.max(1, Math.ceil(sigma * 2));
  // Con radios grandes basta muestrear uno de cada dos vecinos: mismo efecto, ~4× más rápido.
  // El radio se vuelve par para que el muestreo incluya siempre el píxel central.
  const paso = radioBase > 3 ? 2 : 1;
  const radio = paso === 2 ? radioBase + (radioBase & 1) : radioBase;
  const lado = radio * 2 + 1;
  const espacial = new Float32Array(lado * lado);
  for (let dy = -radio; dy <= radio; dy++) {
    for (let dx = -radio; dx <= radio; dx++) {
      espacial[(dy + radio) * lado + dx + radio] = Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
    }
  }
  // Peso de rango separable por canal: exp(-(dr²+dg²+db²)/2σ²) = Πc exp(-dc²/2σ²)
  const rango = new Float32Array(256);
  for (let d = 0; d < 256; d++) rango[d] = Math.exp(-(d * d) / (2 * SIGMA_RANGO * SIGMA_RANGO));

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const j = (y * W + x) * 4;
      const r0 = px[j];
      const g0 = px[j + 1];
      const b0 = px[j + 2];
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sw = 0;
      for (let dy = -radio; dy <= radio; dy += paso) {
        const yy = y + dy < 0 ? 0 : y + dy >= H ? H - 1 : y + dy;
        const fila = yy * W;
        const fe = (dy + radio) * lado + radio;
        for (let dx = -radio; dx <= radio; dx += paso) {
          const xx = x + dx < 0 ? 0 : x + dx >= W ? W - 1 : x + dx;
          const q = (fila + xx) * 4;
          const r = px[q];
          const g = px[q + 1];
          const b = px[q + 2];
          const w =
            espacial[fe + dx] *
            rango[r > r0 ? r - r0 : r0 - r] *
            rango[g > g0 ? g - g0 : g0 - g] *
            rango[b > b0 ? b - b0 : b0 - b];
          sr += r * w;
          sg += g * w;
          sb += b * w;
          sw += w;
        }
      }
      out[j] = sr / sw;
      out[j + 1] = sg / sw;
      out[j + 2] = sb / sw;
    }
  }
  return out;
}

/** Filtro de mayoría 3×3: cambia el píxel si un color tiene ≥ 5 de 9 votos. Devuelve un arreglo nuevo. */
export function mayoria(etiqueta: Int32Array, W: number, H: number, k: number): Int32Array {
  const out = new Int32Array(etiqueta);
  const cnt = new Int32Array(k);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const p = y * W + x;
      let mejor = etiqueta[p];
      let votos = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const c = etiqueta[p + dy * W + dx];
          const v = ++cnt[c];
          if (v > votos) {
            votos = v;
            mejor = c;
          }
        }
      }
      if (votos >= 5) out[p] = mejor;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) cnt[etiqueta[p + dy * W + dx]] = 0;
    }
  }
  return out;
}
