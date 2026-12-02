import { describe, expect, test } from 'vitest';
import { rgbaALab } from '../../src/core/color';
import { esDibujoParaColorear } from '../../src/core/dibujo';
import { colorPorParte } from '../../src/core/lamina-dibujo';
import { procesar } from '../../src/core/pipeline';
import type { OpcionesProceso } from '../../src/types';
import { circulos, imagen } from './sinteticas';

// Página de libro para colorear: dos círculos y una línea horizontal, en negro sobre blanco.
const W = 240;
const H = 180;
const dibujo = imagen(W, H, (x, y) => {
  const d1 = Math.hypot(x - 70, y - 80);
  const d2 = Math.hypot(x - 170, y - 90);
  if (Math.abs(d1 - 45) < 1.5 || Math.abs(d2 - 40) < 1.5 || Math.abs(y - 160) < 1.5) return [20, 20, 20];
  return [252, 252, 250];
});
const opciones: OpcionesProceso = {
  dificultad: 'media',
  revelarOriginal: true,
  porBloques: true,
  lineasImpresas: true,
};

describe('dibujos en blanco y negro', () => {
  test('se reconoce el dibujo y no una imagen de colores', () => {
    expect(esDibujoParaColorear(rgbaALab(dibujo, W * H), W * H)).toBe(true);
    expect(esDibujoParaColorear(rgbaALab(circulos(W, H), W * H), W * H)).toBe(false);
  });

  test('las zonas son los espacios entre las líneas y las líneas quedan impresas', () => {
    const l = procesar(dibujo, W, H, opciones);
    expect(l.esDibujo).toBe(true);
    const zona = (x: number, y: number): number => l.zonaDePixel[y * W + x];
    // Dentro de cada círculo, una sola zona distinta del fondo.
    expect(zona(70, 80)).toBe(zona(90, 70));
    expect(zona(70, 80)).not.toBe(zona(5, 5));
    expect(zona(170, 90)).not.toBe(zona(70, 80));
    // La línea horizontal separa la franja de abajo del resto.
    expect(zona(5, 170)).not.toBe(zona(5, 150));
    expect(l.tinta[80 * W + 25]).toBeGreaterThan(0); // borde del primer círculo (x = 70 − 45)
    expect(l.tinta[80 * W + 70]).toBe(0);
    // Colores sugeridos: no todo blanco.
    expect(l.paleta.some(([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b) > 30)).toBe(true);
    for (let z = 0; z < l.colorDeZona.length; z++) {
      expect(l.colorDeZona[z]).toBeGreaterThanOrEqual(0);
      expect(l.colorDeZona[z]).toBeLessThan(l.paleta.length);
      expect(l.zonaDePixel[l.etiquetas.y[z] * W + l.etiquetas.x[z]]).toBe(z);
    }
  });

  test('es determinista', () => {
    const a = procesar(dibujo, W, H, opciones);
    const b = procesar(dibujo, W, H, opciones);
    expect(a.zonaDePixel).toEqual(b.zonaDePixel);
    expect(a.colorDeZona).toEqual(b.colorDeZona);
  });

  test('cada parte lleva su familia de tono y las zonas grandes la variante clara', () => {
    const color = colorPorParte(Int32Array.from([0, 0, 0, 1]), Int32Array.from([500, 10, 100, 50]), 4);
    expect(Array.from(color)).toEqual([0, 2, 1, 3]);
  });
});
