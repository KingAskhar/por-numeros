import type { Dificultad, Etapa, Lamina, Opciones, RGB } from '../types';
import { coloresAutomaticos } from './autocolor';
import { luminancia, rgbaALab } from './color';
import { trazarContornos } from './contours';
import { transformadaDistancia } from './distance';
import { bilateral, mayoria } from './filters';
import { calcularEtiquetas } from './labels';
import { asignar } from './quantize';
import { componentes, fusionar } from './regions';
import { mulberry32, SEMILLA } from './rng';

/**
 * Súbelo cada vez que un cambio altere el resultado del pipeline:
 * el progreso guardado depende de que los ids de zona no cambien.
 * v1 → migración a TypeScript (bilateral en lugar de desenfoque gaussiano).
 * v2 → colores automáticos (ΔE2000) y dificultad en lugar de colores + detalle.
 */
export const VERSION_PIPELINE = 2;

export interface ParametrosDificultad {
  /** lado mayor de la resolución de trabajo, en px */
  lado: number;
  /** área mínima de una zona, en px de trabajo */
  areaMin: number;
  /** tonos más parecidos que esto (ΔE2000) son un mismo color */
  umbralDeltaE: number;
  /** un color debe cubrir al menos esta fracción de la imagen */
  fraccionMinima: number;
  /** radio del filtro bilateral */
  suavizado: number;
}

export const DIFICULTAD: Record<Dificultad, ParametrosDificultad> = {
  facil: { lado: 480, areaMin: 70, umbralDeltaE: 11, fraccionMinima: 0.004, suavizado: 2 },
  media: { lado: 640, areaMin: 40, umbralDeltaE: 7.5, fraccionMinima: 0.0015, suavizado: 1.5 },
  dificil: { lado: 800, areaMin: 26, umbralDeltaE: 5, fraccionMinima: 0.0006, suavizado: 1 },
  experto: { lado: 960, areaMin: 18, umbralDeltaE: 3.5, fraccionMinima: 0.0002, suavizado: 0.5 },
};

const LADO_PANTALLA = 1920;
const RADIO_DELGADA = 1.6;

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export const parametros = (d: Dificultad): ParametrosDificultad => DIFICULTAD[d] ?? DIFICULTAD.media;

/** Resolución de trabajo para una imagen fuente y una dificultad (nunca agranda la imagen). */
export function dimensionesTrabajo(ancho: number, alto: number, d: Dificultad): { W: number; H: number } {
  const sc = Math.min(1, parametros(d).lado / Math.max(ancho, alto));
  return { W: Math.max(8, Math.round(ancho * sc)), H: Math.max(8, Math.round(alto * sc)) };
}

/** K: píxeles de pantalla por píxel de trabajo. */
export const escalaPantalla = (W: number, H: number): number =>
  clamp(Math.floor(LADO_PANTALLA / Math.max(W, H)), 2, 4);

/**
 * Imagen ya escalada a W×H sobre fondo blanco → Lámina.
 * Función pura y determinista (semilla fija, mismo orden de operaciones).
 */
export function procesar(
  px: Uint8ClampedArray,
  W: number,
  H: number,
  opciones: Opciones,
  alProgreso: (etapa: Etapa) => void = () => {},
): Lamina {
  const n = W * H;
  const params = parametros(opciones.dificultad);
  const { areaMin } = params;

  alProgreso('preparando');
  const suave = bilateral(px, W, H, params.suavizado);

  alProgreso('agrupando');
  const lab = rgbaALab(suave, n);
  const centros = coloresAutomaticos(lab, n, params, mulberry32(SEMILLA));
  const kReal = centros.cL.length;
  let etiqueta = asignar(lab, n, centros);

  alProgreso('separando');
  etiqueta = mayoria(etiqueta, W, H, kReal);
  etiqueta = mayoria(etiqueta, W, H, kReal);
  const pequena = (area: number): boolean => area < areaMin;
  const delgada = (area: number, radio: number): boolean => radio < RADIO_DELGADA && area < areaMin * 5;
  etiqueta = fusionar(etiqueta, W, H, pequena, false, 12);
  etiqueta = fusionar(etiqueta, W, H, delgada, true, 4);
  etiqueta = fusionar(etiqueta, W, H, pequena, false, 6);

  alProgreso('numerando');
  const cc = componentes(etiqueta, W, H);
  const dist = transformadaDistancia(cc.zona, W, H);
  const { etiquetas, bbox } = calcularEtiquetas(cc.zona, dist, W, H, cc.total);
  const { paleta, remap } = calcularPaleta(suave, etiqueta, n, kReal);
  const colorDeZona = new Int32Array(cc.total);
  for (let z = 0; z < cc.total; z++) colorDeZona[z] = remap[cc.color[z]];
  const totalPorColor = new Int32Array(paleta.length);
  for (let z = 0; z < cc.total; z++) totalPorColor[colorDeZona[z]]++;

  alProgreso('trazando');
  const contornos = trazarContornos(cc.zona, W, H, cc.total);

  return {
    ancho: W,
    alto: H,
    escala: escalaPantalla(W, H),
    paleta,
    zonaDePixel: cc.zona,
    colorDeZona,
    etiquetas,
    bbox,
    totalPorColor,
    areaDeZona: cc.area,
    contornos,
    versionPipeline: VERSION_PIPELINE,
  };
}

/** Color promedio RGB de cada grupo, ordenado de oscuro a claro, sin grupos vacíos. */
function calcularPaleta(
  px: Uint8ClampedArray,
  etiqueta: Int32Array,
  n: number,
  k: number,
): { paleta: RGB[]; remap: Int32Array } {
  const suma = new Float64Array(k * 4);
  for (let p = 0, j = 0; p < n; p++, j += 4) {
    const q = etiqueta[p] * 4;
    suma[q] += px[j];
    suma[q + 1] += px[j + 1];
    suma[q + 2] += px[j + 2];
    suma[q + 3]++;
  }
  const grupos: { c: number; rgb: RGB }[] = [];
  for (let c = 0; c < k; c++) {
    const cnt = suma[c * 4 + 3];
    if (cnt > 0) {
      grupos.push({
        c,
        rgb: [
          Math.round(suma[c * 4] / cnt),
          Math.round(suma[c * 4 + 1] / cnt),
          Math.round(suma[c * 4 + 2] / cnt),
        ],
      });
    }
  }
  grupos.sort((a, b) => luminancia(a.rgb) - luminancia(b.rgb) || a.c - b.c);
  const remap = new Int32Array(k).fill(-1);
  grupos.forEach((g, i) => (remap[g.c] = i));
  return { paleta: grupos.map((g) => g.rgb), remap };
}

/** Arreglos de la lámina que se pueden transferir del worker sin copiarlos. */
export function transferibles(l: Lamina): Transferable[] {
  const c = l.contornos;
  return [
    l.zonaDePixel.buffer,
    l.colorDeZona.buffer,
    l.etiquetas.x.buffer,
    l.etiquetas.y.buffer,
    l.etiquetas.radio.buffer,
    l.bbox.buffer,
    l.totalPorColor.buffer,
    l.areaDeZona.buffer,
    c.puntos.buffer,
    c.inicioCadena.buffer,
    c.zonaA.buffer,
    c.zonaB.buffer,
    c.bboxCadena.buffer,
    c.refsZona.buffer,
    c.inicioZona.buffer,
  ];
}
