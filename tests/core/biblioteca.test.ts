import { describe, expect, test } from 'vitest';
import { dibujoDelDia } from '../../src/ui/app/biblioteca-datos';

describe('dibujo del día', () => {
  const obras = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

  test('es el mismo durante todo el día y cambia al siguiente', () => {
    const manana = dibujoDelDia(obras, new Date(2026, 11, 1, 8, 0));
    const noche = dibujoDelDia(obras, new Date(2026, 11, 1, 23, 30));
    const siguiente = dibujoDelDia(obras, new Date(2026, 11, 2, 8, 0));
    expect(noche).toBe(manana);
    expect(siguiente).not.toBe(manana);
  });

  test('recorre todas las obras antes de repetir', () => {
    const vistos = new Set<string | null>();
    for (let d = 0; d < obras.length; d++) vistos.add(dibujoDelDia(obras, new Date(2026, 0, 1 + d)));
    expect(vistos.size).toBe(obras.length);
  });

  test('sin obras no hay dibujo del día', () => {
    expect(dibujoDelDia([], new Date())).toBeNull();
  });
});
