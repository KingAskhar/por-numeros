import { useEffect, useState } from 'preact/hooks';
import { guardarPreferencias, leerPreferencias, type Preferencias } from '../storage/preferencias';

let actuales: Preferencias = leerPreferencias();
const oyentes = new Set<(p: Preferencias) => void>();

export const preferencias = (): Preferencias => actuales;

/** Refleja tema, animaciones y fondo del tablero en <html> para que el CSS y el lienzo los respeten. */
export function aplicarPreferencias(p: Preferencias = actuales): void {
  const raiz = document.documentElement;
  if (p.tema === 'sistema') delete raiz.dataset.theme;
  else raiz.dataset.theme = p.tema === 'claro' ? 'light' : 'dark';
  if (p.animaciones) delete raiz.dataset.movimiento;
  else raiz.dataset.movimiento = 'reducido';
  if (p.fondoTablero === 'blanco') raiz.dataset.fondo = 'blanco';
  else delete raiz.dataset.fondo;
}

export function cambiarPreferencias(cambios: Partial<Preferencias>): void {
  actuales = { ...actuales, ...cambios };
  guardarPreferencias(actuales);
  aplicarPreferencias(actuales);
  for (const o of oyentes) o(actuales);
}

/** Hook de Preact: las preferencias actuales, actualizadas al cambiar. */
export function usePreferencias(): Preferencias {
  const [p, setP] = useState(actuales);
  useEffect(() => {
    oyentes.add(setP);
    return () => {
      oyentes.delete(setP);
    };
  }, []);
  return p;
}
