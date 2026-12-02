import { describe, expect, test } from 'vitest';
import { dificultadAutomatica } from '../../src/core/dificultad';
import { numerarConTope } from '../../src/core/numeracion';
import type { RGB } from '../../src/types';
import { circulos, imagen } from './sinteticas';

describe('dificultad automática', () => {
  test('una imagen simple es fácil y una muy detallada no pasa de difícil', () => {
    expect(dificultadAutomatica(circulos(240, 180), 240, 180)).toBe('facil');
    // Tablero de ajedrez de cuadros de 2 px: bordes por todas partes.
    const detallada = imagen(240, 180, (x, y) =>
      (Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? [20, 40, 200] : [240, 220, 60],
    );
    expect(dificultadAutomatica(detallada, 240, 180)).toBe('dificil');
  });

  test('es determinista', () => {
    const px = circulos(200, 150);
    expect(dificultadAutomatica(px, 200, 150)).toBe(dificultadAutomatica(px, 200, 150));
  });
});

describe('tope de colores', () => {
  test('la lámina no pasa del máximo de números', () => {
    // 40 colores base repartidos en 10 bloques: sin tope serían hasta 400 números.
    const P = 40;
    const paleta: RGB[] = Array.from({ length: P }, (_, i) => [i * 6, 255 - i * 6, (i * 37) % 255]);
    const remap = Int32Array.from({ length: P }, (_, i) => i);
    const R = 400;
    const color = Int32Array.from({ length: R }, (_, z) => z % P);
    const bloque = Int32Array.from({ length: R }, (_, z) => Math.floor(z / P));
    const area = new Int32Array(R).fill(10);
    const n = numerarConTope(paleta, remap, color, bloque, area, 40, 150);
    expect(n.paleta.length).toBeLessThanOrEqual(150);
    expect(n.paleta.length).toBeGreaterThan(100);
    for (const c of n.colorDeZona) expect(c).toBeLessThan(n.paleta.length);
  });
});
