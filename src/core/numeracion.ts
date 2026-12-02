import type { RGB } from '../types';
import { deltaE2000, rgbaALab } from './color';

export interface Numeracion {
  paleta: RGB[];
  colorDeZona: Int32Array;
  bloqueDeColor: Int32Array;
}

/**
 * Numeración por bloques, como Happy Color: un mismo color en bloques distintos recibe
 * números distintos, y los números van bloque por bloque (dentro de cada bloque, de oscuro
 * a claro). Así los primeros números quedan juntos y se pinta una parte a la vez.
 *
 * Si un bloque tiene más tonos que `maxPorBloque`, se unen los más parecidos (ΔE2000) hasta
 * llegar al tope; el tono con más superficie queda como representante. La paleta base debe
 * venir ordenada de oscuro a claro (`remap`: color bruto → índice en esa paleta).
 */
export function numerarPorBloques(
  paletaBase: RGB[],
  remap: Int32Array,
  colorBruto: Int32Array,
  bloqueDeZona: Int32Array,
  areaDeZona: Int32Array,
  maxPorBloque: number,
): Numeracion {
  const P = paletaBase.length;
  const R = colorBruto.length;
  const totalBloques = R ? Math.max(...bloqueDeZona) + 1 : 1;

  // Superficie de cada (bloque, color base).
  const peso = new Float64Array(totalBloques * P);
  for (let z = 0; z < R; z++) peso[bloqueDeZona[z] * P + remap[colorBruto[z]]] += areaDeZona[z];

  const lab = labDePaleta(paletaBase);
  // representante[b*P + c] = color base que da el número a ese color dentro del bloque b
  const representante = new Int32Array(totalBloques * P).fill(-1);
  for (let b = 0; b < totalBloques; b++) {
    const presentes: number[] = [];
    for (let c = 0; c < P; c++) if (peso[b * P + c] > 0) presentes.push(c);
    const grupo = new Map<number, number>(presentes.map((c) => [c, c]));
    reducirBloque(presentes, (c) => peso[b * P + c], lab, maxPorBloque, grupo);
    for (const c of presentes) {
      let r = c;
      while (grupo.get(r) !== r) r = grupo.get(r) as number;
      representante[b * P + c] = r;
    }
  }

  const claveDeZona = new Int32Array(R);
  const usadas = new Set<number>();
  for (let z = 0; z < R; z++) {
    const b = bloqueDeZona[z];
    const clave = b * P + representante[b * P + remap[colorBruto[z]]];
    claveDeZona[z] = clave;
    usadas.add(clave);
  }
  const claves = [...usadas].sort((a, b) => a - b);
  const indice = new Map<number, number>();
  claves.forEach((c, i) => indice.set(c, i));
  const colorDeZona = new Int32Array(R);
  for (let z = 0; z < R; z++) colorDeZona[z] = indice.get(claveDeZona[z]) as number;
  return {
    paleta: claves.map((c) => paletaBase[c % P]),
    colorDeZona,
    bloqueDeColor: Int32Array.from(claves, (c) => Math.floor(c / P)),
  };
}

/**
 * Como `numerarPorBloques`, pero sin pasar de `maxTotal` números en toda la lámina: si se pasa,
 * baja el tope por bloque (uniendo los tonos más parecidos) hasta que entre.
 */
export function numerarConTope(
  paletaBase: RGB[],
  remap: Int32Array,
  colorBruto: Int32Array,
  bloqueDeZona: Int32Array,
  areaDeZona: Int32Array,
  maxPorBloque: number,
  maxTotal: number,
): Numeracion {
  let tope = maxPorBloque;
  let n = numerarPorBloques(paletaBase, remap, colorBruto, bloqueDeZona, areaDeZona, tope);
  while (n.paleta.length > maxTotal && tope > 1) {
    tope = Math.max(1, Math.min(tope - 1, Math.floor((tope * maxTotal) / n.paleta.length)));
    n = numerarPorBloques(paletaBase, remap, colorBruto, bloqueDeZona, areaDeZona, tope);
  }
  return n;
}

/** Une los tonos más parecidos de un bloque hasta que queden `max`; anota cada unión en `grupo`. */
function reducirBloque(
  presentes: number[],
  peso: (c: number) => number,
  lab: Float64Array,
  max: number,
  grupo: Map<number, number>,
): void {
  const vivos = [...presentes];
  const pesos = new Map(presentes.map((c) => [c, peso(c)]));
  const d = (a: number, b: number): number =>
    deltaE2000(lab[a * 3], lab[a * 3 + 1], lab[a * 3 + 2], lab[b * 3], lab[b * 3 + 1], lab[b * 3 + 2]);
  while (vivos.length > max) {
    let mi = -1;
    let mj = -1;
    let dmin = Infinity;
    for (let i = 0; i < vivos.length; i++) {
      for (let j = i + 1; j < vivos.length; j++) {
        const v = d(vivos[i], vivos[j]);
        if (v < dmin) {
          dmin = v;
          mi = i;
          mj = j;
        }
      }
    }
    const a = vivos[mi];
    const b = vivos[mj];
    const [queda, sale] = (pesos.get(a) ?? 0) >= (pesos.get(b) ?? 0) ? [a, b] : [b, a];
    grupo.set(sale, queda);
    pesos.set(queda, (pesos.get(queda) ?? 0) + (pesos.get(sale) ?? 0));
    vivos.splice(vivos.indexOf(sale), 1);
  }
}

function labDePaleta(paleta: RGB[]): Float64Array {
  const px = new Uint8ClampedArray(paleta.length * 4);
  paleta.forEach(([r, g, b], i) => px.set([r, g, b, 255], i * 4));
  const { L, A, B } = rgbaALab(px, paleta.length);
  const out = new Float64Array(paleta.length * 3);
  for (let i = 0; i < paleta.length; i++) out.set([L[i], A[i], B[i]], i * 3);
  return out;
}
