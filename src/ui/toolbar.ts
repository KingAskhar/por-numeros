import { porId } from './dom';

export type Pantalla = 'galeria' | 'ajustes' | 'juego';

/** Muestra una pantalla y las acciones de la barra que le corresponden. */
export function mostrarPantalla(p: Pantalla): void {
  porId('galeria').hidden = p !== 'galeria';
  porId('ajustes').hidden = p !== 'ajustes';
  porId('juego').hidden = p !== 'juego';
  porId('bandeja').hidden = p !== 'juego';
  porId('accionesJuego').hidden = p !== 'juego';
  porId('accionesGaleria').hidden = p !== 'galeria';
}

export function mostrarProgreso(porcentaje: number): void {
  porId('progreso').textContent = `${porcentaje} %`;
}

export type TipoDescarga = 'svg' | 'lamina' | 'resultado';

/** Abre la hoja de descargas y resuelve con la opción elegida (o null si se cancela). */
export function elegirDescarga(): Promise<TipoDescarga | null> {
  const dlg = porId<HTMLDialogElement>('dlgDescargas');
  return new Promise((res) => {
    dlg.addEventListener(
      'close',
      () => {
        const v = dlg.returnValue;
        res(v === 'svg' || v === 'lamina' || v === 'resultado' ? v : null);
      },
      { once: true },
    );
    dlg.returnValue = '';
    dlg.showModal();
  });
}
