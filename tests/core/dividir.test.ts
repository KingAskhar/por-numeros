import { describe, expect, test } from 'vitest';
import { dividirZonasGrandes } from '../../src/core/dividir';
import { mulberry32 } from '../../src/core/rng';

const W = 240;
const H = 120;
const n = W * H;
/** Toda la imagen es una sola zona grande de un mismo color. */
const zonaUnica = new Int32Array(n);
const colorUnico = Int32Array.from([0]);

function piezasPorId(zona: Int32Array): Map<number, number[]> {
  const m = new Map<number, number[]>();
  for (let p = 0; p < n; p++) {
    const l = m.get(zona[p]);
    if (l) l.push(p);
    else m.set(zona[p], [p]);
  }
  return m;
}

describe('cortes de zonas grandes', () => {
  test('una zona lisa se corta en pocas piezas, ninguna diminuta', () => {
    const L = new Float32Array(n).fill(60);
    const r = dividirZonasGrandes(zonaUnica, colorUnico, 1, W, H, L, 12000, 40, mulberry32(1));
    expect(r.total).toBeGreaterThan(1);
    expect(r.total).toBeLessThanOrEqual(6);
    for (const pixeles of piezasPorId(r.zona).values()) expect(pixeles.length).toBeGreaterThanOrEqual(40);
  });

  test('el corte sigue el cambio de luz, no una línea cualquiera', () => {
    // Sombra a la izquierda (L* 35) y luz a la derecha (L* 70), con el cambio en x = 150.
    const CAMBIO = 150;
    const L = new Float32Array(n);
    for (let p = 0; p < n; p++) L[p] = p % W < CAMBIO ? 35 : 70;
    const r = dividirZonasGrandes(zonaUnica, colorUnico, 1, W, H, L, 12000, 40, mulberry32(1));
    // Ninguna pieza tiene píxeles a los dos lados del cambio (con 2 px de margen).
    for (const pixeles of piezasPorId(r.zona).values()) {
      const izquierda = pixeles.some((p) => p % W < CAMBIO - 2);
      const derecha = pixeles.some((p) => p % W >= CAMBIO + 2);
      expect(izquierda && derecha).toBe(false);
    }
  });

  test('es determinista', () => {
    const L = new Float32Array(n);
    for (let p = 0; p < n; p++) L[p] = 40 + ((p % W) / W) * 30;
    const a = dividirZonasGrandes(zonaUnica, colorUnico, 1, W, H, L, 9000, 40, mulberry32(7));
    const b = dividirZonasGrandes(zonaUnica, colorUnico, 1, W, H, L, 9000, 40, mulberry32(7));
    expect(a.zona).toEqual(b.zona);
  });
});
