import type { Proyecto, SesionPintura } from '../types';
import { guardarProyecto, normalizarOpciones, obtenerProyecto } from './projects';

/** Marca del archivo, para reconocerlo al importar. */
const FORMATO = 'por-numeros';
const VERSION_FORMATO = 1;
/** Un archivo más grande que esto no es una copia razonable (protege la memoria del teléfono). */
export const TAMANO_MAX_IMPORTACION = 80 * 1024 * 1024;
const LARGO_MAX_NOMBRE = 60;

interface ProyectoSerializado {
  id: string;
  nombre: string;
  creado: number;
  actualizado: number;
  opciones: unknown;
  versionPipeline: number;
  tiempoMs: number;
  ayudasUsadas?: number;
  sesiones?: SesionPintura[];
  /** base64 */
  rellenas: string;
  orden: number[];
  /** pintura libre: color por zona (0xRRGGBB, -1 sin pintar) */
  coloresLibres?: number[];
  /** data:image/…;base64,… */
  imagen: string;
  /** dibujos de la biblioteca: versión coloreada (data:image/…) */
  imagenColores?: string;
  miniatura: string;
}

interface ArchivoIntercambio {
  formato: typeof FORMATO;
  version: number;
  exportado: number;
  laminas: ProyectoSerializado[];
}

// ---------- base64 sin FileReader (funciona igual en el navegador, el APK y las pruebas) ----------

function bytesABase64(bytes: Uint8Array): string {
  let binario = '';
  const TROZO = 0x8000;
  for (let i = 0; i < bytes.length; i += TROZO) {
    binario += String.fromCharCode(...bytes.subarray(i, i + TROZO));
  }
  return btoa(binario);
}

function base64ABytes(b64: string): Uint8Array<ArrayBuffer> {
  const binario = atob(b64);
  const out = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) out[i] = binario.charCodeAt(i);
  return out;
}

async function blobADataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return `data:${blob.type || 'image/jpeg'};base64,${bytesABase64(bytes)}`;
}

function dataUrlABlob(url: string): Blob {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if (!m) throw new Error('imagen no válida');
  return new Blob([base64ABytes(m[2])], { type: m[1] });
}

// ---------- exportar ----------

/** Empaqueta una o varias láminas con su progreso en un archivo JSON. */
export async function exportarProyectos(proyectos: Proyecto[]): Promise<Blob> {
  const laminas: ProyectoSerializado[] = [];
  for (const p of proyectos) {
    laminas.push({
      id: p.id,
      nombre: p.nombre,
      creado: p.creado,
      actualizado: p.actualizado,
      opciones: p.opciones,
      versionPipeline: p.versionPipeline,
      tiempoMs: p.tiempoMs,
      ayudasUsadas: p.ayudasUsadas ?? 0,
      ...(p.sesiones?.length ? { sesiones: p.sesiones } : {}),
      rellenas: bytesABase64(p.rellenas),
      orden: Array.from(p.orden),
      ...(p.coloresLibres ? { coloresLibres: Array.from(p.coloresLibres) } : {}),
      imagen: await blobADataUrl(p.imagenFuente),
      ...(p.imagenColores ? { imagenColores: await blobADataUrl(p.imagenColores) } : {}),
      miniatura: await blobADataUrl(p.miniatura),
    });
  }
  const archivo: ArchivoIntercambio = {
    formato: FORMATO,
    version: VERSION_FORMATO,
    exportado: Date.now(),
    laminas,
  };
  return new Blob([JSON.stringify(archivo)], { type: 'application/json' });
}

// ---------- importar ----------

const esNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const esTexto = (v: unknown): v is string => typeof v === 'string';

const esSesion = (v: unknown): v is SesionPintura => {
  const s = (v ?? {}) as Partial<SesionPintura>;
  return esNumero(s.inicio) && esNumero(s.zonas) && esNumero(s.ms) && s.zonas >= 0 && s.ms >= 0;
};

const coloresLibresValidos = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((c) => Number.isInteger(c) && c >= -1 && c <= 0xffffff);

/** Valida una lámina del archivo y la convierte; lanza un Error si algo no cuadra. */
function aProyecto(x: unknown): Proyecto {
  const o = (x ?? {}) as Partial<ProyectoSerializado>;
  if (!esTexto(o.id) || !/^[\w-]{1,64}$/.test(o.id)) throw new Error('id no válido');
  if (!esTexto(o.imagen) || !esTexto(o.miniatura) || !esTexto(o.rellenas)) throw new Error('faltan datos');
  if (
    !esNumero(o.creado) ||
    !esNumero(o.actualizado) ||
    !esNumero(o.tiempoMs) ||
    !esNumero(o.versionPipeline)
  ) {
    throw new Error('fechas o tiempos no válidos');
  }
  if (!Array.isArray(o.orden) || !o.orden.every((z) => Number.isInteger(z) && z >= 0)) {
    throw new Error('orden no válido');
  }
  const nombre = (esTexto(o.nombre) ? o.nombre : '')
    // eslint-disable-next-line no-control-regex -- los caracteres de control invalidan el XML del SVG
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, LARGO_MAX_NOMBRE);
  return {
    id: o.id,
    nombre: nombre || 'Lámina importada',
    creado: o.creado,
    actualizado: o.actualizado,
    imagenFuente: dataUrlABlob(o.imagen),
    ...(esTexto(o.imagenColores) ? { imagenColores: dataUrlABlob(o.imagenColores) } : {}),
    miniatura: dataUrlABlob(o.miniatura),
    opciones: normalizarOpciones(o.opciones),
    rellenas: base64ABytes(o.rellenas).map((v) => (v ? 1 : 0)),
    orden: Int32Array.from(o.orden),
    versionPipeline: o.versionPipeline,
    tiempoMs: Math.max(0, o.tiempoMs),
    ayudasUsadas: esNumero(o.ayudasUsadas) ? Math.max(0, Math.floor(o.ayudasUsadas)) : 0,
    ...(Array.isArray(o.sesiones) ? { sesiones: o.sesiones.filter(esSesion).slice(-50) } : {}),
    ...(coloresLibresValidos(o.coloresLibres) ? { coloresLibres: Int32Array.from(o.coloresLibres) } : {}),
  };
}

/** Lee el texto de un archivo exportado y devuelve sus láminas. Lanza un Error con un mensaje para mostrar. */
export function leerArchivoIntercambio(texto: string): Proyecto[] {
  let datos: Partial<ArchivoIntercambio>;
  try {
    datos = JSON.parse(texto) as Partial<ArchivoIntercambio>;
  } catch {
    throw new Error('Ese archivo no es una copia de Por números');
  }
  if (datos.formato !== FORMATO || !Array.isArray(datos.laminas)) {
    throw new Error('Ese archivo no es una copia de Por números');
  }
  if (!esNumero(datos.version) || datos.version > VERSION_FORMATO) {
    throw new Error('Esa copia es de una versión más nueva de la app. Actualízala para abrirla.');
  }
  const proyectos: Proyecto[] = [];
  for (const l of datos.laminas) {
    try {
      proyectos.push(aProyecto(l));
    } catch (e) {
      console.warn('Lámina omitida al importar', e);
    }
  }
  if (!proyectos.length) throw new Error('La copia no tiene láminas válidas');
  return proyectos;
}

export interface ResultadoImportacion {
  importadas: number;
  /** ya existían con un progreso igual o más reciente */
  omitidas: number;
}

/**
 * Guarda las láminas importadas. Si una lámina ya existe (mismo id, por ejemplo al seguirla
 * en otro dispositivo), se queda la versión con el progreso más reciente.
 */
export async function importarProyectos(proyectos: Proyecto[]): Promise<ResultadoImportacion> {
  let importadas = 0;
  let omitidas = 0;
  for (const p of proyectos) {
    const actual = await obtenerProyecto(p.id);
    if (actual && actual.actualizado >= p.actualizado) {
      omitidas++;
      continue;
    }
    await guardarProyecto(p);
    importadas++;
  }
  return { importadas, omitidas };
}
