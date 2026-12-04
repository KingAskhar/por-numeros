import { describe, expect, test } from 'vitest';
import type { Proyecto } from '../../src/types';
import { calcularEstadisticas } from '../../src/ui/estadisticas';

const ahora = new Date(2026, 11, 3, 18, 0);
const proyecto = (rellenas: number[], tiempoMs: number, sesiones: [number, number][]): Proyecto =>
  ({
    rellenas: Uint8Array.from(rellenas),
    tiempoMs,
    sesiones: sesiones.map(([inicio, zonas]) => ({ inicio, zonas, ms: 60_000 })),
  }) as unknown as Proyecto;

describe('estadísticas', () => {
  test('suma zonas, terminadas, sesiones y lo pintado hoy', () => {
    const ayer = new Date(2026, 11, 2, 20, 0).getTime();
    const hoy = new Date(2026, 11, 3, 9, 0).getTime();
    const e = calcularEstadisticas(
      [
        proyecto([1, 1, 1], 120_000, [
          [ayer, 2],
          [hoy, 1],
        ]),
        proyecto([1, 0, 0, 1], 60_000, [[hoy, 2]]),
      ],
      ahora,
    );
    expect(e.laminas).toBe(2);
    expect(e.terminadas).toBe(1);
    expect(e.zonas).toBe(5);
    expect(e.tiempoMs).toBe(180_000);
    expect(e.sesiones).toBe(3);
    expect(e.zonasPorSesion).toBe(2);
    expect(e.mejorSesion).toBe(2);
    expect(e.zonasHoy).toBe(3);
  });

  test('sin sesiones, el promedio es 0', () => {
    expect(calcularEstadisticas([proyecto([0, 1], 0, [])], ahora).zonasPorSesion).toBe(0);
  });
});
