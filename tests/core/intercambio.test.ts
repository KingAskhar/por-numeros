import { describe, expect, test } from 'vitest';
import { exportarProyectos, leerArchivoIntercambio } from '../../src/storage/intercambio';
import type { Proyecto } from '../../src/types';

const proyecto = (o: Partial<Proyecto> = {}): Proyecto => ({
  id: 'abc-123',
  nombre: 'Atardecer',
  creado: 1_700_000_000_000,
  actualizado: 1_700_000_500_000,
  imagenFuente: new Blob([new Uint8Array([255, 216, 255, 1, 2, 3])], { type: 'image/jpeg' }),
  miniatura: new Blob([new Uint8Array([255, 216, 255, 9])], { type: 'image/jpeg' }),
  opciones: {
    dificultad: 'dificil',
    revelarOriginal: false,
    porBloques: true,
    lineasImpresas: true,
    pinturaLibre: false,
  },
  rellenas: Uint8Array.from([1, 0, 1, 1, 0]),
  orden: Int32Array.from([0, 2, 3]),
  versionPipeline: 4,
  tiempoMs: 125_000,
  ...o,
});

describe('exportar e importar láminas', () => {
  test('una lámina exportada vuelve idéntica, con su imagen y su progreso', async () => {
    const original = proyecto();
    const texto = await (await exportarProyectos([original])).text();
    const [copia] = leerArchivoIntercambio(texto);
    expect(copia.id).toBe(original.id);
    expect(copia.nombre).toBe(original.nombre);
    expect(copia.opciones).toEqual(original.opciones);
    expect(Array.from(copia.rellenas)).toEqual(Array.from(original.rellenas));
    expect(Array.from(copia.orden)).toEqual(Array.from(original.orden));
    expect(copia.tiempoMs).toBe(original.tiempoMs);
    expect(copia.imagenFuente.type).toBe('image/jpeg');
    expect(Array.from(new Uint8Array(await copia.imagenFuente.arrayBuffer()))).toEqual([
      255, 216, 255, 1, 2, 3,
    ]);
  });

  test('una copia con varias láminas omite solo las dañadas', async () => {
    const texto = await (await exportarProyectos([proyecto(), proyecto({ id: 'otra' })])).text();
    const datos = JSON.parse(texto);
    datos.laminas[1].imagen = 'data:text/html;base64,PHNjcmlwdD4=';
    const proyectos = leerArchivoIntercambio(JSON.stringify(datos));
    expect(proyectos.map((p) => p.id)).toEqual(['abc-123']);
  });

  test('rechaza archivos que no son copias de la app', () => {
    expect(() => leerArchivoIntercambio('no es json')).toThrow('no es una copia');
    expect(() => leerArchivoIntercambio('{"formato":"otra-app","laminas":[]}')).toThrow('no es una copia');
    expect(() => leerArchivoIntercambio('{"formato":"por-numeros","version":99,"laminas":[]}')).toThrow(
      'versión más nueva',
    );
  });

  test('limpia el nombre y acepta opciones de versiones anteriores', async () => {
    const texto = await (await exportarProyectos([proyecto({ nombre: 'Dra\u0007gón' })])).text();
    const datos = JSON.parse(texto);
    datos.laminas[0].opciones = { colores: 24, detalle: 'alto', suavizado: 1 };
    const [p] = leerArchivoIntercambio(JSON.stringify(datos));
    expect(p.nombre).toBe('Dragón');
    expect(p.opciones.dificultad).toBe('dificil');
  });
});
