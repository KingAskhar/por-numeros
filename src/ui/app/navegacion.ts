/** Ruta anterior dentro de la app (la registra el enrutador de `main.ts`). */
let anterior: string | null = null;

export function registrarRutaAnterior(hash: string | null): void {
  anterior = hash;
}

export const rutaAnterior = (): string | null => anterior;

/**
 * Para los enlaces «Volver»: si se llegó desde otra pantalla de la app, vuelve a esa
 * (con el historial, así no se pierde nada); si no, sigue el enlace normal.
 */
export function volverAtras(e: Event): void {
  if (anterior === null || anterior === location.hash) return;
  e.preventDefault();
  history.back();
}
