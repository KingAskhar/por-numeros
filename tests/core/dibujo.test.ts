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

describe('huecos entre líneas', () => {
  test('un círculo con un corte de 3 px sigue separando su interior del fondo', () => {
    const W2 = 200;
    const H2 = 160;
    const conCorte = imagen(W2, H2, (x, y) => {
      const d = Math.hypot(x - 100, y - 80);
      const enCorte = x > 100 && Math.abs(y - 80) < 1.5; // corte a la derecha
      if (Math.abs(d - 50) < 1.5 && !enCorte) return [20, 20, 20];
      return [252, 252, 250];
    });
    const l = procesar(conCorte, W2, H2, opciones);
    expect(l.esDibujo).toBe(true);
    expect(l.zonaDePixel[80 * W2 + 100]).not.toBe(l.zonaDePixel[5 * W2 + 5]);
  });
});

describe('manchas negras gruesas', () => {
  // Círculo de línea fina con una mancha negra rellena adentro y un punto chico, como las
  // manchas de una jirafa y una pupila.
  const W4 = 240;
  const H4 = 180;
  const conMancha = imagen(W4, H4, (x, y) => {
    if (Math.abs(Math.hypot(x - 120, y - 90) - 70) < 1.5) return [20, 20, 20];
    if (Math.hypot(x - 105, y - 90) < 22) return [20, 20, 20];
    if (Math.hypot(x - 160, y - 90) < 1.8) return [20, 20, 20];
    return [252, 252, 250];
  });
  const l = procesar(conMancha, W4, H4, opciones);
  const zona = (x: number, y: number): number => l.zonaDePixel[y * W4 + x];

  test('la mancha es una zona para pintar y no se imprime encima', () => {
    expect(zona(105, 90)).not.toBe(zona(150, 60));
    expect(zona(105, 90)).not.toBe(zona(5, 5));
    expect(l.tinta[90 * W4 + 105]).toBe(0);
    expect(l.zonaDePixel[l.etiquetas.y[zona(105, 90)] * W4 + l.etiquetas.x[zona(105, 90)]]).toBe(
      zona(105, 90),
    );
  });

  test('las líneas finas y los puntos chicos siguen impresos', () => {
    expect(l.tinta[90 * W4 + 50]).toBeGreaterThan(200); // borde del círculo (x = 120 − 70)
    expect(l.tinta[90 * W4 + 160]).toBeGreaterThan(200); // el punto
  });
});

describe('puntos negros redondos', () => {
  // Círculo de línea fina con tres puntos negros de radio 9 adentro, como una mariquita.
  const W5 = 400;
  const H5 = 300;
  const mariquita = imagen(W5, H5, (x, y) => {
    if (Math.abs(Math.hypot(x - 200, y - 150) - 110) < 1.8) return [20, 20, 20];
    for (const [cx, cy] of [
      [160, 120],
      [240, 130],
      [200, 200],
    ]) {
      if (Math.hypot(x - cx, y - cy) < 9) return [20, 20, 20];
    }
    return [252, 252, 250];
  });
  const l = procesar(mariquita, W5, H5, opciones);

  test('cada punto es una zona para pintar y no se imprime', () => {
    const cuerpo = l.zonaDePixel[150 * W5 + 200];
    for (const [cx, cy] of [
      [160, 120],
      [240, 130],
      [200, 200],
    ]) {
      expect(l.zonaDePixel[cy * W5 + cx]).not.toBe(cuerpo);
      expect(l.tinta[cy * W5 + cx]).toBe(0);
    }
  });

  test('las líneas se redibujan como trazos vectoriales sobre la línea original', () => {
    const t = l.trazos;
    expect(t).toBeDefined();
    if (!t) return;
    expect(t.ancho.length).toBeGreaterThan(0);
    // Todos los puntos de los trazos caen cerca del círculo (no sobre los puntos, que son zonas).
    for (let i = 0; i < t.puntos.length; i += 2) {
      const d = Math.abs(Math.hypot(t.puntos[i] - 200, t.puntos[i + 1] - 150) - 110);
      expect(d).toBeLessThan(3);
    }
    for (const a of t.ancho) {
      expect(a).toBeGreaterThan(1);
      expect(a).toBeLessThan(6);
    }
  });
});

describe('guía de colores corrida', () => {
  // Círculo dibujado; la guía lo pinta rojo pero corrido 5 px a la derecha, como un escaneo
  // desalineado: no debe quedar una tira roja afuera ni una blanca adentro.
  const W6 = 300;
  const H6 = 240;
  const R = 80;
  const dibujo6 = imagen(W6, H6, (x, y) =>
    Math.abs(Math.hypot(x - 150, y - 120) - R) < 1.8 ? [20, 20, 20] : [252, 252, 250],
  );
  const guia = imagen(W6, H6, (x, y) => {
    const d = Math.hypot(x - 155, y - 120);
    if (Math.abs(d - R) < 2.5) return [15, 15, 15];
    return d < R ? [220, 40, 40] : [250, 245, 230];
  });
  const l = procesar(dibujo6, W6, H6, opciones, () => {}, Infinity, guia);
  const colorEn = (x: number, y: number): [number, number, number] =>
    l.paleta[l.colorDeZona[l.zonaDePixel[y * W6 + x]]];

  test('adentro rojo y afuera claro, sin tiras junto a la línea', () => {
    expect(colorEn(150, 120)[0]).toBeGreaterThan(180);
    expect(colorEn(10, 10)[1]).toBeGreaterThan(200);
    // Justo afuera del borde derecho (donde la guía roja se pasa) y adentro del izquierdo.
    expect(l.zonaDePixel[120 * W6 + 150 + R + 4]).toBe(l.zonaDePixel[10 * W6 + 10]);
    expect(l.zonaDePixel[120 * W6 + 150 - R + 4]).toBe(l.zonaDePixel[120 * W6 + 150]);
  });
});

describe('colores con sentido en dibujos sin guía', () => {
  // Cara simétrica: contorno, dos ojos iguales y una boca, en negro sobre blanco.
  const W3 = 240;
  const H3 = 200;
  const cara = imagen(W3, H3, (x, y) => {
    const borde = (d: number, r: number): boolean => Math.abs(d - r) < 1.6;
    if (borde(Math.hypot(x - 120, y - 100), 80)) return [20, 20, 20];
    if (borde(Math.hypot(x - 90, y - 80), 14) || borde(Math.hypot(x - 150, y - 80), 14)) return [20, 20, 20];
    if (Math.abs(y - 140) < 1.6 && x > 95 && x < 145) return [20, 20, 20];
    return [252, 252, 250];
  });
  const l = procesar(cara, W3, H3, opciones);
  const colorEn = (x: number, y: number): [number, number, number] =>
    l.paleta[l.colorDeZona[l.zonaDePixel[y * W3 + x]]];

  test('los dos ojos llevan el mismo color', () => {
    expect(colorEn(90, 80)).toEqual(colorEn(150, 80));
  });

  test('el fondo va en un tono suave y claro', () => {
    const [r, g, b] = colorEn(5, 5);
    expect(Math.min(r, g, b)).toBeGreaterThan(200);
  });
});
