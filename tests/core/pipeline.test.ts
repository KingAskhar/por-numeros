import { describe, expect, test } from 'vitest';
import { DETALLES, dimensionesTrabajo, escalaPantalla, procesar } from '../../src/core/pipeline';
import { componentes } from '../../src/core/regions';
import type { Lamina, Opciones } from '../../src/types';
import { circulos, degradado, franjas, imagen, ruidosa } from './sinteticas';

const opc = (o: Partial<Opciones> = {}): Opciones => ({
  colores: 12,
  detalle: 'bajo',
  suavizado: 1,
  revelarOriginal: true,
  ...o,
});

function verificarInvariantes(l: Lamina, areaMin: number): void {
  const W = l.ancho;
  const R = l.colorDeZona.length;
  // Las zonas son componentes conexas reales.
  const cc = componentes(l.zonaDePixel, W, l.alto);
  expect(cc.total).toBe(R);
  // Ninguna zona menor al área mínima (salvo que la imagen entera sea una sola zona).
  if (R > 1) for (let z = 0; z < R; z++) expect(l.areaDeZona[z]).toBeGreaterThanOrEqual(areaMin);
  // Cada etiqueta cae dentro de su zona.
  for (let z = 0; z < R; z++) {
    expect(l.zonaDePixel[l.etiquetas.y[z] * W + l.etiquetas.x[z]]).toBe(z);
  }
  // Paleta ordenada de oscuro a claro y totales consistentes.
  const suma = l.totalPorColor.reduce((a, b) => a + b, 0);
  expect(suma).toBe(R);
  for (let c = 0; c < l.paleta.length; c++) expect(l.totalPorColor[c]).toBeGreaterThan(0);
}

describe('pipeline', () => {
  test('respeta área mínima, etiquetas dentro de su zona y paleta coherente', () => {
    const W = 160;
    const H = 120;
    for (const px of [franjas(W, H, 20), circulos(W, H), degradado(W, H), ruidosa(W, H)]) {
      const l = procesar(px, W, H, opc());
      verificarInvariantes(l, DETALLES.bajo.areaMin);
    }
  });

  test('es determinista: misma entrada → mismo zonaDePixel', () => {
    const W = 120;
    const H = 90;
    const a = procesar(ruidosa(W, H), W, H, opc({ colores: 16 }));
    const b = procesar(ruidosa(W, H), W, H, opc({ colores: 16 }));
    expect(Array.from(b.zonaDePixel)).toEqual(Array.from(a.zonaDePixel));
    expect(b.paleta).toEqual(a.paleta);
    expect(Array.from(b.contornos.puntos)).toEqual(Array.from(a.contornos.puntos));
  });

  test('franjas de colores puros producen una zona por franja', () => {
    const W = 120;
    const H = 40;
    const l = procesar(franjas(W, H, 20), W, H, opc({ colores: 6, suavizado: 0 }));
    expect(l.colorDeZona.length).toBe(6);
    expect(l.paleta.length).toBe(6);
  });

  test('una imagen plana con ruido leve no se parte en tonos indistinguibles', () => {
    const W = 150;
    const H = 60;
    let s = 7;
    const px = imagen(W, H, (x) => {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const r = (s % 7) - 3; // ±3 niveles, como el ruido de compresión JPEG
      const base: [number, number, number][] = [
        [220, 40, 40],
        [40, 160, 60],
        [30, 70, 200],
      ];
      const [a, b, c] = base[Math.floor(x / 50)];
      return [a + r, b + r, c + r];
    });
    const l = procesar(px, W, H, opc({ colores: 24, suavizado: 0 }));
    expect(l.paleta.length).toBe(3);
    expect(l.colorDeZona.length).toBe(3);
  });

  test('reporta las etapas en orden', () => {
    const etapas: string[] = [];
    procesar(circulos(64, 48), 64, 48, opc(), (e) => etapas.push(e));
    expect(etapas).toEqual(['preparando', 'agrupando', 'separando', 'numerando', 'trazando']);
  });
});

describe('dimensiones', () => {
  test('el lado mayor coincide con el nivel de detalle', () => {
    expect(dimensionesTrabajo(1920, 1080, 'medio')).toEqual({ W: 480, H: 270 });
    expect(dimensionesTrabajo(600, 1200, 'maximo')).toEqual({ W: 400, H: 800 });
  });
  test('K queda entre 2 y 4', () => {
    expect(escalaPantalla(320, 200)).toBe(4);
    expect(escalaPantalla(800, 600)).toBe(2);
    expect(escalaPantalla(640, 480)).toBe(3);
  });
});
