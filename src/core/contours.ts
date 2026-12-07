import type { Contornos } from '../types';

export interface OpcionesContorno {
  /** tolerancia de Douglas-Peucker, en píxeles de trabajo (0 = solo quita puntos colineales) */
  tolerancia: number;
  /** iteraciones de suavizado de Chaikin (0 = sin suavizar) */
  iteracionesChaikin: number;
  /** radio (en puntos) del promedio móvil que borra los escalones de píxel (0 = sin promedio) */
  promedio: number;
}

export const CONTORNO_POR_DEFECTO: OpcionesContorno = {
  tolerancia: 0.6,
  iteracionesChaikin: 2,
  promedio: 3,
};
/** Pasadas del promedio móvil sobre cada cadena. */
const PASADAS_PROMEDIO = 2;

/**
 * Traza los bordes entre zonas como cadenas vectoriales compartidas.
 *
 * Los bordes viven en la malla de vértices (W+1)×(H+1). Un vértice donde se juntan 3 o más
 * tramos de borde es un nodo; cada cadena va de nodo a nodo (o es un lazo cerrado) y separa
 * siempre el mismo par de zonas. Se simplifica y suaviza cada cadena una sola vez, con los
 * extremos fijos, así las zonas vecinas comparten exactamente la misma geometría.
 */
export function trazarContornos(
  zona: Int32Array,
  W: number,
  H: number,
  totalZonas: number,
  opciones: OpcionesContorno = CONTORNO_POR_DEFECTO,
): Contornos {
  const VW = W + 1;
  const NH = W * (H + 1);
  const NV = VW * H;
  const zonaEn = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= W || y >= H ? -1 : zona[y * W + x];

  const esBorde = new Uint8Array(NH + NV);
  for (let y = 0; y <= H; y++) {
    for (let x = 0; x < W; x++) if (zonaEn(x, y - 1) !== zonaEn(x, y)) esBorde[y * W + x] = 1;
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x <= W; x++) if (zonaEn(x - 1, y) !== zonaEn(x, y)) esBorde[NH + y * VW + x] = 1;
  }

  const inc = new Int32Array(4);
  /** Escribe en `inc` las aristas de borde que tocan el vértice (x, y) y devuelve cuántas son. */
  const aristasDe = (x: number, y: number): number => {
    let c = 0;
    if (x < W && esBorde[y * W + x]) inc[c++] = y * W + x;
    if (x > 0 && esBorde[y * W + x - 1]) inc[c++] = y * W + x - 1;
    if (y < H && esBorde[NH + y * VW + x]) inc[c++] = NH + y * VW + x;
    if (y > 0 && esBorde[NH + (y - 1) * VW + x]) inc[c++] = NH + (y - 1) * VW + x;
    return c;
  };
  /** Vértice opuesto de la arista `e` partiendo del vértice `v`. */
  const otroExtremo = (e: number, v: number): number => {
    if (e < NH) {
      const a = Math.floor(e / W) * VW + (e % W);
      return v === a ? a + 1 : a;
    }
    const a = e - NH;
    return v === a ? a + VW : a;
  };
  const zonasDeArista = (e: number): [number, number] => {
    if (e < NH) {
      const x = e % W;
      const y = Math.floor(e / W);
      return [zonaEn(x, y - 1), zonaEn(x, y)];
    }
    const x = (e - NH) % VW;
    const y = Math.floor((e - NH) / VW);
    return [zonaEn(x - 1, y), zonaEn(x, y)];
  };

  const esNodo = new Uint8Array(VW * (H + 1));
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) if (aristasDe(x, y) >= 3) esNodo[y * VW + x] = 1;

  const visitada = new Uint8Array(NH + NV);
  const puntos: number[] = [];
  const inicio: number[] = [];
  const zonaA: number[] = [];
  const zonaB: number[] = [];
  const vIni: number[] = [];
  const vFin: number[] = [];
  const crudo: number[] = [];

  const trazar = (v0: number, e0: number): void => {
    const [a, b] = zonasDeArista(e0);
    crudo.length = 0;
    crudo.push(v0 % VW, Math.floor(v0 / VW));
    visitada[e0] = 1;
    let previa = e0;
    let v = otroExtremo(e0, v0);
    for (;;) {
      const x = v % VW;
      const y = Math.floor(v / VW);
      crudo.push(x, y);
      if (esNodo[v] || v === v0) break;
      const c = aristasDe(x, y);
      let siguiente = -1;
      for (let i = 0; i < c; i++) if (inc[i] !== previa && !visitada[inc[i]]) siguiente = inc[i];
      if (siguiente < 0) break;
      visitada[siguiente] = 1;
      previa = siguiente;
      v = otroExtremo(siguiente, v);
    }
    const cerrada = !esNodo[v0] && v === v0;
    // El marco de la imagen queda recto: solo se suavizan los bordes entre zonas.
    const final = procesarCadena(
      crudo,
      cerrada,
      a < 0 || b < 0 ? { ...opciones, iteracionesChaikin: 0, promedio: 0 } : opciones,
    );
    inicio.push(puntos.length / 2);
    for (let i = 0; i < final.length; i++) puntos.push(final[i]);
    zonaA.push(a);
    zonaB.push(b);
    vIni.push(v0);
    vFin.push(v);
  };

  for (let v = 0; v < esNodo.length; v++) {
    if (!esNodo[v]) continue;
    const c = aristasDe(v % VW, Math.floor(v / VW));
    const propias = Array.from(inc.subarray(0, c));
    for (const e of propias) if (!visitada[e]) trazar(v, e);
  }
  // Lazos sin nodos: islas rodeadas por una sola zona.
  for (let e = 0; e < NH + NV; e++) {
    if (!esBorde[e] || visitada[e]) continue;
    const v0 = e < NH ? Math.floor(e / W) * VW + (e % W) : e - NH;
    trazar(v0, e);
  }
  inicio.push(puntos.length / 2);

  const totalCadenas = zonaA.length;
  const pts = Float32Array.from(puntos);
  const bboxCadena = new Float32Array(totalCadenas * 4);
  for (let i = 0; i < totalCadenas; i++) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let j = inicio[i]; j < inicio[i + 1]; j++) {
      const x = pts[j * 2];
      const y = pts[j * 2 + 1];
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
    bboxCadena.set([x0, y0, x1, y1], i * 4);
  }

  const { refsZona, inicioZona } = armarAnillos(zonaA, zonaB, vIni, vFin, totalZonas);
  return {
    puntos: pts,
    inicioCadena: Int32Array.from(inicio),
    zonaA: Int32Array.from(zonaA),
    zonaB: Int32Array.from(zonaB),
    bboxCadena,
    refsZona,
    inicioZona,
  };
}

/** Une las cadenas de cada zona en anillos cerrados siguiendo los nodos compartidos. */
function armarAnillos(
  zonaA: number[],
  zonaB: number[],
  vIni: number[],
  vFin: number[],
  totalZonas: number,
): { refsZona: Int32Array; inicioZona: Int32Array } {
  const porZona: number[][] = Array.from({ length: totalZonas }, () => []);
  for (let i = 0; i < zonaA.length; i++) {
    if (zonaA[i] >= 0) porZona[zonaA[i]].push(i);
    if (zonaB[i] >= 0) porZona[zonaB[i]].push(i);
  }
  const refs: number[] = [];
  const inicioZona = new Int32Array(totalZonas + 1);
  const usada = new Int32Array(zonaA.length).fill(-1);
  for (let z = 0; z < totalZonas; z++) {
    inicioZona[z] = refs.length;
    const lista = porZona[z];
    const porVertice = new Map<number, number[]>();
    const agregar = (v: number, c: number): void => {
      const l = porVertice.get(v);
      if (l) l.push(c);
      else porVertice.set(v, [c]);
    };
    for (const c of lista) {
      agregar(vIni[c], c);
      if (vFin[c] !== vIni[c]) agregar(vFin[c], c);
    }
    for (const c0 of lista) {
      if (usada[c0] === z) continue;
      usada[c0] = z;
      refs.push(c0 + 1);
      const origen = vIni[c0];
      let v = vFin[c0];
      while (v !== origen) {
        const candidatas = porVertice.get(v) ?? [];
        const d = candidatas.find((c) => usada[c] !== z);
        if (d === undefined) break;
        usada[d] = z;
        if (vIni[d] === v) {
          refs.push(d + 1);
          v = vFin[d];
        } else {
          refs.push(-(d + 1));
          v = vIni[d];
        }
      }
      refs.push(0);
    }
  }
  inicioZona[totalZonas] = refs.length;
  return { refsZona: Int32Array.from(refs), inicioZona };
}

/** Simplifica (Douglas-Peucker) y suaviza (Chaikin) una cadena con extremos fijos. */
function procesarCadena(crudo: number[], cerrada: boolean, opciones: OpcionesContorno): number[] {
  let q = crudo;
  for (let i = 0; i < (opciones.promedio > 0 ? PASADAS_PROMEDIO : 0); i++)
    q = promedioMovil(q, cerrada, opciones.promedio);
  let p = douglasPeucker(q, opciones.tolerancia);
  for (let i = 0; i < opciones.iteracionesChaikin; i++) p = cerrada ? chaikinCerrado(p) : chaikinAbierto(p);
  return p;
}

export function douglasPeucker(p: number[], tolerancia: number): number[] {
  const n = p.length / 2;
  if (n <= 2) return p.slice();
  const conservar = new Uint8Array(n);
  conservar[0] = 1;
  conservar[n - 1] = 1;
  const pila: number[] = [0, n - 1];
  while (pila.length) {
    const j = pila.pop() as number;
    const i = pila.pop() as number;
    const ax = p[i * 2];
    const ay = p[i * 2 + 1];
    const dx = p[j * 2] - ax;
    const dy = p[j * 2 + 1] - ay;
    const largo2 = dx * dx + dy * dy;
    let dmax = -1;
    let kmax = -1;
    for (let k = i + 1; k < j; k++) {
      const px = p[k * 2] - ax;
      const py = p[k * 2 + 1] - ay;
      const d = largo2 === 0 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / Math.sqrt(largo2);
      if (d > dmax) {
        dmax = d;
        kmax = k;
      }
    }
    // En un lazo (inicio = fin) se conserva siempre el punto más lejano para no colapsarlo.
    if (kmax >= 0 && (dmax > tolerancia || (largo2 === 0 && j - i > 1))) {
      conservar[kmax] = 1;
      pila.push(i, kmax, kmax, j);
    }
  }
  const out: number[] = [];
  for (let k = 0; k < n; k++) if (conservar[k]) out.push(p[k * 2], p[k * 2 + 1]);
  return out;
}

/**
 * Fracción del tramo que recorta Chaikin en cada esquina: 1/4 en tramos cortos (escalones de
 * píxel), pero nunca más de CORTE_MAX px, para no redondear esquinas reales ni tramos largos.
 */
const CORTE_MAX = 1;
const fraccionCorte = (dx: number, dy: number): number => {
  const largo = Math.hypot(dx, dy);
  return largo > 0 ? Math.min(0.25, CORTE_MAX / largo) : 0.25;
};

export function chaikinAbierto(p: number[]): number[] {
  const n = p.length / 2;
  if (n < 3) return p.slice();
  const out: number[] = [p[0], p[1]];
  for (let i = 0; i < n - 1; i++) {
    const x0 = p[i * 2];
    const y0 = p[i * 2 + 1];
    const dx = p[i * 2 + 2] - x0;
    const dy = p[i * 2 + 3] - y0;
    const t = fraccionCorte(dx, dy);
    if (i > 0) out.push(x0 + t * dx, y0 + t * dy);
    if (i < n - 2) out.push(x0 + (1 - t) * dx, y0 + (1 - t) * dy);
  }
  out.push(p[(n - 1) * 2], p[(n - 1) * 2 + 1]);
  return out;
}

/** Chaikin para un lazo cuyo primer y último punto coinciden. */
function chaikinCerrado(p: number[]): number[] {
  const n = p.length / 2 - 1;
  if (n < 3) return p.slice();
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x0 = p[i * 2];
    const y0 = p[i * 2 + 1];
    const dx = p[j * 2] - x0;
    const dy = p[j * 2 + 1] - y0;
    const t = fraccionCorte(dx, dy);
    out.push(x0 + t * dx, y0 + t * dy, x0 + (1 - t) * dx, y0 + (1 - t) * dy);
  }
  out.push(out[0], out[1]);
  return out;
}

/**
 * Promedio móvil de los puntos de una cadena: convierte la escalera de los bordes de píxel en
 * una curva. Los extremos de una cadena abierta quedan fijos (los comparte con otras) y la
 * ventana se acorta cerca de ellos; un lazo cerrado se promedia dando la vuelta.
 */
export function promedioMovil(p: number[], cerrada: boolean, radio: number): number[] {
  const n = cerrada ? p.length / 2 - 1 : p.length / 2;
  if (n < 3) return p.slice();
  const out = new Array<number>(p.length);
  for (let i = 0; i < n; i++) {
    const r = cerrada ? radio : Math.min(radio, i, n - 1 - i);
    let sx = 0;
    let sy = 0;
    for (let k = -r; k <= r; k++) {
      const j = cerrada ? (((i + k) % n) + n) % n : i + k;
      sx += p[j * 2];
      sy += p[j * 2 + 1];
    }
    out[i * 2] = sx / (2 * r + 1);
    out[i * 2 + 1] = sy / (2 * r + 1);
  }
  if (cerrada) {
    out[n * 2] = out[0];
    out[n * 2 + 1] = out[1];
  }
  return out;
}
