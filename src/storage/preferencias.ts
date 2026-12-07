export type Tema = 'sistema' | 'claro' | 'oscuro';
/** Fondo detrás de la lámina: el del tema con puntos, o blanco liso. */
export type FondoTablero = 'puntos' | 'blanco';

export interface Preferencias {
  vibracion: boolean;
  sonido: boolean;
  animaciones: boolean;
  tema: Tema;
  fondoTablero: FondoTablero;
  /** gris más oscuro para las zonas del color elegido (útil con muchos colores parecidos) */
  resaltadoFuerte: boolean;
  guiaVista: boolean;
  /** modo desarrollador (se activa y desactiva tocando 7 veces la versión en Configuración) */
  desarrollador: boolean;
  /** desarrollador: varita sin límite que pinta todas las zonas del número elegido */
  varitaInfinita: boolean;
  /** desarrollador: botón que termina la lámina de un toque */
  pintarTodo: boolean;
}

export const PREFERENCIAS_POR_DEFECTO: Preferencias = {
  vibracion: true,
  sonido: true,
  animaciones: true,
  tema: 'sistema',
  fondoTablero: 'puntos',
  resaltadoFuerte: false,
  guiaVista: false,
  desarrollador: false,
  varitaInfinita: true,
  pintarTodo: true,
};

const CLAVE = 'por-numeros:preferencias';
const TEMAS: Tema[] = ['sistema', 'claro', 'oscuro'];
const FONDOS: FondoTablero[] = ['puntos', 'blanco'];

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
    fondoTablero: FONDOS.includes(crudo.fondoTablero as FondoTablero)
      ? (crudo.fondoTablero as FondoTablero)
      : d.fondoTablero,
    resaltadoFuerte: booleano(crudo.resaltadoFuerte, d.resaltadoFuerte),
    guiaVista: booleano(crudo.guiaVista, d.guiaVista),
    desarrollador: booleano(crudo.desarrollador, d.desarrollador),
    varitaInfinita: booleano(crudo.varitaInfinita, d.varitaInfinita),
    pintarTodo: booleano(crudo.pintarTodo, d.pintarTodo),
  };
}

export function guardarPreferencias(p: Preferencias): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(p));
  } catch (e) {
    console.warn('No se pudieron guardar las preferencias', e);
  }
}
