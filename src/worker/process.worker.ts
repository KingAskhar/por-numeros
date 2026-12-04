import { dificultadAutomatica, TOPE_COLORES_AUTO } from '../core/dificultad';
import { dimensionesTrabajo, procesar, transferibles } from '../core/pipeline';
import { rasterizar, vistaPrevia } from './previa';
import type { Etapa, MensajeAlWorker, MensajeDelWorker } from '../types';

// Tipado como Worker para usar postMessage con transferibles sin mezclar las libs DOM y WebWorker.
const ambito = self as unknown as Worker;

const enviar = (m: MensajeDelWorker, transferir: Transferable[] = []): void =>
  ambito.postMessage(m, transferir);

ambito.onmessage = async (ev: MessageEvent<MensajeAlWorker>) => {
  const { id, imagen, opciones, colores } = ev.data;
  try {
    const bmp = await createImageBitmap(imagen);
    // Vista previa pequeña: ¿es un dibujo en blanco y negro? Entonces se procesa más grande.
    const previa = vistaPrevia(bmp);
    const auto = opciones.dificultad === 'auto';
    const dificultad =
      opciones.dificultad === 'auto'
        ? dificultadAutomatica(previa.px, previa.W, previa.H)
        : opciones.dificultad;
    const { W, H } = dimensionesTrabajo(bmp.width, bmp.height, dificultad, previa.esDibujo);
    const px = rasterizar(bmp, W, H);
    bmp.close();
    let guia: Uint8ClampedArray | null = null;
    if (colores && previa.esDibujo) {
      const bmpColores = await createImageBitmap(colores);
      guia = rasterizar(bmpColores, W, H);
      bmpColores.close();
    }

    const inicio = performance.now();
    let marca = inicio;
    let etapaActual: Etapa | null = null;
    const medir = (): void => {
      if (import.meta.env.DEV && etapaActual) {
        console.info(`[pipeline] ${etapaActual}: ${(performance.now() - marca).toFixed(0)} ms`);
      }
      marca = performance.now();
    };
    const lamina = procesar(
      px,
      W,
      H,
      { ...opciones, dificultad },
      (etapa) => {
        medir();
        etapaActual = etapa;
        enviar({ tipo: 'progreso', id, etapa });
      },
      auto ? TOPE_COLORES_AUTO : Infinity,
      guia,
    );
    medir();
    if (import.meta.env.DEV) {
      console.info(
        `[pipeline] total ${(performance.now() - inicio).toFixed(0)} ms, ${dificultad}, ${W}×${H}, ${lamina.colorDeZona.length} zonas, ${lamina.paleta.length} colores`,
      );
    }
    enviar({ tipo: 'listo', id, lamina }, transferibles(lamina));
  } catch (e) {
    enviar({ tipo: 'error', id, mensaje: e instanceof Error ? e.message : String(e) });
  }
};
