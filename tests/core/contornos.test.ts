import { describe, expect, test } from 'vitest';
import { douglasPeucker, promedioMovil, trazarContornos } from '../../src/core/contours';
import { componentes } from '../../src/core/regions';
import type { Contornos } from '../../src/types';

const EXACTO = { tolerancia: 0, iteracionesChaikin: 0, promedio: 0 };

/** Puntos de un anillo como lista de pares, resolviendo cadenas invertidas. */
function anillos(c: Contornos, z: number): number[][] {
  const out: number[][] = [];
  let actual: number[] = [];
  for (let i = c.inicioZona[z]; i < c.inicioZona[z + 1]; i++) {
    const ref = c.refsZona[i];
    if (ref === 0) {
      out.push(actual);
      actual = [];
      continue;
    }
    const k = Math.abs(ref) - 1;
    const pts: number[][] = [];
    for (let j = c.inicioCadena[k]; j < c.inicioCadena[k + 1]; j++)
      pts.push([c.puntos[j * 2], c.puntos[j * 2 + 1]]);
    if (ref < 0) pts.reverse();
    for (const [x, y] of pts) actual.push(x, y);
  }
  return out;
}

const areaAnillo = (p: number[]): number => {
  let a = 0;
  const n = p.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1];
  }
  return Math.abs(a) / 2;
};

/** Área con regla par-impar para un anillo exterior y huecos directos. */
function areaZona(c: Contornos, z: number): number {
  const areas = anillos(c, z)
    .map(areaAnillo)
    .sort((a, b) => b - a);
  return areas[0] - areas.slice(1).reduce((s, a) => s + a, 0);
}

function rejilla(W: number, H: number, f: (x: number, y: number) => number): Int32Array {
  const et = new Int32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) et[y * W + x] = f(x, y);
  return componentes(et, W, H).zona;
}

describe('contornos', () => {
  test('sin simplificar, el área de cada zona coincide con sus píxeles', () => {
    const W = 24;
    const H = 18;
    const casos = [
      rejilla(W, H, (x) => (x < 10 ? 0 : 1)),
      rejilla(W, H, (x, y) => (x > 5 && x < 15 && y > 4 && y < 12 ? 1 : 0)), // isla con hueco
      rejilla(W, H, (x, y) => (x < 12 ? (y < 9 ? 0 : 1) : y < 6 ? 2 : 3)), // nodos de 3 zonas
      rejilla(W, H, (x, y) => (Math.hypot(x - 12, y - 9) < 6 ? 1 : x < 4 ? 2 : 0)),
    ];
    for (const zona of casos) {
      const total = Math.max(...zona) + 1;
      const c = trazarContornos(zona, W, H, total, EXACTO);
      for (let z = 0; z < total; z++) {
        const pixeles = zona.filter((v) => v === z).length;
        expect(areaZona(c, z)).toBeCloseTo(pixeles, 5);
      }
    }
  });

  test('cada cadena separa dos zonas distintas y la comparten ambas', () => {
    const W = 20;
    const zona = rejilla(W, W, (x, y) => (x + y < 20 ? 0 : x < 12 ? 1 : 2));
    const total = Math.max(...zona) + 1;
    const c = trazarContornos(zona, W, W, total);
    const usos = new Map<number, number>();
    for (const r of c.refsZona) if (r !== 0) usos.set(Math.abs(r) - 1, (usos.get(Math.abs(r) - 1) ?? 0) + 1);
    for (let k = 0; k < c.zonaA.length; k++) {
      expect(c.zonaA[k]).not.toBe(c.zonaB[k]);
      const esperado = (c.zonaA[k] >= 0 ? 1 : 0) + (c.zonaB[k] >= 0 ? 1 : 0);
      expect(usos.get(k)).toBe(esperado);
    }
  });

  test('los anillos quedan cerrados aun después de suavizar', () => {
    const W = 30;
    const zona = rejilla(W, W, (x, y) => (Math.hypot(x - 15, y - 15) < 9 ? 1 : 0));
    const c = trazarContornos(zona, W, W, 2);
    for (let z = 0; z < 2; z++) {
      for (const a of anillos(c, z)) {
        expect(a[0]).toBeCloseTo(a[a.length - 2], 5);
        expect(a[1]).toBeCloseTo(a[a.length - 1], 5);
      }
    }
  });

  test('Douglas-Peucker quita puntos colineales', () => {
    expect(douglasPeucker([0, 0, 1, 0, 2, 0, 3, 0, 3, 1], 0)).toEqual([0, 0, 3, 0, 3, 1]);
  });
});

describe('bordes sin escalones', () => {
  test('una diagonal en escalera queda casi recta después del promedio móvil', () => {
    // Escalera de 1 px: (0,0) (1,0) (1,1) (2,1) (2,2)…
    const p: number[] = [];
    for (let i = 0; i < 12; i++) p.push(i, i, i + 1, i);
    p.push(12, 12);
    const q = promedioMovil(promedioMovil(p, false, 3), false, 3);
    // Lejos de los extremos, los puntos quedan a menos de 0,3 px de la recta y = x - 0,5.
    for (let k = 8; k < q.length / 2 - 8; k++) {
      expect(Math.abs(q[k * 2 + 1] - (q[k * 2] - 0.5))).toBeLessThan(0.3);
    }
    // Los extremos no se mueven.
    expect([q[0], q[1]]).toEqual([0, 0]);
    expect([q[q.length - 2], q[q.length - 1]]).toEqual([12, 12]);
  });
});
