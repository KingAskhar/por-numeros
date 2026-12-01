import { DIFICULTADES, type Dificultad } from '../types';

export type Tema = 'sistema' | 'claro' | 'oscuro';

export interface Preferencias {
  vibracion: boolean;
  sonido: boolean;
  animaciones: boolean;
  tema: Tema;
  /** gris más oscuro para las zonas del color elegido (útil con muchos colores parecidos) */
  resaltadoFuerte: boolean;
  guiaVista: boolean;
  /** última dificultad usada, para proponerla en la próxima lámina */
  dificultad: Dificultad;
}

export const PREFERENCIAS_POR_DEFECTO: Preferencias = {
  vibracion: true,
  sonido: true,
  animaciones: true,
  tema: 'sistema',
  resaltadoFuerte: false,
  guiaVista: false,
  dificultad: 'media',
};

const CLAVE = 'por-numeros:preferencias';
const TEMAS: Tema[] = ['sistema', 'claro', 'oscuro'];

/** Lee las preferencias de este dispositivo; si no hay o están dañadas, usa las de fábrica. */
export function leerPreferencias(): Preferencias {
  let crudo: Record<string, unknown> = {};
  try {
    crudo = JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Record<string, unknown>;
  } catch {
    crudo = {};
  }
  const d = PREFERENCIAS_POR_DEFECTO;
  const booleano = (v: unknown, def: boolean): boolean => (typeof v === 'boolean' ? v : def);
  return {
    vibracion: booleano(crudo.vibracion, d.vibracion),
    sonido: booleano(crudo.sonido, d.sonido),
    animaciones: booleano(crudo.animaciones, d.animaciones),
    tema: TEMAS.includes(crudo.tema as Tema) ? (crudo.tema as Tema) : d.tema,
    resaltadoFuerte: booleano(crudo.resaltadoFuerte, d.resaltadoFuerte),
    guiaVista: booleano(crudo.guiaVista, d.guiaVista),
    dificultad: DIFICULTADES.includes(crudo.dificultad as Dificultad)
      ? (crudo.dificultad as Dificultad)
      : d.dificultad,
  };
}

export function guardarPreferencias(p: Preferencias): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(p));
  } catch (e) {
    console.warn('No se pudieron guardar las preferencias', e);
  }
}
