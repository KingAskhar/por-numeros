import type { Lamina } from '../types';
import { porId } from './dom';
import { preferencias } from './preferencias';

/**
 * Herramientas del modo desarrollador (Configuración: tocar 7 veces la versión), para probar
 * láminas sin pintarlas zona por zona: varita sin límite y «Pintar todo». Fuera de ese modo los
 * botones quedan ocultos.
 */
export interface AccionesDesarrollador {
  varita: () => void;
  pintarTodo: () => void;
}

/** Muestra los botones que correspondan según las preferencias y los conecta; se quitan con la señal. */
export function conectarDesarrollador(a: AccionesDesarrollador, senal: AbortSignal): void {
  const p = preferencias();
  const varita = porId('zVarita');
  const todo = porId('zPintarTodo');
  varita.hidden = !(p.desarrollador && p.varitaInfinita);
  todo.hidden = !(p.desarrollador && p.pintarTodo);
  varita.addEventListener('click', a.varita, { signal: senal });
  todo.addEventListener('click', a.pintarTodo, { signal: senal });
}

/** Zonas sin pintar del color `color`, o de todos los colores si `color` es -1. */
export function zonasPendientes(lamina: Lamina, rellenas: Uint8Array, color: number): number[] {
  const out: number[] = [];
  for (let z = 0; z < rellenas.length; z++) {
    if (!rellenas[z] && (color < 0 || lamina.colorDeZona[z] === color)) out.push(z);
  }
  return out;
}
