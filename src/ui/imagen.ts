import { vistaPrevia } from '../worker/previa';

const LADO_MAX_FUENTE = 1920;
const CALIDAD_JPEG = 0.88;
const EXTENSIONES = /\.(jpe?g|png|webp|gif|bmp|avif|hei[cf])$/;

export interface ImagenElegida {
  blob: Blob;
  nombre: string;
  /** obras de la biblioteca: versión coloreada por el ilustrador, de donde salen los colores */
  colores?: Blob;
}

/**
 * Abre un archivo elegido por la persona: valida que sea imagen, la reduce a JPEG con
 * lado mayor ≤ 1920 px y propone un nombre. Lanza un Error con un mensaje para mostrar.
 */
export async function abrirImagen(f: File): Promise<ImagenElegida> {
  const nombre = (f.name || '').toLowerCase();
  const tipo = (f.type || '').toLowerCase();
  if (!tipo.startsWith('image/') && !EXTENSIONES.test(nombre))
    throw new Error('Ese archivo no es una imagen');
  try {
    return { blob: await normalizarImagen(f), nombre: nombreLegible(f.name) };
  } catch (e) {
    console.error('No se pudo abrir la imagen', tipo, f.size, e);
    if (/hei[cf]/.test(tipo) || /\.hei[cf]$/.test(nombre)) {
      throw new Error('Este navegador no abre fotos HEIC. Guárdala como JPG o PNG.');
    }
    throw new Error(
      `No se pudo abrir esa imagen (${tipo || 'formato desconocido'}, ${(f.size / 1048576).toFixed(1)} MB)`,
    );
  }
}

export function nombreLegible(archivo: string): string {
  const base = archivo
    // eslint-disable-next-line no-control-regex -- los caracteres de control invalidan el XML del SVG
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  // El selector de fotos de Android entrega nombres como «33» o «IMG_2041»: sin letras útiles,
  // mejor un nombre con la fecha.
  const util = base.replace(/^(img|image|dsc|pxl|photo|screenshot)\s*/i, '');
  if (!/\p{L}/u.test(util)) {
    const fecha = new Date().toLocaleDateString('es', { day: 'numeric', month: 'short' });
    return `Lámina del ${fecha}`;
  }
  return base.slice(0, 60);
}

/** Decodifica y reduce la imagen a JPEG con lado mayor ≤ 1920 px sobre fondo blanco. */
async function normalizarImagen(f: File): Promise<Blob> {
  const { fuente, ancho, alto, cerrar } = await decodificar(f);
  try {
    if (!ancho || !alto) throw new Error('sin dimensiones');
    const sc = Math.min(1, LADO_MAX_FUENTE / Math.max(ancho, alto));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(ancho * sc));
    c.height = Math.max(1, Math.round(alto * sc));
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D no disponible');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fuente, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) =>
      c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob falló'))), 'image/jpeg', CALIDAD_JPEG),
    );
  } finally {
    cerrar();
  }
}

interface Decodificada {
  fuente: CanvasImageSource;
  ancho: number;
  alto: number;
  cerrar(): void;
}

async function decodificar(f: File): Promise<Decodificada> {
  // 1) createImageBitmap: el más robusto con fotos grandes.
  try {
    const b = await createImageBitmap(f);
    return { fuente: b, ancho: b.width, alto: b.height, cerrar: () => b.close() };
  } catch (e) {
    console.warn('createImageBitmap falló, se intenta con <img>', e);
  }
  // 2) <img> con blob: URL.
  const url = URL.createObjectURL(f);
  try {
    const im = await cargarImagen(url);
    return {
      fuente: im,
      ancho: im.naturalWidth,
      alto: im.naturalHeight,
      cerrar: () => URL.revokeObjectURL(url),
    };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

function cargarImagen(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('No se pudo decodificar la imagen'));
    im.src = src;
  });
}

/** ¿La imagen es un dibujo de líneas en blanco y negro? (la misma revisión que hace el worker) */
export async function esDibujoEnBlancoYNegro(blob: Blob): Promise<boolean> {
  const bmp = await createImageBitmap(blob);
  try {
    return vistaPrevia(bmp).esDibujo;
  } finally {
    bmp.close();
  }
}
