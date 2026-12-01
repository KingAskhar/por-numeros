import { describe, expect, test } from 'vitest';
import { deltaE2000, rgbaALab } from '../../src/core/color';
import { transformadaDistancia } from '../../src/core/distance';
import { bilateral, mayoria } from '../../src/core/filters';
import { asignar, kmeans } from '../../src/core/quantize';
import { componentes, fusionar } from '../../src/core/regions';
import { mulberry32 } from '../../src/core/rng';
import { franjas, imagen } from './sinteticas';

describe('color', () => {
  test('blanco y negro en Lab', () => {
    const px = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
    const { L, A, B } = rgbaALab(px, 2);
    expect(L[0]).toBeCloseTo(100, 0);
    expect(Math.abs(A[0])).toBeLessThan(0.5);
    expect(Math.abs(B[0])).toBeLessThan(0.5);
    expect(L[1]).toBeCloseTo(0, 0);
  });
});

describe('ΔE2000', () => {
  // Pares de referencia de Sharma, Wu y Dalal (2005).
  const casos: [number, number, number, number, number, number, number][] = [
    [50, 2.6772, -79.7751, 50, 0, -82.7485, 2.0425],
    [50, -1.3802, -84.2814, 50, 0, -82.7485, 1.0],
    [50, 0, 0, 50, -1, 2, 2.3669],
    [50, 2.5, 0, 73, 25, -18, 27.1492],
    [60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644],
    [22.7233, 20.0904, -46.694, 23.0331, 14.973, -42.5619, 2.0373],
    [90.9257, -0.5406, -0.9208, 88.6381, -0.8985, -0.7239, 1.5381],
  ];
  test.each(casos)('(%f,%f,%f) vs (%f,%f,%f) = %f', (L1, a1, b1, L2, a2, b2, esperado) => {
    expect(deltaE2000(L1, a1, b1, L2, a2, b2)).toBeCloseTo(esperado, 3);
    expect(deltaE2000(L2, a2, b2, L1, a1, b1)).toBeCloseTo(esperado, 3);
  });
});

describe('rng', () => {
  test('misma semilla, misma secuencia', () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    for (let i = 0; i < 10; i++) expect(a()).toBe(b());
  });
});

describe('cuantización', () => {
  test('dos colores separados quedan en dos grupos', () => {
    const W = 40;
    const H = 10;
    const px = imagen(W, H, (x) => (x < 20 ? [255, 0, 0] : [0, 0, 255]));
    const lab = rgbaALab(px, W * H);
    const centros = kmeans(lab, W * H, 2, mulberry32(1));
    const et = asignar(lab, W * H, centros);
    expect(et[0]).not.toBe(et[W - 1]);
    expect(new Set(et).size).toBe(2);
  });
});

describe('filtros', () => {
  test('mayoría elimina un píxel aislado', () => {
    const W = 5;
    const et = new Int32Array(25);
    et[12] = 1;
    const out = mayoria(et, W, 5, 2);
    expect(out[12]).toBe(0);
    expect(et[12]).toBe(1); // no muta la entrada
  });

  test('bilateral conserva un borde nítido y deja intacta una imagen plana', () => {
    const W = 20;
    const plano = imagen(W, W, () => [100, 150, 200]);
    expect(Array.from(bilateral(plano, W, W, 2))).toEqual(Array.from(plano));
    const borde = imagen(W, W, (x) => (x < 10 ? [0, 0, 0] : [255, 255, 255]));
    const out = bilateral(borde, W, W, 2);
    expect(out[(5 * W + 9) * 4]).toBeLessThan(10);
    expect(out[(5 * W + 10) * 4]).toBeGreaterThan(245);
  });
});

describe('regiones', () => {
  test('componentes con vecindad 4', () => {
    const et = Int32Array.from([0, 1, 1, 0]); // diagonal: 2×2
    const cc = componentes(et, 2, 2);
    expect(cc.total).toBe(4);
  });

  test('la fusión absorbe zonas pequeñas en la vecina más grande', () => {
    const W = 30;
    const H = 30;
    const et = new Int32Array(W * H);
    et[15 * W + 15] = 1;
    et[15 * W + 16] = 1;
    const out = fusionar(et, W, H, (a) => a < 5, false, 12);
    expect(new Set(out).size).toBe(1);
  });
});

describe('distancia', () => {
  test('el centro de un cuadrado es el punto más lejano del borde', () => {
    const W = 11;
    const zona = new Int32Array(W * W);
    const d = transformadaDistancia(zona, W, W);
    let mejor = 0;
    for (let p = 0; p < d.length; p++) if (d[p] > d[mejor]) mejor = p;
    expect(mejor).toBe(5 * W + 5);
  });
});

describe('sinteticas', () => {
  test('franjas genera los anchos esperados', () => {
    const px = franjas(40, 2, 10);
    expect(px[0]).not.toBe(px[10 * 4]);
  });
});
