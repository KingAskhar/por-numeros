import { OPCIONES_POR_DEFECTO, type Detalle, type Opciones } from '../types';
import { porId } from './dom';
import { aviso } from './toast';

const LADO_MAX_FUENTE = 1920;
const CALIDAD_JPEG = 0.88;
const EXTENSIONES = /\.(jpe?g|png|webp|gif|bmp|avif|hei[cf])$/;

export interface ImagenElegida {
  blob: Blob;
  nombre: string;
}

export type AlGenerar = (imagen: ImagenElegida, opciones: Opciones) => void;

/** Pantalla de carga y ajustes. */
export function iniciarAjustes(alGenerar: AlGenerar): { reiniciar(): void } {
  const archivo = porId<HTMLInputElement>('archivo');
  const drop = porId('drop');
  const miniatura = porId<HTMLImageElement>('miniaturaFuente');
  const textoDrop = porId('textoDrop');
  const colores = porId<HTMLInputElement>('colores');
  const suavizado = porId<HTMLInputElement>('suavizado');
  const revelar = porId<HTMLInputElement>('revelar');
  const generar = porId<HTMLButtonElement>('btnGenerar');
  let elegida: ImagenElegida | null = null;
  let urlMiniatura = '';

  const enlazarSalida = (input: HTMLInputElement, salida: string): void => {
    input.addEventListener('input', () => (porId(salida).textContent = input.value));
  };
  enlazarSalida(colores, 'coloresOut');
  enlazarSalida(suavizado, 'suavizadoOut');

  const textoInicial = 'Toca para elegir una imagen o arrástrala aquí';

  async function tomar(f: File | undefined): Promise<void> {
    if (!f) return;
    const nombre = (f.name || '').toLowerCase();
    const tipo = (f.type || '').toLowerCase();
    if (!tipo.startsWith('image/') && !EXTENSIONES.test(nombre)) {
      aviso('Ese archivo no es una imagen');
      return;
    }
    textoDrop.textContent = 'Abriendo imagen…';
    try {
      const blob = await normalizarImagen(f);
      elegida = { blob, nombre: nombreLegible(f.name) };
      if (urlMiniatura) URL.revokeObjectURL(urlMiniatura);
      urlMiniatura = URL.createObjectURL(blob);
      miniatura.src = urlMiniatura;
      miniatura.hidden = false;
      textoDrop.textContent = 'Toca para cambiar la imagen';
      generar.disabled = false;
    } catch (e) {
      console.error('No se pudo abrir la imagen', tipo, f.size, e);
      textoDrop.textContent = elegida ? 'Toca para cambiar la imagen' : textoInicial;
      if (/hei[cf]/.test(tipo) || /\.hei[cf]$/.test(nombre)) {
        aviso('Este navegador no abre fotos HEIC. Guárdala como JPG o PNG.');
      } else {
        aviso(
          `No se pudo abrir esa imagen (${tipo || 'formato desconocido'}, ${(f.size / 1048576).toFixed(1)} MB)`,
        );
      }
    }
  }

  archivo.addEventListener('change', () => void tomar(archivo.files?.[0]));
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('over');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    void tomar(e.dataTransfer?.files[0]);
  });

  generar.addEventListener('click', () => {
    if (!elegida) return;
    const detalle = (document.querySelector<HTMLInputElement>('input[name=detalle]:checked')?.value ??
      'medio') as Detalle;
    alGenerar(elegida, {
      colores: Number(colores.value),
      detalle,
      suavizado: Number(suavizado.value),
      revelarOriginal: revelar.checked,
    });
  });

  return {
    reiniciar() {
      elegida = null;
      archivo.value = '';
      miniatura.hidden = true;
      miniatura.removeAttribute('src');
      textoDrop.textContent = textoInicial;
      generar.disabled = true;
      colores.value = String(OPCIONES_POR_DEFECTO.colores);
      suavizado.value = String(OPCIONES_POR_DEFECTO.suavizado);
      porId('coloresOut').textContent = colores.value;
      porId('suavizadoOut').textContent = suavizado.value;
    },
  };
}

function nombreLegible(archivo: string): string {
  const base = archivo
    // eslint-disable-next-line no-control-regex -- los caracteres de control invalidan el XML del SVG
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  return base ? base.slice(0, 60) : 'Lámina sin nombre';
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
