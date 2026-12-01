import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Haptics } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { descargar } from '../render/export';

/** true dentro del APK (Capacitor); false en el navegador. */
export const esNativo = (): boolean => Capacitor.isNativePlatform();

/** Vibración: el motor nativo en el APK, `navigator.vibrate` en el navegador. */
export function vibrarDispositivo(ms: number): void {
  if (esNativo()) {
    void Haptics.vibrate({ duration: ms }).catch(() => undefined);
  } else if ('vibrate' in navigator) {
    navigator.vibrate(ms);
  }
}

function aBase64(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const lector = new FileReader();
    lector.onload = () => res(String(lector.result).split(',')[1] ?? '');
    lector.onerror = () => rej(lector.error ?? new Error('No se pudo leer el archivo'));
    lector.readAsDataURL(blob);
  });
}

/**
 * Guarda un archivo generado por la app. En el navegador lo descarga; en el APK (donde
 * las descargas de la WebView no funcionan) lo escribe en la caché y abre el menú de
 * compartir de Android, desde donde se puede guardar en la galería, Drive, WhatsApp, etc.
 */
export async function guardarArchivo(blob: Blob, nombre: string): Promise<void> {
  if (!esNativo()) {
    descargar(blob, nombre);
    return;
  }
  const { uri } = await Filesystem.writeFile({
    path: nombre,
    data: await aBase64(blob),
    directory: Directory.Cache,
  });
  try {
    await Share.share({ title: nombre, files: [uri] });
  } catch (e) {
    // Cerrar el menú de compartir sin elegir nada también llega como error: no es un fallo.
    if (!/cancel/i.test(String(e))) throw e;
  }
}

/**
 * Comparte un archivo con el menú del sistema: en el APK, el de Android; en el navegador,
 * `navigator.share` si puede compartir archivos; si no, lo descarga.
 */
export async function compartirArchivo(blob: Blob, nombre: string, texto: string): Promise<void> {
  if (esNativo()) {
    const { uri } = await Filesystem.writeFile({
      path: nombre,
      data: await aBase64(blob),
      directory: Directory.Cache,
    });
    try {
      await Share.share({ title: nombre, text: texto, files: [uri] });
    } catch (e) {
      if (!/cancel/i.test(String(e))) throw e;
    }
    return;
  }
  const archivo = new File([blob], nombre, { type: blob.type });
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], text: texto });
    } catch (e) {
      if ((e as DOMException).name !== 'AbortError') throw e;
    }
    return;
  }
  descargar(blob, nombre);
}

/**
 * Botón «atrás» de Android: cierra el diálogo abierto, vuelve a la pantalla anterior o,
 * desde el inicio, sale de la app.
 */
export function conectarBotonAtras(): void {
  if (!esNativo()) return;
  void App.addListener('backButton', () => {
    const dialogo = document.querySelector<HTMLDialogElement>('dialog[open]');
    if (dialogo) {
      dialogo.close();
      return;
    }
    const enInicio = location.hash === '' || location.hash === '#/' || location.hash === '#';
    if (enInicio) void App.exitApp();
    else location.hash = '#/';
  });
}
