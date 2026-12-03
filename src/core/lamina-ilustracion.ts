import type { Etapa, OpcionesProceso } from '../types';
import { armarLamina } from './armar';
import { rgbaALab, type ImagenLab } from './color';
import { bilateral, mayoria } from './filters';
import { asignarPlanos, type ColoresPlanos } from './ilustracion';
import { lineasParejas, rellenarInciertos } from './ilustracion-bordes';
import type { LaminaSinVersion } from './lamina-dibujo';
import { calcularPaleta } from './paleta';
import type { ParametrosDificultad } from './pipeline';
import { componentes, fusionar } from './regions';
import { detectarTinta } from './tinta';

const RADIO_DELGADA = 1.6;
const RADIO_HALO = 2.6;
const AREA_HALO = 3;
/** Suavizado máximo: los colores ya son planos, solo hay que calmar el ruido de compresión. */
const SUAVIZADO_MAX = 1;

/**
 * Ilustración de colores planos (anime, caricatura, logo) → lámina.
 *
 * Los colores son los planos de la imagen; los tonos intermedios del borde se reparten entre las
 * zonas vecinas (sin tiras pegadas a las líneas); las zonas grandes no se cortan en piezas, y las
 * líneas del dibujo se vuelven a trazar con un grosor parejo. Función pura y determinista.
 */
export function procesarIlustracion(
  px: Uint8ClampedArray,
  labOriginal: ImagenLab,
  W: number,
  H: number,
  planos: ColoresPlanos,
  params: ParametrosDificultad,
  opciones: OpcionesProceso,
  alProgreso: (etapa: Etapa) => void,
  topeColores: number,
): LaminaSinVersion {
  const n = W * H;
  const { areaMin } = params;
  const k = planos.cL.length;

  alProgreso('agrupando');
  const suave = bilateral(px, W, H, Math.min(SUAVIZADO_MAX, params.suavizado));
  const lab = rgbaALab(suave, n);
  const tinta = opciones.lineasImpresas
    ? detectarTinta(labOriginal.L, W, H)
    : { trazo: new Uint8Array(n), opacidad: new Uint8Array(n), fraccion: 0 };
  const decidida = asignarPlanos(lab, n, planos, tinta.trazo);
  const dudosa = new Uint8Array(n);
  for (let p = 0; p < n; p++) dudosa[p] = decidida[p] < 0 ? 1 : 0;
  let etiqueta = rellenarInciertos(decidida, lab, planos, tinta.trazo, W, H);

  alProgreso('separando');
  etiqueta = mayoria(etiqueta, W, H, k);
  etiqueta = mayoria(etiqueta, W, H, k);
  const pequena = (area: number): boolean => area < areaMin;
  const delgada = (area: number, radio: number): boolean => radio < RADIO_DELGADA && area < areaMin * 5;
  const halo = (area: number, radio: number): boolean => radio < RADIO_HALO && area < areaMin * AREA_HALO;
  etiqueta = fusionar(etiqueta, W, H, pequena, false, 12);
  etiqueta = fusionar(etiqueta, W, H, delgada, true, 4);
  etiqueta = fusionar(etiqueta, W, H, halo, true, 3);
  etiqueta = fusionar(etiqueta, W, H, pequena, false, 6);

  // Sin cortes en piezas: en una ilustración, una zona plana grande (el pelo) es una sola zona.
  const cc = componentes(etiqueta, W, H);
  const base = calcularPaleta(suave, etiqueta, n, k, dudosa);
  const lineas = tinta.fraccion > 0 ? lineasParejas(tinta.opacidad, W, H) : tinta.opacidad;
  return armarLamina(cc, W, H, lab, base, lineas, params, opciones, alProgreso, topeColores);
}
