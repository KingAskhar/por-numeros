import type { Dificultad, Etapa, Lamina, OpcionesProceso, RGB } from '../types';
import { coloresAutomaticos } from './autocolor';
import { calcularBloques } from './bloques';
import { luminancia, rgbaALab } from './color';
import { esDibujoParaColorear } from './dibujo';
import { LADO_DIBUJO, procesarDibujo } from './lamina-dibujo';
import { trazarContornos } from './contours';
import { dividirZonasGrandes } from './dividir';
import { transformadaDistancia } from './distance';
import { bilateral, mayoria } from './filters';
import { calcularEtiquetas } from './labels';
import { asignar } from './quantize';
import { componentes, fusionar } from './regions';
import { numerarConTope } from './numeracion';
import { detectarTinta, quitarTrazos } from './tinta';
import { mulberry32, SEMILLA } from './rng';

/**
 * Súbelo cada vez que un cambio altere el resultado del pipeline:
 * el progreso guardado depende de que los ids de zona no cambien.
 * v1 → migración a TypeScript (bilateral en lugar de desenfoque gaussiano).
 * v2 → colores automáticos (ΔE2000) y dificultad en lugar de colores + detalle.
 * v3 → zonas grandes divididas en piezas y numeración por bloques.
 * v4 → piezas más grandes (menos cortes artificiales).
 * v5 → fusión de halos de borde (franjas angostas por el suavizado).
 * v6 → líneas del dibujo impresas (los trazos oscuros y delgados no son zonas).
 * v7 → dibujos en blanco y negro: zonas entre líneas y colores sugeridos (las fotos no cambian).
 */
export const VERSION_PIPELINE = 7;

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
  /** zonas más grandes que esto (px de trabajo) se cortan en piezas */
  areaMax: number;
  /** cuántos bloques buscar al pintar por bloques */
  bloques: number;
  /** tope de números por bloque (los tonos más parecidos se unen) */
  numerosPorBloque: number;
}

export const DIFICULTAD: Record<Dificultad, ParametrosDificultad> = {
  facil: {
    lado: 480,
    areaMin: 70,
    umbralDeltaE: 11,
    fraccionMinima: 0.004,
    suavizado: 2,
    areaMax: 7000,
    bloques: 9,
    numerosPorBloque: 8,
  },
  media: {
    lado: 640,
    areaMin: 40,
    umbralDeltaE: 7.5,
    fraccionMinima: 0.0015,
    suavizado: 1.5,
    areaMax: 4500,
    bloques: 12,
    numerosPorBloque: 10,
  },
  dificil: {
    lado: 800,
    areaMin: 26,
    umbralDeltaE: 5,
    fraccionMinima: 0.0006,
    suavizado: 1,
    areaMax: 2900,
    bloques: 16,
    numerosPorBloque: 12,
  },
  experto: {
    lado: 960,
    areaMin: 18,
    umbralDeltaE: 3.5,
    fraccionMinima: 0.0002,
    suavizado: 0.5,
    areaMax: 1900,
    bloques: 20,
    numerosPorBloque: 14,
  },
};

const LADO_PANTALLA = 1920;
const RADIO_DELGADA = 1.6;
/**
 * Halos de borde: al suavizar (antialiasing, JPEG) queda una franja angosta de color intermedio
 * entre la figura y el fondo. Una zona así de angosta y pequeña se une a su vecina principal.
 */
const RADIO_HALO = 2.6;
const AREA_HALO = 3;

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export const parametros = (d: Dificultad): ParametrosDificultad => DIFICULTAD[d] ?? DIFICULTAD.media;

/**
 * Resolución de trabajo para una imagen fuente y una dificultad (nunca agranda la imagen).
 * Los dibujos en blanco y negro se procesan más grandes para que las líneas finas no se corten.
 */
export function dimensionesTrabajo(
  ancho: number,
  alto: number,
  d: Dificultad,
  esDibujo = false,
): { W: number; H: number } {
  const lado = esDibujo ? Math.max(LADO_DIBUJO, parametros(d).lado) : parametros(d).lado;
  const sc = Math.min(1, lado / Math.max(ancho, alto));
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
  opciones: OpcionesProceso,
  alProgreso: (etapa: Etapa) => void = () => {},
  /** máximo de números en la lámina (con la dificultad automática, 150) */
  topeColores = Infinity,
): Lamina {
  const n = W * H;
  const params = parametros(opciones.dificultad);
  const { areaMin } = params;
  const labOriginal = rgbaALab(px, n);

  if (esDibujoParaColorear(labOriginal, n)) {
    alProgreso('preparando');
    const lamina = procesarDibujo(labOriginal, W, H, params, opciones, alProgreso, topeColores);
    return { ...lamina, escala: escalaPantalla(W, H), versionPipeline: VERSION_PIPELINE };
  }

  alProgreso('preparando');
  const suave = bilateral(px, W, H, params.suavizado);

  alProgreso('agrupando');
  const lab = rgbaALab(suave, n);
  const centros = coloresAutomaticos(lab, n, params, mulberry32(SEMILLA));
  const kReal = centros.cL.length;
  let etiqueta = asignar(lab, n, centros);
  // Líneas del dibujo: los trazos oscuros y delgados no se pintan, se imprimen encima.
  const tinta = opciones.lineasImpresas
    ? detectarTinta(labOriginal.L, W, H)
    : { trazo: new Uint8Array(n), opacidad: new Uint8Array(n), fraccion: 0 };
  if (tinta.fraccion > 0) etiqueta = quitarTrazos(etiqueta, tinta.trazo, W, H);

  alProgreso('separando');
  etiqueta = mayoria(etiqueta, W, H, kReal);
  etiqueta = mayoria(etiqueta, W, H, kReal);
  const pequena = (area: number): boolean => area < areaMin;
  const delgada = (area: number, radio: number): boolean => radio < RADIO_DELGADA && area < areaMin * 5;
  etiqueta = fusionar(etiqueta, W, H, pequena, false, 12);
  const halo = (area: number, radio: number): boolean => radio < RADIO_HALO && area < areaMin * AREA_HALO;
  etiqueta = fusionar(etiqueta, W, H, delgada, true, 4);
  etiqueta = fusionar(etiqueta, W, H, halo, true, 3);
  etiqueta = fusionar(etiqueta, W, H, pequena, false, 6);

  const cc = componentes(etiqueta, W, H);
  const piezas = dividirZonasGrandes(
    cc.zona,
    cc.color,
    cc.total,
    W,
    H,
    params.areaMax,
    areaMin,
    mulberry32(SEMILLA + 1),
  );
  const R = piezas.total;

  alProgreso('numerando');
  const dist = transformadaDistancia(piezas.zona, W, H);
  const { etiquetas, bbox } = calcularEtiquetas(piezas.zona, dist, W, H, R);
  const areaDeZona = new Int32Array(R);
  for (let p = 0; p < n; p++) areaDeZona[piezas.zona[p]]++;
  const base = calcularPaleta(suave, etiqueta, n, kReal, tinta.trazo);
  const bloques = calcularBloques(lab, piezas.zona, R, W, H, opciones.porBloques ? params.bloques : 1);
  // Sin bloques, el tope se aplica a la lámina entera (equivale a un solo bloque grande).
  const tope = opciones.porBloques ? params.numerosPorBloque : params.numerosPorBloque * params.bloques;
  const numeracion = numerarConTope(
    base.paleta,
    base.remap,
    piezas.color,
    bloques.bloqueDeZona,
    areaDeZona,
    tope,
    topeColores,
  );
  const totalPorColor = new Int32Array(numeracion.paleta.length);
  for (let z = 0; z < R; z++) totalPorColor[numeracion.colorDeZona[z]]++;

  alProgreso('trazando');
  const contornos = trazarContornos(piezas.zona, W, H, R);

  return {
    ancho: W,
    alto: H,
    escala: escalaPantalla(W, H),
    paleta: numeracion.paleta,
    zonaDePixel: piezas.zona,
    colorDeZona: numeracion.colorDeZona,
    bloqueDeColor: numeracion.bloqueDeColor,
    tinta: tinta.opacidad,
    esDibujo: false,
    etiquetas,
    bbox,
    totalPorColor,
    areaDeZona,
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
  excluir: Uint8Array,
): { paleta: RGB[]; remap: Int32Array } {
  const suma = new Float64Array(k * 4);
  for (let p = 0, j = 0; p < n; p++, j += 4) {
    if (excluir[p]) continue; // los trazos no tiñen el color de las zonas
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
    l.bloqueDeColor.buffer,
    l.tinta.buffer,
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
