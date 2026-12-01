/**
 * Movimiento reducido: lo pide el sistema operativo o la persona desactivó las animaciones
 * en la configuración de la app (que marca `data-movimiento="reducido"` en <html>).
 */
export const movimientoReducido = (): boolean =>
  document.documentElement.dataset.movimiento === 'reducido' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
