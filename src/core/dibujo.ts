import type { RGB } from '../types';
import type { ImagenLab } from './color';

/**
 * Dibujos de libros para colorear (líneas negras sobre blanco): la imagen no trae colores, así
 * que las zonas son los espacios cerrados por las líneas y los colores los propone la app.
 */

/** Un píxel es parte de una línea si su L* es menor que esto (incluye el gris del antialiasing). */
const UMBRAL_LINEA = 62;
const UMBRAL_BLANCO = 80;
const CROMA_GRIS = 14;

/** ¿La imagen es un dibujo en blanco y negro? (casi todo blanco, líneas oscuras y casi nada de color). */
export function esDibujoParaColorear(lab: ImagenLab, n: number): boolean {
  let blancos = 0;
  let oscuros = 0;
  let coloridos = 0;
  const paso = Math.max(1, Math.floor(n / 50000));
  let total = 0;
  for (let p = 0; p < n; p += paso) {
    total++;
    const croma = Math.hypot(lab.A[p], lab.B[p]);
    if (croma > CROMA_GRIS) coloridos++;
    else if (lab.L[p] > UMBRAL_BLANCO) blancos++;
    else if (lab.L[p] < UMBRAL_LINEA) oscuros++;
  }
  return blancos / total > 0.55 && oscuros / total > 0.02 && coloridos / total < 0.04;
}

/** Líneas del dibujo: 1 donde hay trazo. */
export function lineasDelDibujo(L: Float32Array, n: number): Uint8Array {
  const lineas = new Uint8Array(n);
  for (let p = 0; p < n; p++) if (L[p] < UMBRAL_LINEA) lineas[p] = 1;
  return lineas;
}

/** Opacidad de las líneas impresas: proporcional a lo oscuro del trazo original (conserva el antialiasing). */
export function opacidadDeLineas(L: Float32Array, n: number): Uint8Array {
  const out = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (L[p] >= UMBRAL_BLANCO) continue;
    out[p] = Math.round(Math.min(1, (UMBRAL_BLANCO - L[p]) / (UMBRAL_BLANCO - 15)) * 255);
  }
  return out;
}

/**
 * Etiqueta de partida para un dibujo: cada espacio cerrado por las líneas es una región propia
 * (las líneas llevan -1 hasta repartirse entre las regiones vecinas).
 */
export function regionesEntreLineas(lineas: Uint8Array, W: number, H: number): Int32Array {
  const n = W * H;
  const etiqueta = new Int32Array(n).fill(-1);
  const pila = new Int32Array(n);
  let id = 0;
  const empujar = (q: number): void => {
    if (lineas[q] || etiqueta[q] !== -1) return;
    etiqueta[q] = id;
    pila[sp++] = q;
  };
  let sp = 0;
  for (let i = 0; i < n; i++) {
    if (lineas[i] || etiqueta[i] !== -1) continue;
    sp = 0;
    empujar(i);
    while (sp) {
      const p = pila[--sp];
      const x = p % W;
      if (x > 0) empujar(p - 1);
      if (x < W - 1) empujar(p + 1);
      if (p >= W) empujar(p - W);
      if (p < n - W) empujar(p + W);
    }
    id++;
  }
  return etiqueta;
}

/**
 * Paleta sugerida armoniosa: `familias` tonos repartidos por el círculo cromático con el ángulo
 * áureo (bien separados, deterministas) y, por familia, tres variantes de claridad.
 * Devuelve `familias × 3` colores.
 */
export function paletaSugerida(familias: number): RGB[] {
  const colores: RGB[] = [];
  const TONO_INICIAL = 205; // azul cielo
  const VARIANTES: [number, number][] = [
    [0.45, 0.82],
    [0.55, 0.62],
    [0.6, 0.42],
  ];
  for (let f = 0; f < familias; f++) {
    const tono = (TONO_INICIAL + f * 360 * 0.618) % 360;
    for (const [s, l] of VARIANTES) colores.push(hslARgb(tono, s, l));
  }
  return colores;
}

function hslARgb(h: number, s: number, l: number): RGB {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rgb: [number, number, number];
  if (h < 60) rgb = [c, x, 0];
  else if (h < 120) rgb = [x, c, 0];
  else if (h < 180) rgb = [0, c, x];
  else if (h < 240) rgb = [0, x, c];
  else if (h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return [Math.round((rgb[0] + m) * 255), Math.round((rgb[1] + m) * 255), Math.round((rgb[2] + m) * 255)];
}

/**
 * Cierra los huecos pequeños de las líneas (dibujos antiguos con trazos que no se tocan):
 * cierre morfológico con radio `r` (dilatar y después erosionar), así una forma casi cerrada
 * queda como zona propia en lugar de unirse con la de al lado. Solo cambia dónde se cortan
 * las zonas; las líneas impresas siguen siendo las del dibujo. Devuelve una copia.
 */
export function cerrarHuecos(lineas: Uint8Array, W: number, H: number, r: number): Uint8Array {
  // Vecinos dentro de un disco de radio r (sin el centro).
  const dx: number[] = [];
  const dy: number[] = [];
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if ((x || y) && x * x + y * y <= r * r + r) {
        dx.push(x);
        dy.push(y);
      }
    }
  }
  const k = dx.length;
  const dilatada = new Uint8Array(lineas);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (lineas[p]) continue;
      for (let i = 0; i < k; i++) {
        const xx = x + dx[i];
        const yy = y + dy[i];
        if (xx >= 0 && yy >= 0 && xx < W && yy < H && lineas[yy * W + xx]) {
          dilatada[p] = 1;
          break;
        }
      }
    }
  }
  // Erosión: queda lo dilatado que tiene todo su disco dilatado (fuera de la imagen cuenta como
  // dilatado, para no recortar las líneas que tocan el borde). Las líneas originales siempre quedan.
  const out = new Uint8Array(lineas);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (lineas[p] || !dilatada[p]) continue;
      let todo = 1;
      for (let i = 0; i < k && todo; i++) {
        const xx = x + dx[i];
        const yy = y + dy[i];
        if (xx >= 0 && yy >= 0 && xx < W && yy < H && !dilatada[yy * W + xx]) todo = 0;
      }
      out[p] = todo;
    }
  }
  return out;
}
