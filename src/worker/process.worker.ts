import { dimensionesTrabajo, procesar, transferibles } from '../core/pipeline';
import type { Etapa, MensajeAlWorker, MensajeDelWorker } from '../types';

// Tipado como Worker para usar postMessage con transferibles sin mezclar las libs DOM y WebWorker.
const ambito = self as unknown as Worker;

const enviar = (m: MensajeDelWorker, transferir: Transferable[] = []): void =>
  ambito.postMessage(m, transferir);

ambito.onmessage = async (ev: MessageEvent<MensajeAlWorker>) => {
  const { id, imagen, opciones } = ev.data;
  try {
    const bmp = await createImageBitmap(imagen);
    const { W, H } = dimensionesTrabajo(bmp.width, bmp.height, opciones.dificultad);
    const lienzo = new OffscreenCanvas(W, H);
    const ctx = lienzo.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('OffscreenCanvas 2D no disponible');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, W, H);
    bmp.close();
    const px = ctx.getImageData(0, 0, W, H).data;

    const inicio = performance.now();
    let marca = inicio;
    let etapaActual: Etapa | null = null;
    const medir = (): void => {
      if (import.meta.env.DEV && etapaActual) {
        console.info(`[pipeline] ${etapaActual}: ${(performance.now() - marca).toFixed(0)} ms`);
      }
      marca = performance.now();
    };
    const lamina = procesar(px, W, H, opciones, (etapa) => {
      medir();
      etapaActual = etapa;
      enviar({ tipo: 'progreso', id, etapa });
    });
    medir();
    if (import.meta.env.DEV) {
      console.info(
        `[pipeline] total ${(performance.now() - inicio).toFixed(0)} ms, ${W}×${H}, ${lamina.colorDeZona.length} zonas`,
      );
    }
    enviar({ tipo: 'listo', id, lamina }, transferibles(lamina));
  } catch (e) {
    enviar({ tipo: 'error', id, mensaje: e instanceof Error ? e.message : String(e) });
  }
};
