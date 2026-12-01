import { vibrarDispositivo } from './nativo';
import { movimientoReducido } from '../render/movimiento';
import { preferencias } from './preferencias';
/** Busca un elemento por id y falla con un mensaje claro si no existe. */
export function porId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Falta el elemento #${id}`);
  return el as T;
}

/** Espera al siguiente cuadro para que la interfaz alcance a pintarse. */
export const cuadro = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));

export function ocupado(visible: boolean, texto?: string): void {
  porId('ocupado').hidden = !visible;
  if (texto) porId('textoOcupado').textContent = texto;
}

export const prefiereMenosMovimiento = movimientoReducido;

export function vibrar(ms: number): void {
  if (preferencias().vibracion) vibrarDispositivo(ms);
}

export function formatoDuracion(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 1) return 'menos de un minuto';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h ${min % 60} min`;
}
