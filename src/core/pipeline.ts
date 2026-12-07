import type { Dificultad, Etapa, Lamina, OpcionesProceso } from '../types';
import { armarLamina } from './armar';
import { coloresAutomaticos } from './autocolor';
import { rgbaALab } from './color';
import { esDibujoParaColorear } from './dibujo';
import { dividirZonasGrandes } from './dividir';
import { bilateral, mayoria } from './filters';
import { coloresPlanos, esPlana } from './ilustracion';
import { LADO_DIBUJO, procesarDibujo } from './lamina-dibujo';
import { procesarIlustracion } from './lamina-ilustracion';
import { calcularPaleta } from './paleta';
import { asignar } from './quantize';
import { componentes, fusionar } from './regions';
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
 * v8 → modo ilustración: colores planos, sin tiras de borde, sin cortes y líneas parejas
 *      (las fotos no cambian).
 * v9 → fotos: zonas grandes cortadas por la luz (no en polígonos) y líneas del dibujo parejas.
 * v10 → fotos sin tiras ni zonas donde no cabe el número, sin líneas impresas; bordes suavizados
 *       con promedio móvil en todos los modos.
 * v11 → dibujos: huecos chicos entre líneas cerrados y colores de una guía (la versión del
 *       ilustrador) cuando la hay.
 * v12 → dibujos: las manchas negras gruesas son zonas para pintar, no tinta impresa
 *       (las fotos y las ilustraciones no cambian).
 * v13 → dibujos: sin tiras de la guía pegadas a las líneas, puntos redondos como zonas y líneas
 *       redibujadas como vectores parejos (las fotos y las ilustraciones no cambian).
 * v14 → dibujos: las partes angostas (patas, cuellos) conservan su color de la guía, las manchas
 *       toman la mitad más clara de la guía y las líneas cortadas se unen con puentes.
 * v15 → dibujos sin guía (subidos): las manchas y los puntos negros vuelven a ser tinta impresa.
 */
export const VERSION_PIPELINE = 15;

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
    areaMax: 24500,
    bloques: 9,
    numerosPorBloque: 8,
  },
  media: {
    lado: 640,
    areaMin: 40,
    umbralDeltaE: 7.5,
    fraccionMinima: 0.0015,
    suavizado: 1.5,
    areaMax: 15750,
    bloques: 12,
    numerosPorBloque: 10,
  },
  dificil: {
    lado: 800,
    areaMin: 26,
    umbralDeltaE: 5,
    fraccionMinima: 0.0006,
    suavizado: 1,
    areaMax: 10150,
    bloques: 16,
    numerosPorBloque: 12,
  },
  experto: {
    lado: 960,
    areaMin: 18,
    umbralDeltaE: 3.5,
    fraccionMinima: 0.0002,
    suavizado: 0.5,
    areaMax: 6650,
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
/** Una zona donde no cabe un círculo de este radio no deja leer su número: se une a su vecina. */
const RADIO_NUMERO = 2.2;
/**
 * Tiras: zonas angostas (radio interior < RADIO_TIRA) y largas (área mayor que ALARGADA veces la
 * de un círculo de su radio), como las franjas que deja un degradado. Se unen a su vecina.
 */
const RADIO_TIRA = 5;
const ALARGADA = 8;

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
  /** dibujos: versión coloreada alineada, del mismo tamaño (RGBA), de donde salen los colores */
  guia: Uint8ClampedArray | null = null,
): Lamina {
  const n = W * H;
  const params = parametros(opciones.dificultad);
  const { areaMin } = params;
  const labOriginal = rgbaALab(px, n);

  if (esDibujoParaColorear(labOriginal, n)) {
    alProgreso('preparando');
    const lamina = procesarDibujo(labOriginal, W, H, params, opciones, alProgreso, topeColores, guia);
    return { ...lamina, escala: escalaPantalla(W, H), versionPipeline: VERSION_PIPELINE };
  }

  // Anime, caricaturas, logos: colores planos con líneas.
  const planos = coloresPlanos(labOriginal, W, H);
  if (esPlana(planos)) {
    alProgreso('preparando');
    const lamina = procesarIlustracion(
      px,
      labOriginal,
      W,
      H,
      planos,
      params,
      opciones,
      alProgreso,
      topeColores,
    );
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
  const tiraOMinima = (area: number, radio: number): boolean =>
    radio < RADIO_NUMERO || (radio < RADIO_TIRA && area > ALARGADA * Math.PI * radio * radio);
  etiqueta = fusionar(etiqueta, W, H, tiraOMinima, true, 4);
  etiqueta = fusionar(etiqueta, W, H, pequena, false, 6);

  const cc = componentes(etiqueta, W, H);
  const piezas = dividirZonasGrandes(
    cc.zona,
    cc.color,
    cc.total,
    W,
    H,
    lab.L,
    params.areaMax,
    areaMin,
    mulberry32(SEMILLA + 1),
  );
  const base = calcularPaleta(suave, etiqueta, n, kReal, tinta.trazo);
  const lamina = armarLamina(
    piezas,
    W,
    H,
    lab,
    base,
    // En las fotos no se imprimen las líneas del dibujo: a la resolución de trabajo se ven
    // gruesas y pixeladas al acercar. Los trazos siguen fuera de las zonas y los bordes de las
    // zonas (vectoriales) ya marcan la forma.
    new Uint8Array(n),
    params,
    opciones,
    alProgreso,
    topeColores,
  );
  return { ...lamina, escala: escalaPantalla(W, H), versionPipeline: VERSION_PIPELINE };
}

/** Arreglos de la lámina que se pueden transferir del worker sin copiarlos. */
export function transferibles(l: Lamina): Transferable[] {
  const c = l.contornos;
  const t = l.trazos ? [l.trazos.puntos.buffer, l.trazos.inicio.buffer, l.trazos.ancho.buffer] : [];
  return [
    ...t,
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
