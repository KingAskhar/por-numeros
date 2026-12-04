import { laminaPNG, laminaSVG, resultadoPNG } from '../render/export';
import { laminaPDF } from '../render/pdf';
import { obtenerProyecto } from '../storage/projects';
import type { Lamina } from '../types';
import { guardarCopiaLamina } from './copias';
import { compartirArchivo, guardarArchivo } from './nativo';
import { aviso } from './toast';
import type { TipoDescarga } from './toolbar';

/** Lo que hace falta para exportar una lámina en juego. */
export interface ArchivosLamina {
  lamina: Lamina;
  proyectoId: string;
  nombre: string;
  /** imagen original si se pinta revelándola; si no, null */
  fuente: ImageBitmap | null;
  /** pintura libre: color elegido por zona; si no, null */
  coloresLibres: Int32Array | null;
  /** guarda el progreso pendiente (antes de una copia) */
  guardar: () => Promise<void>;
}

const nombreArchivo = (nombre: string): string =>
  nombre
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'lamina';

/** Descarga la lámina en el formato elegido (o una copia para seguir en otro dispositivo). */
export async function descargarArchivo(tipo: TipoDescarga, a: ArchivosLamina): Promise<void> {
  const base = nombreArchivo(a.nombre);
  try {
    if (tipo === 'copia') {
      // Primero se guarda el progreso, así la copia lleva lo último que se pintó.
      await a.guardar();
      const actual = await obtenerProyecto(a.proyectoId);
      if (actual) await guardarCopiaLamina(actual);
    } else if (tipo === 'pdf') {
      await guardarArchivo(await laminaPDF(a.lamina, a.nombre), `${base}-lamina.pdf`);
    } else if (tipo === 'svg') {
      await guardarArchivo(laminaSVG(a.lamina, a.nombre), `${base}-lamina.svg`);
    } else if (tipo === 'lamina') {
      await guardarArchivo(await laminaPNG(a.lamina), `${base}-lamina.png`);
    } else {
      const png = await resultadoPNG(a.lamina, a.fuente, a.coloresLibres);
      await guardarArchivo(png, `${base}-resultado.png`);
    }
  } catch (e) {
    console.error('No se pudo exportar', e);
    aviso('No se pudo crear el archivo');
  }
}

/** Comparte la imagen terminada con el menú del sistema (o la descarga si no hay). */
export async function compartirObra(a: ArchivosLamina, tiempoMs: number): Promise<void> {
  try {
    const png = await resultadoPNG(a.lamina, a.fuente, a.coloresLibres);
    const minutos = Math.max(1, Math.round(tiempoMs / 60000));
    await compartirArchivo(png, `${a.nombre}.png`, `Pinté «${a.nombre}» en ${minutos} min con Por números`);
  } catch (e) {
    console.error('No se pudo compartir', e);
    aviso('No se pudo compartir la imagen');
  }
}
