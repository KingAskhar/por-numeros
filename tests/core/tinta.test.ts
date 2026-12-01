import { describe, expect, test } from 'vitest';
import { rgbaALab } from '../../src/core/color';
import { procesar } from '../../src/core/pipeline';
import { detectarTinta } from '../../src/core/tinta';
import { imagen } from './sinteticas';

// Dibujo tipo libro para colorear: un círculo con contorno negro de 2 px y, aparte, un cuadrado negro relleno.
const W = 200;
const H = 140;
const dibujo = imagen(W, H, (x, y) => {
  const d = Math.hypot(x - 60, y - 70);
  if (Math.abs(d - 40) < 1) return [15, 15, 20];
  if (d < 39) return [230, 120, 60];
  if (x > 130 && x < 180 && y > 40 && y < 100) return [10, 10, 10];
  return [250, 250, 245];
});

describe('líneas del dibujo', () => {
  test('el contorno delgado es trazo y el cuadrado negro relleno no', () => {
    const { L } = rgbaALab(dibujo, W * H);
    const t = detectarTinta(L, W, H);
    expect(t.fraccion).toBeGreaterThan(0);
    expect(t.trazo[70 * W + 20]).toBe(1); // sobre el contorno del círculo (x = 60 − 40)
    expect(t.trazo[70 * W + 155]).toBe(0); // centro del cuadrado negro
    expect(t.trazo[70 * W + 60]).toBe(0); // dentro del círculo naranja
  });

  test('en la lámina, el contorno no es una zona para pintar y queda impreso', () => {
    const conLineas = procesar(dibujo, W, H, {
      dificultad: 'facil',
      revelarOriginal: true,
      porBloques: false,
      lineasImpresas: true,
    });
    const sinLineas = procesar(dibujo, W, H, {
      dificultad: 'facil',
      revelarOriginal: true,
      porBloques: false,
      lineasImpresas: false,
    });
    expect(conLineas.tinta[70 * W + 20]).toBeGreaterThan(0);
    expect(sinLineas.tinta.every((v) => v === 0)).toBe(true);
    // El píxel del contorno pertenece a una zona de color claro (fondo o círculo), no a una zona negra.
    const z = conLineas.zonaDePixel[70 * W + 20];
    const [r, g, b] = conLineas.paleta[conLineas.colorDeZona[z]];
    expect(r + g + b).toBeGreaterThan(300);
  });
});
