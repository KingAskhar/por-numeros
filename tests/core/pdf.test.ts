import { describe, expect, test } from 'vitest';
import { procesar } from '../../src/core/pipeline';
import { laminaPDF } from '../../src/render/pdf';
import { circulos } from './sinteticas';

describe('lámina en PDF', () => {
  test('genera un PDF válido con la tabla de referencias correcta', async () => {
    const l = procesar(circulos(200, 150), 200, 150, {
      dificultad: 'facil',
      revelarOriginal: true,
      porBloques: true,
      lineasImpresas: true,
    });
    const bytes = new Uint8Array(await (await laminaPDF(l, 'Círculos (prueba)')).arrayBuffer());
    const texto = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
    expect(texto.startsWith('%PDF-1.4')).toBe(true);
    expect(texto.trimEnd().endsWith('%%EOF')).toBe(true);
    // Cada entrada de la tabla xref apunta exactamente al comienzo de su objeto.
    const inicioXref = Number(/startxref\n(\d+)/.exec(texto)?.[1]);
    const xref = texto.slice(inicioXref).split('\n');
    const total = Number(xref[1].split(' ')[1]);
    for (let id = 1; id < total; id++) {
      const desplazamiento = Number(xref[2 + id].slice(0, 10));
      expect(texto.startsWith(`${id} 0 obj`, desplazamiento)).toBe(true);
    }
    // Hoja horizontal (la imagen es ancha) y título con el acento en WinAnsi.
    expect(texto).toContain('/MediaBox [0 0 792 612]');
    expect(texto).toContain(String.raw`/Title (C` + '\xed' + String.raw`rculos \(prueba\))`);
  });
});
