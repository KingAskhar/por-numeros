import type { Trazos } from '../types';
import { chaikinAbierto, douglasPeucker, promedioMovil } from './contours';
import { transformadaDistancia } from './distance';
import { adelgazar } from './ilustracion-bordes';

/** Opacidad mínima para que la tinta sea línea (las líneas claras y finas también cuentan). */
const UMBRAL_LINEA = 90;
/** El grosor se mide sin el borde difuminado: solo la tinta con al menos esta opacidad. */
const UMBRAL_GROSOR = 150;
/** Ancho de un trazo, en px de trabajo a lado 1200: mínimo y máximo. */
const ANCHO_MIN = 1.3;
const ANCHO_MAX = 7;
/** Ramitas sueltas más cortas que este múltiplo del ancho son restos del adelgazamiento. */
const RAMITA = 1.5;
const RADIO_PROMEDIO = 2;
const TOLERANCIA = 0.4;
/** Puentes entre trazos cortados: hueco máximo (px a lado 1200) y alineación mínima (coseno). */
const PUENTE_MAX = 10;
const PUENTE_COS = 0.7;
/** Píxeles hacia adentro con los que se mide hacia dónde apunta la punta (y largo mínimo del trazo). */
const PASOS_DIRECCION = 4;
const LARGO_PUNTA = 3;

/** Punta suelta de un trazo: posición, hacia dónde apunta (unitario), ancho y trazo al que pertenece. */
interface Punta {
  x: number;
  y: number;
  dx: number;
  dy: number;
  ancho: number;
  trazo: number;
}

/** Vecinos: primero los 4 rectos y después las diagonales (así una escalera se sigue paso a paso). */
const VX = [1, 0, -1, 0, 1, -1, -1, 1];
const VY = [0, 1, 0, -1, 1, 1, -1, -1];
/** Los 8 vecinos en orden circular, para contar los cruces. */
const CX = [1, 1, 0, -1, -1, -1, 0, 1];
const CY = [0, 1, 1, 1, 0, -1, -1, -1];

/**
 * Líneas de un dibujo redibujadas como vectores: la tinta se adelgaza a su eje (Zhang-Suen), el
 * eje se recorre en cadenas (de cruce a cruce o de punta a punta), se suaviza y cada cadena lleva
 * un ancho parejo, el de la mediana de la línea original. Así se ven nítidas con cualquier zoom y
 * sin los bordes borrosos ni los grumos de la tinta escaneada. Función pura y determinista.
 *
 * `escala`: px de trabajo por px a lado 1200 (los anchos mínimo y máximo se escalan con ella).
 */
export function trazosDeTinta(tinta: Uint8Array, W: number, H: number, escala = 1): Trazos {
  const n = W * H;
  const m = new Uint8Array(n);
  const marca = new Int32Array(n);
  for (let p = 0; p < n; p++) {
    m[p] = tinta[p] >= UMBRAL_LINEA ? 1 : 0;
    marca[p] = tinta[p] >= UMBRAL_GROSOR ? 1 : 0;
  }
  const prof = transformadaDistancia(marca, W, H);
  adelgazar(m, W, H);

  const grado = new Uint8Array(n);
  for (let p = 0; p < n; p++) if (m[p]) grado[p] = cruces(m, p, W, H);

  const cadenas: number[][] = [];
  const anchos: number[] = [];
  const visto = new Uint8Array(n);
  const puntas: Punta[] = [];
  const agregar = (pix: number[]): void => {
    const d: number[] = [];
    for (const p of pix) d.push(marca[p] ? prof[p] : 0);
    d.sort((a, b) => a - b);
    const ancho = Math.min(ANCHO_MAX * escala, Math.max(ANCHO_MIN * escala, 2 * d[d.length >> 1] - 0.5));
    // Ramita suelta: de un cruce a una punta, más corta que el ancho.
    const ga = grado[pix[0]];
    const gb = grado[pix[pix.length - 1]];
    if (pix.length > 1 && ((ga === 1 && gb >= 3) || (gb === 1 && ga >= 3)) && pix.length < RAMITA * ancho)
      return;
    const c = suavizar(pix, W);
    if (pix.length >= LARGO_PUNTA) {
      if (ga === 1) puntas.push(punta(pix, c, 0, ancho, cadenas.length, W));
      if (gb === 1) puntas.push(punta(pix, c, pix.length - 1, ancho, cadenas.length, W));
    }
    cadenas.push(c);
    anchos.push(ancho);
  };

  // 1) Desde cada nodo (punta o cruce), cada rama hasta el próximo nodo.
  for (let p = 0; p < n; p++) {
    if (!m[p] || grado[p] === 2) continue;
    if (grado[p] === 0) {
      agregar([p]);
      continue;
    }
    for (let v = 0; v < 8; v++) {
      const q = vecino(p, v, W, H);
      if (q < 0 || !m[q]) continue;
      if (grado[q] !== 2) {
        if (q > p) agregar([p, q]);
        continue;
      }
      if (visto[q]) continue;
      agregar(recorrer(m, grado, visto, p, q, W, H));
    }
  }
  // 2) Lazos sin nodos (un círculo cerrado).
  for (let p = 0; p < n; p++) {
    if (!m[p] || grado[p] !== 2 || visto[p]) continue;
    visto[p] = 1;
    let q = -1;
    for (let v = 0; v < 8 && q < 0; v++) {
      const r = vecino(p, v, W, H);
      if (r >= 0 && m[r] && !visto[r]) q = r;
    }
    const pix = q >= 0 ? recorrer(m, grado, visto, p, q, W, H) : [p];
    if (pix[pix.length - 1] !== p) pix.push(p);
    agregar(pix);
  }

  // 3) Líneas punteadas o cortadas por el escaneo: un puente entre puntas cercanas y alineadas.
  for (const [a, b] of puentes(puntas, PUENTE_MAX * escala)) {
    cadenas.push([a.x, a.y, b.x, b.y]);
    anchos.push(Math.min(a.ancho, b.ancho));
  }

  let total = 0;
  for (const c of cadenas) total += c.length;
  const puntos = new Float32Array(total);
  const inicio = new Int32Array(cadenas.length + 1);
  let k = 0;
  cadenas.forEach((c, i) => {
    inicio[i] = k / 2;
    puntos.set(c, k);
    k += c.length;
  });
  inicio[cadenas.length] = k / 2;
  return { puntos, inicio, ancho: Float32Array.from(anchos) };
}

/** Punta del trazo en el píxel `i` (0 o el último) de `pix`; `c` es la polilínea suavizada. */
function punta(pix: number[], c: number[], i: number, ancho: number, trazo: number, W: number): Punta {
  const pasos = Math.min(PASOS_DIRECCION, pix.length - 1);
  const adentro = i === 0 ? pasos : pix.length - 1 - pasos;
  let dx = (pix[i] % W) - (pix[adentro] % W);
  let dy = Math.floor(pix[i] / W) - Math.floor(pix[adentro] / W);
  const largo = Math.hypot(dx, dy) || 1;
  dx /= largo;
  dy /= largo;
  const k = i === 0 ? 0 : c.length - 2;
  return { x: c[k], y: c[k + 1], dx, dy, ancho, trazo };
}

/**
 * Parejas de puntas de trazos distintos a menos de `maximo`, que apuntan una hacia la otra (como
 * los dos lados de un hueco en una línea). Las más cercanas primero; cada punta, un solo puente.
 */
function puentes(puntas: Punta[], maximo: number): [Punta, Punta][] {
  const candidatas: [number, number, number][] = [];
  // Ordenadas por x: para cada punta solo se miran las que están a menos de `maximo` en x.
  const orden = puntas.map((_, i) => i).sort((p, q) => puntas[p].x - puntas[q].x || p - q);
  for (let oi = 0; oi < orden.length; oi++) {
    const a = puntas[orden[oi]];
    for (let oj = oi + 1; oj < orden.length; oj++) {
      const b = puntas[orden[oj]];
      const vx = b.x - a.x;
      if (vx > maximo) break;
      const vy = b.y - a.y;
      if (a.trazo === b.trazo || Math.abs(vy) > maximo) continue;
      const d = Math.hypot(vx, vy);
      if (d > maximo || d < 0.5) continue;
      if ((a.dx * vx + a.dy * vy) / d < PUENTE_COS || -(b.dx * vx + b.dy * vy) / d < PUENTE_COS) continue;
      const i = Math.min(orden[oi], orden[oj]);
      const j = Math.max(orden[oi], orden[oj]);
      candidatas.push([d, i, j]);
    }
  }
  candidatas.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
  const usada = new Uint8Array(puntas.length);
  const out: [Punta, Punta][] = [];
  for (const [, i, j] of candidatas) {
    if (usada[i] || usada[j]) continue;
    usada[i] = usada[j] = 1;
    out.push([puntas[i], puntas[j]]);
  }
  return out;
}

function vecino(p: number, v: number, W: number, H: number): number {
  const x = (p % W) + VX[v];
  const y = Math.floor(p / W) + VY[v];
  return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
}

/**
 * Número de cruces: cuántas veces se pasa de fondo a eje dando la vuelta a los 8 vecinos. 2 en
 * un píxel de paso (aunque sea una escalera), 1 en una punta, 0 aislado y 3 o más en un cruce.
 */
function cruces(m: Uint8Array, p: number, W: number, H: number): number {
  const x = p % W;
  const y = (p - x) / W;
  const en = (k: number): number => {
    const xx = x + CX[k & 7];
    const yy = y + CY[k & 7];
    return xx < 0 || yy < 0 || xx >= W || yy >= H ? 0 : m[yy * W + xx];
  };
  let c = 0;
  for (let k = 0; k < 8; k++) if (!en(k) && en(k + 1)) c++;
  return c;
}

/** Sigue el eje desde `inicio` pasando por `q` hasta el próximo nodo (o hasta cerrar un lazo). */
function recorrer(
  m: Uint8Array,
  grado: Uint8Array,
  visto: Uint8Array,
  inicio: number,
  q: number,
  W: number,
  H: number,
): number[] {
  const pix = [inicio, q];
  visto[q] = 1;
  let prev = inicio;
  let cur = q;
  for (;;) {
    let sig = -1;
    // Primero un nodo vecino (cierra la rama), después un píxel de paso sin visitar.
    for (let v = 0; v < 8; v++) {
      const r = vecino(cur, v, W, H);
      if (r < 0 || !m[r] || r === prev) continue;
      if (grado[r] !== 2) {
        if (r !== inicio || pix.length > 2) {
          sig = r;
          break;
        }
      } else if (!visto[r] && sig < 0) sig = r;
    }
    if (sig < 0) return pix;
    pix.push(sig);
    if (grado[sig] !== 2) return pix;
    visto[sig] = 1;
    prev = cur;
    cur = sig;
  }
}

/** Píxeles del eje → polilínea suave, en coordenadas de trabajo (centro del píxel). */
function suavizar(pix: number[], W: number): number[] {
  const p: number[] = [];
  for (const q of pix) p.push((q % W) + 0.5, Math.floor(q / W) + 0.5);
  if (pix.length < 3) return p;
  const cerrada = pix[0] === pix[pix.length - 1];
  let s = promedioMovil(p, cerrada, RADIO_PROMEDIO);
  s = douglasPeucker(s, TOLERANCIA);
  return cerrada ? s : chaikinAbierto(chaikinAbierto(s));
}
