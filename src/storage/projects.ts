import {
  DIFICULTADES,
  type Dificultad,
  type DificultadElegida,
  type Opciones,
  type Proyecto,
} from '../types';
import { abrirDb } from './db';

/** Detalle de la versión 1 (colores + detalle) → dificultad. */
const DIFICULTAD_DE_DETALLE: Record<string, Dificultad> = {
  bajo: 'facil',
  medio: 'media',
  alto: 'dificil',
  maximo: 'experto',
};

/** Acepta opciones de cualquier versión guardada y devuelve las actuales. */
export function normalizarOpciones(crudo: unknown): Opciones {
  const o = (crudo ?? {}) as Record<string, unknown>;
  const dificultad: DificultadElegida =
    o.dificultad === 'auto' || DIFICULTADES.includes(o.dificultad as Dificultad)
      ? (o.dificultad as DificultadElegida)
      : (DIFICULTAD_DE_DETALLE[String(o.detalle ?? o.detail)] ?? 'media');
  return {
    dificultad,
    revelarOriginal: (o.revelarOriginal ?? o.reveal) !== false,
    porBloques: o.porBloques !== false,
    lineasImpresas: o.lineasImpresas !== false,
    pinturaLibre: o.pinturaLibre === true,
  };
}

const normalizar = (p: Proyecto): Proyecto => ({ ...p, opciones: normalizarOpciones(p.opciones) });

export async function listarProyectos(): Promise<Proyecto[]> {
  const db = await abrirDb();
  const todos = await db.getAllFromIndex('proyectos', 'actualizado');
  return todos.reverse().map(normalizar);
}

export async function obtenerProyecto(id: string): Promise<Proyecto | undefined> {
  const p = await (await abrirDb()).get('proyectos', id);
  return p && normalizar(p);
}

export async function guardarProyecto(p: Proyecto): Promise<void> {
  await (await abrirDb()).put('proyectos', p);
}

export async function eliminarProyecto(id: string): Promise<void> {
  await (await abrirDb()).delete('proyectos', id);
}

export type CambiosProgreso = Partial<
  Pick<
    Proyecto,
    | 'rellenas'
    | 'orden'
    | 'miniatura'
    | 'tiempoMs'
    | 'ayudasUsadas'
    | 'versionPipeline'
    | 'coloresLibres'
    | 'sesiones'
  >
>;

/** Actualiza el progreso sin reescribir la imagen fuente desde la interfaz. */
export async function actualizarProgreso(id: string, cambios: CambiosProgreso): Promise<void> {
  const db = await abrirDb();
  const tx = db.transaction('proyectos', 'readwrite');
  try {
    const actual = await tx.store.get(id);
    if (actual) await tx.store.put({ ...actual, ...cambios, actualizado: Date.now() });
  } finally {
    // tx.done rechaza si la transacción falla (p. ej. sin espacio): así el error llega al llamador.
    await tx.done;
  }
}

export function nuevoId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const CLAVE_PROTOTIPO = 'pxn:project';

interface ProyectoPrototipo {
  src?: string;
  detail?: string;
  reveal?: boolean;
}

/**
 * Importa una sola vez la lámina guardada por el prototipo en localStorage.
 * El progreso no se migra: el pipeline cambió y los ids de zona ya no coinciden.
 */
export async function migrarDesdePrototipo(miniaturaVacia: Blob): Promise<boolean> {
  let datos: ProyectoPrototipo | null = null;
  try {
    const crudo = localStorage.getItem(CLAVE_PROTOTIPO);
    datos = crudo ? (JSON.parse(crudo) as ProyectoPrototipo) : null;
  } catch {
    return false;
  }
  if (!datos?.src?.startsWith('data:image/')) return false;
  try {
    const imagen = await (await fetch(datos.src)).blob();
    const opciones = normalizarOpciones(datos);
    const ahora = Date.now();
    await guardarProyecto({
      id: nuevoId(),
      nombre: 'Lámina del prototipo',
      creado: ahora,
      actualizado: ahora,
      imagenFuente: imagen,
      opciones,
      rellenas: new Uint8Array(0),
      orden: new Int32Array(0),
      miniatura: miniaturaVacia.size ? miniaturaVacia : imagen,
      versionPipeline: 0,
      tiempoMs: 0,
    });
    localStorage.removeItem(CLAVE_PROTOTIPO);
    localStorage.removeItem('pxn:filled');
    return true;
  } catch (e) {
    console.warn('No se pudo migrar la lámina del prototipo', e);
    return false;
  }
}
