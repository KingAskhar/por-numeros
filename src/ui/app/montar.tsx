import { render } from 'preact';
import type { Opciones } from '../../types';
import { porId } from '../dom';
import type { ImagenElegida } from '../imagen';
import { Biblioteca } from './Biblioteca';
import { Configuracion } from './Configuracion';
import { Inicio, type VistaInicio } from './Inicio';
import { NuevaLamina } from './NuevaLamina';

/** Contenedor de las pantallas de menú (todo menos el tablero de juego). */
const raiz = (): HTMLElement => porId('pantallas');

export function montarInicio(vista: VistaInicio, alEliminado: (id: string) => void): void {
  render(<Inicio key={vista} vista={vista} alEliminado={alEliminado} />, raiz());
}

export function montarNuevaLamina(
  alGenerar: (imagen: ImagenElegida, opciones: Opciones) => void,
  idObra?: string,
): void {
  render(<NuevaLamina key={idObra ?? 'propia'} alGenerar={alGenerar} idObra={idObra} />, raiz());
}

export function montarBiblioteca(): void {
  render(<Biblioteca />, raiz());
}

export function montarConfiguracion(): void {
  render(<Configuracion />, raiz());
}

/** Desmonta la pantalla de menú actual (al entrar al juego). */
export function desmontarMenu(): void {
  render(null, raiz());
}
