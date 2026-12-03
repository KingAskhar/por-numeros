/**
 * Movimiento reducido: solo si la persona apagó «Animaciones» en la configuración de la app (que
 * marca `data-movimiento="reducido"` en <html>). El ajuste del sistema no se consulta: muchas
 * tablets lo activan con el ahorro de energía y la app quedaba sin animaciones (decidido con el
 * usuario el 3 de diciembre de 2026).
 */
export const movimientoReducido = (): boolean => document.documentElement.dataset.movimiento === 'reducido';
