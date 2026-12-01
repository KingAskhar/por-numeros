import type { Dificultad } from '../../types';

export const NOMBRE_DIFICULTAD: Record<Dificultad, string> = {
  facil: 'Fácil',
  media: 'Media',
  dificil: 'Difícil',
  experto: 'Experto',
};

export const DESCRIPCION_DIFICULTAD: Record<Dificultad, string> = {
  facil: 'Zonas grandes y pocos colores. Para relajarse.',
  media: 'Buen equilibrio entre detalle y tiempo.',
  dificil: 'Zonas más pequeñas y colores más finos.',
  experto: 'Casi idéntica a la original: muchos colores y zonas.',
};

/** Puntos que representan el nivel (1 a 4) en las tarjetas de dificultad. */
export const NIVEL_DIFICULTAD: Record<Dificultad, number> = { facil: 1, media: 2, dificil: 3, experto: 4 };
