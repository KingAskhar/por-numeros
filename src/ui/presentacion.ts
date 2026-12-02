import { prefiereMenosMovimiento } from './dom';

const DURACION_MS = 1300;
const SALIDA_MS = 450;

let avisar: () => void = () => {};
/** Se cumple cuando la presentación ya no tapa la pantalla (la guía inicial la espera). */
export const presentacionTerminada = new Promise<void>((res) => (avisar = res));

/**
 * Presentación al abrir la app: los cuadros del logo se pintan uno a uno y todo se desvanece.
 * Con movimiento reducido se quita de inmediato.
 */
export function mostrarPresentacion(): void {
  const p = document.getElementById('presentacion');
  if (!p || prefiereMenosMovimiento()) {
    p?.remove();
    avisar();
    return;
  }
  window.setTimeout(() => {
    p.classList.add('saliendo');
    window.setTimeout(() => {
      p.remove();
      avisar();
    }, SALIDA_MS);
  }, DURACION_MS);
}
