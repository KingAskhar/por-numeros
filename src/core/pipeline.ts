import type { Detalle, Etapa, Lamina, Opciones, RGB } from '../types';
import { luminancia, rgbaALab } from './color';
import { trazarContornos } from './contours';
import { transformadaDistancia } from './distance';
import { bilateral, mayoria } from './filters';
import { calcularEtiquetas } from './labels';
import { asignar, fusionarCentrosCercanos, kmeans } from './quantize';
import { componentes, fusionar } from './regions';
import { mulberry32, SEMILLA } from './rng';

/**
 * Súbelo cada vez que un cambio altere el resultado del pipeline:
 * el progreso guardado depende de que los ids de zona no cambien.
 * v1 → migración a TypeScript (bilateral en lugar de desenfoque gaussiano).
 */
export const VERSION_PIPELINE = 1;

export const DETALLES: Record<Detalle, { lado: number; areaMin: number }> = {
  bajo: { lado: 320, areaMin: 40 },
  medio: { lado: 480, areaMin: 30 },
  alto: { lado: 640, areaMin: 24 },
  maximo: { lado: 800, areaMin: 18 },
};

const LADO_PANTALLA = 1920;
const RADIO_DELGADA = 1.6;
/** Colores más cercanos que esto (ΔE76) se consideran el mismo. */
const DELTA_E_MISMO_COLOR = 4;

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** Resolución de trabajo para una imagen fuente y un nivel de detalle. */
export function dimensionesTrabajo(ancho: number, alto: number, detalle: Detalle): { W: number; H: number } {
  const sc = DETALLES[detalle].lado / Math.max(ancho, alto);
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
  const { areaMin } = DETALLES[opciones.detalle] ?? DETALLES.medio;

  alProgreso('preparando');
  const suave = bilateral(px, W, H, clamp(opciones.suavizado, 0, 3));

  alProgreso('agrupando');
  const lab = rgbaALab(suave, n);
  const k = clamp(Math.round(opciones.colores), 2, 64);
  const centros = fusionarCentrosCercanos(kmeans(lab, n, k, mulberry32(SEMILLA)), DELTA_E_MISMO_COLOR);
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
