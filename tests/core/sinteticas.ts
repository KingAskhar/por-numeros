/** Imágenes sintéticas RGBA para las pruebas del núcleo (generadas, sin derechos de terceros). */

export type Pintor = (x: number, y: number) => [number, number, number];

export function imagen(W: number, H: number, pintar: Pintor): Uint8ClampedArray {
  const px = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [r, g, b] = pintar(x, y);
      const j = (y * W + x) * 4;
      px[j] = r;
      px[j + 1] = g;
      px[j + 2] = b;
      px[j + 3] = 255;
    }
  }
  return px;
}

const COLORES: [number, number, number][] = [
  [220, 40, 40],
  [40, 160, 60],
  [30, 70, 200],
  [240, 200, 40],
  [250, 250, 250],
  [20, 20, 20],
];

export const franjas = (W: number, H: number, ancho: number): Uint8ClampedArray =>
  imagen(W, H, (x) => COLORES[Math.floor(x / ancho) % COLORES.length]);

export const circulos = (W: number, H: number): Uint8ClampedArray =>
  imagen(W, H, (x, y) => {
    const d1 = Math.hypot(x - W * 0.3, y - H * 0.4);
    const d2 = Math.hypot(x - W * 0.7, y - H * 0.6);
    if (d1 < W * 0.18) return COLORES[0];
    if (d2 < W * 0.22) return d2 < W * 0.1 ? COLORES[3] : COLORES[2];
    return COLORES[4];
  });

export const degradado = (W: number, H: number): Uint8ClampedArray =>
  imagen(W, H, (x, y) => [Math.round((x / W) * 255), Math.round((y / H) * 255), 128]);

/** Ruido determinista sobre círculos: pone a prueba la fusión de zonas pequeñas. */
export const ruidosa = (W: number, H: number): Uint8ClampedArray => {
  const base = circulos(W, H);
  let s = 12345;
  for (let i = 0; i < base.length; i += 4) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const ruido = (s % 61) - 30;
    base[i] += ruido;
    base[i + 1] -= ruido;
    base[i + 2] += ruido >> 1;
  }
  return base;
};
