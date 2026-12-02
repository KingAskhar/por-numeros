import { porId } from './dom';

export type Pantalla = 'menu' | 'juego';

/** Muestra el menú (pantallas de Preact) o el tablero, y las acciones de la barra que corresponden. */
export function mostrarPantalla(p: Pantalla): void {
  porId('pantallas').hidden = p !== 'menu';
  porId('juego').hidden = p !== 'juego';
  porId('bandeja').hidden = p !== 'juego';
  porId('accionesJuego').hidden = p !== 'juego';
  porId('navegacion').hidden = p !== 'menu';
}

export type Seccion = 'subidos' | 'biblioteca' | 'proceso' | 'configuracion';

/** Marca la sección activa en la barra de navegación de abajo. */
export function marcarSeccion(s: Seccion | null): void {
  for (const a of porId('navegacion').querySelectorAll<HTMLElement>('a[data-seccion]')) {
    if (a.dataset.seccion === s) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

export function mostrarProgreso(texto: string): void {
  porId('progreso').textContent = texto;
}

export type TipoDescarga = 'svg' | 'pdf' | 'lamina' | 'resultado' | 'copia';

/** Abre la hoja de descargas y resuelve con la opción elegida (o null si se cancela). */
export function elegirDescarga(): Promise<TipoDescarga | null> {
  const dlg = porId<HTMLDialogElement>('dlgDescargas');
  return new Promise((res) => {
    dlg.addEventListener(
      'close',
      () => {
        const v = dlg.returnValue;
        res(v === 'svg' || v === 'pdf' || v === 'lamina' || v === 'resultado' || v === 'copia' ? v : null);
      },
      { once: true },
    );
    dlg.returnValue = '';
    dlg.showModal();
  });
}
