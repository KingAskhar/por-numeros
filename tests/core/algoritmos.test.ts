import { describe, expect, test } from 'vitest';
import { rgbaALab } from '../../src/core/color';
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
