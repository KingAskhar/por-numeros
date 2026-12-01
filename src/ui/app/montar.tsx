import { render } from 'preact';
import type { Opciones } from '../../types';
import { porId } from '../dom';
import type { ImagenElegida } from '../imagen';
import { Configuracion } from './Configuracion';
import { Inicio } from './Inicio';
import { NuevaLamina } from './NuevaLamina';

/** Contenedor de las pantallas de menú (todo menos el tablero de juego). */
const raiz = (): HTMLElement => porId('pantallas');

export function montarInicio(alEliminado: (id: string) => void): void {
  render(<Inicio alEliminado={alEliminado} />, raiz());
}

export function montarNuevaLamina(alGenerar: (imagen: ImagenElegida, opciones: Opciones) => void): void {
  render(<NuevaLamina alGenerar={alGenerar} />, raiz());
}

export function montarConfiguracion(): void {
  render(<Configuracion />, raiz());
}

/** Desmonta la pantalla de menú actual (al entrar al juego). */
export function desmontarMenu(): void {
  render(null, raiz());
}
