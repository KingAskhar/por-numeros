import type { Etapa, OpcionesProceso, RGB } from '../types';
import { calcularBloques } from './bloques';
import type { ImagenLab } from './color';
import { trazarContornos } from './contours';
import { transformadaDistancia } from './distance';
import { calcularEtiquetas } from './labels';
import type { LaminaSinVersion } from './lamina-dibujo';
import { numerarConTope } from './numeracion';
import type { ParametrosDificultad } from './pipeline';

export interface ZonasFinales {
  /** id de zona por píxel */
  zona: Int32Array;
  /** grupo de color (antes de numerar) de cada zona */
  color: Int32Array;
  total: number;
}

/**
 * Último tramo común de fotos e ilustraciones: posición de los números, bloques, numeración con
 * tope y contornos. Función pura y determinista.
 */
export function armarLamina(
  zonas: ZonasFinales,
  W: number,
  H: number,
  lab: ImagenLab,
  base: { paleta: RGB[]; remap: Int32Array },
  tinta: Uint8Array,
  params: ParametrosDificultad,
  opciones: OpcionesProceso,
  alProgreso: (etapa: Etapa) => void,
  topeColores: number,
): LaminaSinVersion {
  const n = W * H;
  const R = zonas.total;
  alProgreso('numerando');
  const dist = transformadaDistancia(zonas.zona, W, H);
  const { etiquetas, bbox } = calcularEtiquetas(zonas.zona, dist, W, H, R);
  const areaDeZona = new Int32Array(R);
  for (let p = 0; p < n; p++) areaDeZona[zonas.zona[p]]++;
  const bloques = calcularBloques(lab, zonas.zona, R, W, H, opciones.porBloques ? params.bloques : 1);
  // Sin bloques, el tope se aplica a la lámina entera (equivale a un solo bloque grande).
  const tope = opciones.porBloques ? params.numerosPorBloque : params.numerosPorBloque * params.bloques;
  const numeracion = numerarConTope(
    base.paleta,
    base.remap,
    zonas.color,
    bloques.bloqueDeZona,
    areaDeZona,
    tope,
    topeColores,
  );
  const totalPorColor = new Int32Array(numeracion.paleta.length);
  for (let z = 0; z < R; z++) totalPorColor[numeracion.colorDeZona[z]]++;

  alProgreso('trazando');
  const contornos = trazarContornos(zonas.zona, W, H, R);

  return {
    ancho: W,
    alto: H,
    paleta: numeracion.paleta,
    zonaDePixel: zonas.zona,
    colorDeZona: numeracion.colorDeZona,
    bloqueDeColor: numeracion.bloqueDeColor,
    tinta,
    esDibujo: false,
    etiquetas,
    bbox,
    totalPorColor,
    areaDeZona,
    contornos,
  };
}
