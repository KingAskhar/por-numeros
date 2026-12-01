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
 * Corta las zonas con área mayor que `areaMax` en piezas de tamaño parecido, como las
 * apps de colorear por números: así no hay un fondo gigante al lado de zonas diminutas.
 *
 * Por zona grande: semillas en una rejilla con desplazamiento aleatorio (cada celda con
 * suficiente presencia de la zona aporta una), y cada píxel va a la semilla más cercana
 * (Voronoi). Después se unen los fragmentos menores que `areaMin` a una pieza vecina del
 * mismo color. Determinista dado `rng`.
 */
export function dividirZonasGrandes(
  zona: Int32Array,
  colorDeZona: Int32Array,
  total: number,
  W: number,
  H: number,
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
  const gh = Math.ceil(H / lado);
  const semillaDeCelda = new Int32Array(gw * gh).fill(-1);
  const out = Int32Array.from(zona);
  const colores: number[] = Array.from(colorDeZona);
  let siguienteId = total;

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
    semillas.forEach((s, i) => (semillaDeCelda[s.celda] = i));

    for (let i = desde; i < hasta; i++) {
      const p = pixeles[i];
      const x = p % W;
      const y = (p / W) | 0;
      const cx = Math.floor(x / lado);
      const cy = Math.floor(y / lado);
      let elegida = -1;
      let dmin = Infinity;
      for (let radio = 1; radio <= 2 && elegida < 0; radio++) {
        for (let dy = -radio; dy <= radio; dy++) {
          for (let dx = -radio; dx <= radio; dx++) {
            const gx = cx + dx;
            const gy = cy + dy;
            if (gx < 0 || gy < 0 || gx >= gw || gy >= gh) continue;
            const s = semillaDeCelda[gy * gw + gx];
            if (s < 0) continue;
            const d = (x - semillas[s].x) ** 2 + (y - semillas[s].y) ** 2;
            if (d < dmin) {
              dmin = d;
              elegida = s;
            }
          }
        }
      }
      if (elegida < 0) {
        for (let s = 0; s < semillas.length; s++) {
          const d = (x - semillas[s].x) ** 2 + (y - semillas[s].y) ** 2;
          if (d < dmin) {
            dmin = d;
            elegida = s;
          }
        }
      }
      out[p] = semillas[elegida].id;
    }
    for (const s of semillas) semillaDeCelda[s.celda] = -1;
  }

  return unirFragmentos(out, Int32Array.from(colores), W, H, areaMin);
}

/**
 * Las piezas de Voronoi pueden quedar partidas o muy pequeñas en zonas con formas raras:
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
