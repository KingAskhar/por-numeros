import { porId } from './dom';

const DURACION_MS = 2400;
let temporizador = 0;

/** Muestra un aviso breve en la parte inferior. */
export function aviso(mensaje: string): void {
  const el = porId('aviso');
  el.textContent = mensaje;
  el.classList.add('show');
  window.clearTimeout(temporizador);
  temporizador = window.setTimeout(() => el.classList.remove('show'), DURACION_MS);
}
