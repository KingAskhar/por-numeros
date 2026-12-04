import { describe, expect, test } from 'vitest';
import { rgbaALab } from '../../src/core/color';
import { esIlustracionPlana } from '../../src/core/ilustracion';
import { LATERAL_LINEA } from '../../src/core/ilustracion-bordes';
import { procesar } from '../../src/core/pipeline';
import type { OpcionesProceso } from '../../src/types';
import { degradado, ilustracion, ruidosa } from './sinteticas';

const W = 240;
const H = 180;
const opc: OpcionesProceso = {
  dificultad: 'facil',
  revelarOriginal: true,
  porBloques: true,
  lineasImpresas: true,
};

describe('detección de ilustraciones planas', () => {
  test('una caricatura de colores planos con líneas es ilustración', () => {
    expect(esIlustracionPlana(rgbaALab(ilustracion(W, H), W * H), W, H)).toBe(true);
  });

  test('un degradado o una imagen con mucho ruido no lo son', () => {
    expect(esIlustracionPlana(rgbaALab(degradado(160, 120), 160 * 120), 160, 120)).toBe(false);
    expect(esIlustracionPlana(rgbaALab(ruidosa(160, 120), 160 * 120), 160, 120)).toBe(false);
  });
});

describe('lámina de una ilustración', () => {
  const l = procesar(ilustracion(W, H), W, H, opc);

  test('una zona por forma: sin tiras pegadas a las líneas', () => {
    expect(l.colorDeZona.length).toBe(5);
  });

  test('el pelo negro grande no se corta en polígonos', () => {
    // El pelo es un círculo de radio 50: debe seguir siendo una sola zona (casi entera).
    const zonaPelo = l.zonaDePixel[60 * W + 60];
    let area = 0;
    for (let p = 0; p < W * H; p++) if (l.zonaDePixel[p] === zonaPelo) area++;
    expect(area).toBeGreaterThan(Math.PI * 50 * 50 * 0.85);
  });

  test('los colores son los planos, no los tonos intermedios del borde', () => {
    expect(l.paleta.length).toBe(5);
    const rojo = l.paleta.find(([r, g, b]) => r > 180 && g < 80 && b < 90);
    expect(rojo).toBeDefined();
  });

  test('las líneas se imprimen parejas: trazo de 1 px con borde suave', () => {
    for (const v of l.tinta) expect([0, LATERAL_LINEA, 255]).toContain(v);
    // Contorno izquierdo de la cara a la altura de su centro (x ≈ 105).
    let fuertes = 0;
    for (let x = 95; x < 116; x++) if (l.tinta[100 * W + x] === 255) fuertes++;
    expect(fuertes).toBeGreaterThanOrEqual(1);
    expect(fuertes).toBeLessThanOrEqual(2);
  });

  test('es determinista', () => {
    const b = procesar(ilustracion(W, H), W, H, opc);
    expect(Array.from(b.zonaDePixel)).toEqual(Array.from(l.zonaDePixel));
    expect(Array.from(b.tinta)).toEqual(Array.from(l.tinta));
  });
});
