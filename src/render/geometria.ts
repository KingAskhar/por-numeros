import type { Contornos } from '../types';

/** Rectángulo en píxeles de trabajo; x1, y1 exclusivos. */
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function rectDeZona(bbox: Int32Array, z: number, margen = 0): Rect {
  const b = z * 4;
  return {
    x0: bbox[b] - margen,
    y0: bbox[b + 1] - margen,
    x1: bbox[b + 2] + 1 + margen,
    y1: bbox[b + 3] + 1 + margen,
  };
}

export const rectsSeCruzan = (a: Rect, b: Rect, margen = 0): boolean =>
  a.x0 - margen < b.x1 && a.x1 + margen > b.x0 && a.y0 - margen < b.y1 && a.y1 + margen > b.y0;

export const rectUnion = (a: Rect | null, b: Rect): Rect =>
  a
    ? {
        x0: Math.min(a.x0, b.x0),
        y0: Math.min(a.y0, b.y0),
        x1: Math.max(a.x1, b.x1),
        y1: Math.max(a.y1, b.y1),
      }
    : b;

/** Cualquier destino que entienda moveTo/lineTo/closePath: Path2D o un contexto 2D. */
interface Trazable {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  closePath(): void;
}

/** Recorre los anillos de una zona llamando a `alPunto(x, y, nuevoAnillo)`. */
export function recorrerZona(
  c: Contornos,
  z: number,
  alPunto: (x: number, y: number, nuevo: boolean) => void,
  alCerrar: () => void,
): void {
  let nuevo = true;
  for (let i = c.inicioZona[z]; i < c.inicioZona[z + 1]; i++) {
    const ref = c.refsZona[i];
    if (ref === 0) {
      alCerrar();
      nuevo = true;
      continue;
    }
    const k = Math.abs(ref) - 1;
    const a = c.inicioCadena[k];
    const b = c.inicioCadena[k + 1];
    // El primer punto de cada cadena repite el último de la anterior: se omite salvo al iniciar anillo.
    if (ref > 0) {
      for (let j = nuevo ? a : a + 1; j < b; j++)
        alPunto(c.puntos[j * 2], c.puntos[j * 2 + 1], j === a && nuevo);
    } else {
      for (let j = nuevo ? b - 1 : b - 2; j >= a; j--)
        alPunto(c.puntos[j * 2], c.puntos[j * 2 + 1], j === b - 1 && nuevo);
    }
    nuevo = false;
  }
}

export function caminoZona(c: Contornos, z: number): Path2D {
  const p = new Path2D();
  trazarZona(p, c, z);
  return p;
}

export function trazarZona(destino: Trazable, c: Contornos, z: number): void {
  recorrerZona(
    c,
    z,
    (x, y, nuevo) => (nuevo ? destino.moveTo(x, y) : destino.lineTo(x, y)),
    () => destino.closePath(),
  );
}

export function caminoCadena(destino: Trazable, c: Contornos, k: number): void {
  const a = c.inicioCadena[k];
  const b = c.inicioCadena[k + 1];
  destino.moveTo(c.puntos[a * 2], c.puntos[a * 2 + 1]);
  for (let j = a + 1; j < b; j++) destino.lineTo(c.puntos[j * 2], c.puntos[j * 2 + 1]);
}

/** Datos SVG `d` de una zona, con un decimal. */
export function svgZona(c: Contornos, z: number): string {
  const partes: string[] = [];
  recorrerZona(
    c,
    z,
    (x, y, nuevo) => partes.push(`${nuevo ? 'M' : 'L'}${redondear(x)} ${redondear(y)}`),
    () => partes.push('Z'),
  );
  return partes.join('');
}

export const redondear = (v: number): string => String(Math.round(v * 10) / 10);
