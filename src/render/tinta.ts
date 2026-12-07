import type { Lamina, Trazos } from '../types';

/** Color de las líneas impresas (casi negro, levemente azulado como el resto de la interfaz). */
const COLOR_TINTA = [38, 42, 52] as const;

/**
 * Capa con las líneas del dibujo, o null si la lámina no tiene. Con trazos vectoriales (dibujos)
 * se dibujan a la resolución del tablero (W·K × H·K), nítidas; si no, la tinta de W×H, que el
 * tablero escala con suavizado. Se dibuja encima con `dibujarCapaTinta`.
 */
export function crearCapaTinta(l: Lamina): HTMLCanvasElement | null {
  if (l.trazos && l.trazos.ancho.length > 0) return capaDeTrazos(l, l.trazos);
  const { ancho: W, alto: H, tinta } = l;
  if (!tinta.some((v) => v > 0)) return null;
  const c = crearCanvas(W, H);
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(W, H);
  for (let p = 0; p < W * H; p++) {
    if (!tinta[p]) continue;
    img.data.set([COLOR_TINTA[0], COLOR_TINTA[1], COLOR_TINTA[2], tinta[p]], p * 4);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Copia en `ctx` (en coordenadas de trabajo) la parte de la capa dentro del rectángulo
 * x0, y0, x1, y1; la capa puede tener otra resolución que la de trabajo.
 */
export function dibujarCapaTinta(
  ctx: CanvasRenderingContext2D,
  capa: HTMLCanvasElement,
  ancho: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): void {
  const f = capa.width / ancho;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(capa, x0 * f, y0 * f, (x1 - x0) * f, (y1 - y0) * f, x0, y0, x1 - x0, y1 - y0);
}

function capaDeTrazos(l: Lamina, t: Trazos): HTMLCanvasElement | null {
  const K = l.escala;
  const c = crearCanvas(l.ancho * K, l.alto * K);
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(K, 0, 0, K, 0, 0);
  ctx.strokeStyle = `rgb(${COLOR_TINTA.join(',')})`;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const { puntos, inicio, ancho } = t;
  for (let k = 0; k < ancho.length; k++) {
    const a = inicio[k];
    const e = inicio[k + 1];
    ctx.beginPath();
    ctx.moveTo(puntos[a * 2], puntos[a * 2 + 1]);
    // Un trazo de un solo punto es un punto redondo.
    if (e - a === 1) ctx.lineTo(puntos[a * 2] + 0.01, puntos[a * 2 + 1]);
    for (let j = a + 1; j < e; j++) ctx.lineTo(puntos[j * 2], puntos[j * 2 + 1]);
    ctx.lineWidth = ancho[k];
    ctx.stroke();
  }
  return c;
}

function crearCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
