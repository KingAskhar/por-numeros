import {
  exportarProyectos,
  importarProyectos,
  leerArchivoIntercambio,
  TAMANO_MAX_IMPORTACION,
} from '../storage/intercambio';
import type { Proyecto } from '../types';
import { guardarArchivo } from './nativo';

/** Extensiones y tipos que acepta el selector al importar (en Android, Drive suele entregar octet-stream). */
export const ACEPTA_COPIAS = '.json,application/json,text/plain,application/octet-stream';

const nombreArchivo = (texto: string): string =>
  texto
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'lamina';

/** Guarda (o comparte, en el APK) una copia de una lámina con su progreso. */
export async function guardarCopiaLamina(p: Proyecto): Promise<void> {
  await guardarArchivo(await exportarProyectos([p]), `${nombreArchivo(p.nombre)}.pornumeros.json`);
}

/** Guarda (o comparte) una copia de seguridad con todas las láminas. */
export async function guardarCopiaCompleta(proyectos: Proyecto[]): Promise<void> {
  const fecha = new Date().toISOString().slice(0, 10);
  await guardarArchivo(await exportarProyectos(proyectos), `por-numeros-copia-${fecha}.json`);
}

/**
 * Importa un archivo de copia y devuelve un mensaje para mostrar.
 * Lanza un Error con un mensaje legible si el archivo no sirve.
 */
export async function importarArchivo(f: File): Promise<string> {
  if (f.size > TAMANO_MAX_IMPORTACION) throw new Error('Ese archivo es demasiado grande para ser una copia');
  const proyectos = leerArchivoIntercambio(await f.text());
  const { importadas, omitidas } = await importarProyectos(proyectos);
  if (!importadas) return 'Ya tenías esas láminas con el mismo progreso o uno más reciente';
  const texto = importadas === 1 ? 'Se importó 1 lámina' : `Se importaron ${importadas} láminas`;
  return omitidas ? `${texto} (${omitidas} ya estaban al día)` : texto;
}
