import { componentes } from './regions';

export interface ZonasDivididas {
  zona: Int32Array;
  /** color (etiqueta de paleta) de cada zona */
  color: Int32Array;
  total: number;
}

/** Una celda necesita al menos esta fracción de su área dentro de la zona para tener semilla. */
const PRESENCIA_MINIMA = 0.25;
/** Desplazamiento aleatorio de las semillas, como fracción de la celda: cortes orgánicos, no cuadrícula. */
const JITTER = 0.55;
/**
 * Al cortar, una diferencia de luminosidad (L*) de esta cantidad pesa lo mismo que alejarse el
 * tamaño de una pieza: los cortes siguen las sombras y las luces antes que la distancia.
 */
const ESCALA_LUZ = 8;
const ITERACIONES_CORTE = 8;
/**
 * Antes de cortar, la luminosidad se desenfoca con este radio (px de trabajo): así cuentan las
 * luces y sombras grandes y no la textura (pinceladas, hojas, grano).
 */
const RADIO_LUZ = 5;

/**
 * Corta las zonas con área mayor que `areaMax` en piezas de tamaño parecido, como las
 * apps de colorear por números: así no hay un fondo gigante al lado de zonas diminutas.
 *
 * Por zona grande: semillas iniciales en una rejilla con desplazamiento aleatorio (cada celda con
 * suficiente presencia de la zona aporta una) y después k-means sobre (luminosidad, posición),
 * con más peso en la luminosidad: los cortes caen donde cambia la luz, no en líneas rectas. En
 * una zona lisa queda el reparto por cercanía. Después se unen los fragmentos menores que
 * `areaMin` a una pieza vecina del mismo color. Determinista dado `rng`.
 */
export function dividirZonasGrandes(
  zona: Int32Array,
  colorDeZona: Int32Array,
  total: number,
  W: number,
  H: number,
  /** luminosidad L* de cada píxel (de la imagen suavizada) */
  L: Float32Array,
  areaMax: number,
  areaMin: number,
  rng: () => number,
): ZonasDivididas {
  const n = W * H;
  const area = new Int32Array(total);
  for (let p = 0; p < n; p++) area[zona[p]]++;
  const grandes: number[] = [];
  for (let z = 0; z < total; z++) if (area[z] > areaMax) grandes.push(z);
  if (!grandes.length) return { zona: Int32Array.from(zona), color: Int32Array.from(colorDeZona), total };

  // Píxeles de cada zona grande, agrupados (orden por conteo).
  const indiceGrande = new Int32Array(total).fill(-1);
  grandes.forEach((z, i) => (indiceGrande[z] = i));
  const inicio = new Int32Array(grandes.length + 1);
  for (let i = 0; i < grandes.length; i++) inicio[i + 1] = inicio[i] + area[grandes[i]];
  const pixeles = new Int32Array(inicio[grandes.length]);
  const cursor = inicio.slice(0, grandes.length);
  for (let p = 0; p < n; p++) {
    const g = indiceGrande[zona[p]];
    if (g >= 0) pixeles[cursor[g]++] = p;
  }

  const lado = Math.sqrt(areaMax * 0.55);
  const gw = Math.ceil(W / lado);
  const out = Int32Array.from(zona);
  const colores: number[] = Array.from(colorDeZona);
  let siguienteId = total;
  let luz: Float32Array | null = null;

  for (let g = 0; g < grandes.length; g++) {
    const z = grandes[g];
    const desde = inicio[g];
    const hasta = inicio[g + 1];
    // Punto objetivo de cada celda (centro + jitter) y el píxel de la zona más cercano a él.
    const conteo = new Map<number, number>();
    const mejor = new Map<number, number>();
    const mejorD = new Map<number, number>();
    const objetivo = new Map<number, [number, number]>();
    for (let i = desde; i < hasta; i++) {
      const p = pixeles[i];
      const x = p % W;
      const y = (p / W) | 0;
      const celda = Math.floor(y / lado) * gw + Math.floor(x / lado);
      conteo.set(celda, (conteo.get(celda) ?? 0) + 1);
      let o = objetivo.get(celda);
      if (!o) {
        const cx = (Math.floor(x / lado) + 0.5 + (rng() - 0.5) * JITTER) * lado;
        const cy = (Math.floor(y / lado) + 0.5 + (rng() - 0.5) * JITTER) * lado;
        o = [cx, cy];
        objetivo.set(celda, o);
      }
      const d = (x - o[0]) ** 2 + (y - o[1]) ** 2;
      if (d < (mejorD.get(celda) ?? Infinity)) {
        mejorD.set(celda, d);
        mejor.set(celda, p);
      }
    }
    const semillas: { celda: number; x: number; y: number; id: number }[] = [];
    const minimo = lado * lado * PRESENCIA_MINIMA;
    for (const [celda, c] of [...conteo].sort((a, b) => a[0] - b[0])) {
      if (c < minimo) continue;
      const p = mejor.get(celda) as number;
      semillas.push({ celda, x: p % W, y: (p / W) | 0, id: semillas.length === 0 ? z : siguienteId++ });
      if (semillas.length > 1) colores.push(colorDeZona[z]);
    }
    if (semillas.length <= 1) continue;
    luz ??= desenfocar(L, W, H, RADIO_LUZ);
    repartirPorLuz(
      pixeles,
      desde,
      hasta,
      semillas,
      luz,
      W,
      Math.sqrt((hasta - desde) / semillas.length),
      out,
    );
  }

  return unirFragmentos(out, Int32Array.from(colores), W, H, areaMin);
}

/**
 * k-means de las piezas de una zona sobre (L*, x, y): cada píxel va al centro más cercano con
 * d = (ΔL / ESCALA_LUZ)² + (distancia / tamaño de pieza)². Escribe el id de pieza en `out`.
 */
function repartirPorLuz(
  pixeles: Int32Array,
  desde: number,
  hasta: number,
  semillas: { x: number; y: number; id: number }[],
  L: Float32Array,
  W: number,
  tamano: number,
  out: Int32Array,
): void {
  const k = semillas.length;
  const cx = Float64Array.from(semillas, (s) => s.x);
  const cy = Float64Array.from(semillas, (s) => s.y);
  const cl = Float64Array.from(semillas, (s) => L[s.y * W + s.x]);
  const suma = new Float64Array(k * 4);
  const pesoPos = 1 / (tamano * tamano);
  const pesoLuz = 1 / (ESCALA_LUZ * ESCALA_LUZ);
  const asignada = new Int32Array(hasta - desde);
  for (let it = 0; it <= ITERACIONES_CORTE; it++) {
    suma.fill(0);
    for (let i = desde; i < hasta; i++) {
      const p = pixeles[i];
      const x = p % W;
      const y = (p - x) / W;
      const l = L[p];
      let mejor = 0;
      let dmin = Infinity;
      for (let c = 0; c < k; c++) {
        const dx = x - cx[c];
        const dy = y - cy[c];
        const dl = l - cl[c];
        const d = (dx * dx + dy * dy) * pesoPos + dl * dl * pesoLuz;
        if (d < dmin) {
          dmin = d;
          mejor = c;
        }
      }
      asignada[i - desde] = mejor;
      const q = mejor * 4;
      suma[q] += x;
      suma[q + 1] += y;
      suma[q + 2] += l;
      suma[q + 3]++;
    }
    if (it === ITERACIONES_CORTE) break;
    for (let c = 0; c < k; c++) {
      const cnt = suma[c * 4 + 3];
      if (!cnt) continue;
      cx[c] = suma[c * 4] / cnt;
      cy[c] = suma[c * 4 + 1] / cnt;
      cl[c] = suma[c * 4 + 2] / cnt;
    }
  }
  for (let i = desde; i < hasta; i++) out[pixeles[i]] = semillas[asignada[i - desde]].id;
}

/**
 * Las piezas pueden quedar partidas o muy pequeñas en zonas con formas raras:
 * se recalculan las componentes y cada fragmento chico se une a la pieza vecina del mismo
 * color con la que comparte más borde.
 */
function unirFragmentos(
  ids: Int32Array,
  colorDeId: Int32Array,
  W: number,
  H: number,
  areaMin: number,
): ZonasDivididas {
  const n = W * H;
  const etiqueta = Int32Array.from(ids);
  for (let pasada = 0; pasada < 3; pasada++) {
    const cc = componentes(etiqueta, W, H);
    const color = (c: number): number => colorDeId[cc.color[c]];
    let cambio = false;
    const borde = new Map<number, Map<number, number>>();
    for (let p = 0; p < n; p++) {
      const c = cc.zona[p];
      if (cc.area[c] >= areaMin) continue;
      const x = p % W;
      const vecinos = [
        x > 0 ? p - 1 : -1,
        x < W - 1 ? p + 1 : -1,
        p >= W ? p - W : -1,
        p < n - W ? p + W : -1,
      ];
      for (const q of vecinos) {
        if (q < 0) continue;
        const v = cc.zona[q];
        if (v === c || color(v) !== color(c)) continue;
        let m = borde.get(c);
        if (!m) borde.set(c, (m = new Map()));
        m.set(v, (m.get(v) ?? 0) + 1);
      }
    }
    const destino = new Int32Array(cc.total).fill(-1);
    for (const [c, m] of borde) {
      let mejor = -1;
      let max = -1;
      for (const [v, b] of m) {
        if (cc.area[v] >= cc.area[c] && b > max) {
          max = b;
          mejor = v;
        }
      }
      if (mejor >= 0) {
        destino[c] = cc.color[mejor];
        cambio = true;
      }
    }
    if (!cambio) break;
    for (let p = 0; p < n; p++) {
      const d = destino[cc.zona[p]];
      if (d >= 0) etiqueta[p] = d;
    }
  }
  const final = componentes(etiqueta, W, H);
  const color = new Int32Array(final.total);
  for (let z = 0; z < final.total; z++) color[z] = colorDeId[final.color[z]];
  return { zona: final.zona, color, total: final.total };
}

/** Desenfoque de caja separable (dos pasadas), con los bordes de la imagen repetidos. */
function desenfocar(v: Float32Array, W: number, H: number, r: number): Float32Array {
  const tmp = new Float32Array(W * H);
  const out = new Float32Array(W * H);
  const ancho = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    const fila = y * W;
    let suma = 0;
    for (let k = -r; k <= r; k++) suma += v[fila + Math.min(W - 1, Math.max(0, k))];
    for (let x = 0; x < W; x++) {
      tmp[fila + x] = suma / ancho;
      suma += v[fila + Math.min(W - 1, x + r + 1)] - v[fila + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < W; x++) {
    let suma = 0;
    for (let k = -r; k <= r; k++) suma += tmp[Math.min(H - 1, Math.max(0, k)) * W + x];
    for (let y = 0; y < H; y++) {
      out[y * W + x] = suma / ancho;
      suma += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x];
    }
  }
  return out;
}
