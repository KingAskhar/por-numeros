import type { Viewport } from '../render/viewport';
import { porId } from './dom';

const ZOOM_PASO = 1.5;
const DESPLAZAMIENTO_TECLA = 60;

export interface AccionesControles {
  /** cambia al color anterior (-1) o al siguiente (+1) */
  cambiarColor: (paso: number) => void;
  lupa: () => void;
  descargar: () => void;
  /** la pantalla se ocultó (guardar) o volvió a verse (reanudar el tiempo) */
  alOcultar: () => void;
  alMostrar: () => void;
}

/**
 * Botones de zoom y ayuda, atajos de teclado, guardado al ocultar la pantalla y reencuadre al
 * cambiar el ancho. Todo se quita con la señal; devuelve una función para soltar el observador.
 */
export function conectarControles(
  vista: Viewport,
  contenedor: HTMLElement,
  a: AccionesControles,
  senal: AbortSignal,
): () => void {
  const op = { signal: senal };
  porId('zMas').addEventListener('click', () => vista.zoomCentro(ZOOM_PASO), op);
  porId('zMenos').addEventListener('click', () => vista.zoomCentro(1 / ZOOM_PASO), op);
  porId('zAjustar').addEventListener('click', () => vista.ajustar(), op);
  porId('zLupa').addEventListener('click', a.lupa, op);
  porId('btnDescargar').addEventListener('click', a.descargar, op);

  const teclas: Record<string, () => void> = {
    '+': () => vista.zoomCentro(ZOOM_PASO),
    '=': () => vista.zoomCentro(ZOOM_PASO),
    '-': () => vista.zoomCentro(1 / ZOOM_PASO),
    '0': () => vista.ajustar(),
    ArrowLeft: () => vista.desplazar(DESPLAZAMIENTO_TECLA, 0),
    ArrowRight: () => vista.desplazar(-DESPLAZAMIENTO_TECLA, 0),
    ArrowUp: () => vista.desplazar(0, DESPLAZAMIENTO_TECLA),
    ArrowDown: () => vista.desplazar(0, -DESPLAZAMIENTO_TECLA),
    '[': () => a.cambiarColor(-1),
    ']': () => a.cambiarColor(1),
  };
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return; // no robar el zoom del navegador
      if (e.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return;
      const accion = teclas[e.key];
      if (accion) {
        e.preventDefault();
        accion();
      }
    },
    op,
  );

  document.addEventListener(
    'visibilitychange',
    () => (document.visibilityState === 'hidden' ? a.alOcultar() : a.alMostrar()),
    op,
  );

  let anchoPrevio = 0;
  const observador = new ResizeObserver((entradas) => {
    const w = entradas[0].contentRect.width;
    if (Math.abs(w - anchoPrevio) > 1) {
      anchoPrevio = w;
      vista.ajustar();
    }
  });
  observador.observe(contenedor);
  return () => observador.disconnect();
}
