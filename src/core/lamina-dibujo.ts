import type { Etapa, Lamina, OpcionesProceso, RGB } from '../types';
import { calcularBloques } from './bloques';
import { luminancia, rgbaALab, type ImagenLab } from './color';
import { coloresAutomaticos } from './autocolor';
import { coloresDesdeGuia } from './colores-guia';
import { ejeDeSimetria, parejasEnEspejo, zonasDeFondo } from './dibujo-colores';
import { mayoria } from './filters';
import { asignar } from './quantize';
import { mulberry32, SEMILLA } from './rng';
import { trazarContornos } from './contours';
import {
  cerrarHuecos,
  lineasDelDibujo,
  opacidadDeLineas,
  paletaSugerida,
  regionesEntreLineas,
} from './dibujo';
import { transformadaDistancia } from './distance';
import { calcularEtiquetas } from './labels';
import { numerarConTope } from './numeracion';
import type { ParametrosDificultad } from './pipeline';
import { manchasDelDibujo, regionesDeManchas } from './manchas';
import { componentes, fusionar } from './regions';
import { quitarTrazos } from './tinta';

/** Lado mayor con el que se procesa un dibujo: más alto que el de una foto para no cortar las líneas finas. */
export const LADO_DIBUJO = 1200;
const RADIO_DELGADA = 1.6;
/** Los huecos entre líneas de hasta 2 × este radio (px de trabajo) se cierran. */
const RADIO_CIERRE = 2;
/** La tinta más gruesa que un disco de este radio (px de trabajo a `LADO_DIBUJO`) es una mancha: zona propia. */
const RADIO_MANCHA = 6;
/** Con guía de colores, zonas a menos de esta diferencia (ΔE2000) llevan el mismo color. */
const UMBRAL_GUIA = 9;
/** Tono del fondo de los dibujos sin guía: crema suave. */
const COLOR_FONDO: RGB = [246, 238, 222];
/** Variantes de claridad por familia de tono (ver `paletaSugerida`). */
const VARIANTES = 3;

export type LaminaSinVersion = Omit<Lamina, 'escala' | 'versionPipeline'>;

/**
 * Dibujo en blanco y negro (libro para colorear) → lámina con colores sugeridos.
 *
 * Las zonas son los espacios cerrados por las líneas y las manchas negras gruesas (que no se
 * imprimen: se pintan); las líneas finas se reparten entre las zonas vecinas y se imprimen encima. Cada parte de la imagen recibe una familia de tono y, dentro de
 * la parte, las zonas más grandes van con la variante más clara (fondos suaves, detalles intensos).
 * Función pura y determinista.
 */
export function procesarDibujo(
  lab: ImagenLab,
  W: number,
  H: number,
  params: ParametrosDificultad,
  opciones: OpcionesProceso,
  alProgreso: (etapa: Etapa) => void,
  topeColores = Infinity,
  /** versión coloreada del mismo dibujo, alineada y del mismo tamaño (RGBA), o null */
  guia: Uint8ClampedArray | null = null,
): LaminaSinVersion {
  const n = W * H;
  // Los parámetros de dificultad están pensados para `params.lado`: se escalan a esta resolución.
  const s = Math.max(W, H) / params.lado;
  const areaMin = Math.max(4, Math.round(params.areaMin * s * s));

  alProgreso('separando');
  const lineas = cerrarHuecos(lineasDelDibujo(lab.L, n), W, H, RADIO_CIERRE);
  // Las manchas se buscan con los huecos cerrados: así las rellenas con rayado también cuentan.
  const radioMancha = Math.max(2, (RADIO_MANCHA * Math.max(W, H)) / LADO_DIBUJO);
  const areaMancha = Math.max(Math.round(areaMin * 1.5), Math.round(8 * radioMancha * radioMancha));
  const manchas = manchasDelDibujo(lineas, W, H, radioMancha, areaMancha);
  // Trazos finos: las líneas sin las manchas.
  const trazos = new Uint8Array(n);
  for (let p = 0; p < n; p++) trazos[p] = lineas[p] && !manchas[p] ? 1 : 0;
  let regiones = regionesDeManchas(regionesEntreLineas(lineas, W, H), manchas, W);
  // Con guía de colores, una región también se separa donde la guía cambia de color: así un
  // dibujo de líneas abiertas (pétalos que no cierran) igual queda en zonas con sentido.
  if (guia) regiones = cortarPorColorGuia(regiones, guia, W, H, params);
  let etiqueta = quitarTrazos(regiones, trazos, W, H);
  const pequena = (area: number): boolean => area < areaMin;
  const delgada = (area: number, radio: number): boolean => radio < RADIO_DELGADA * s && area < areaMin * 5;
  etiqueta = fusionar(etiqueta, W, H, pequena, false, 12);
  etiqueta = fusionar(etiqueta, W, H, delgada, true, 4);
  if (guia) {
    // Franjas angostas a lo largo de las líneas: la guía puede estar corrida unos píxeles.
    const franja = (area: number, radio: number): boolean => radio < 3 * s && area < areaMin * 8;
    etiqueta = fusionar(etiqueta, W, H, franja, true, 3);
  }
  etiqueta = fusionar(etiqueta, W, H, pequena, false, 6);

  alProgreso('numerando');
  const cc = componentes(etiqueta, W, H);
  const R = cc.total;
  const zona = cc.zona;
  const dist = transformadaDistancia(zona, W, H);
  const { etiquetas, bbox } = calcularEtiquetas(zona, dist, W, H, R);
  const areaDeZona = new Int32Array(R);
  for (let p = 0; p < n; p++) areaDeZona[zona[p]]++;

  // Partes de la imagen: siempre se calculan para repartir los tonos; para numerar solo con `porBloques`.
  // Con guía de colores, las partes siguen los colores de la guía; si no, solo la posición.
  const partes = calcularBloques(guia ? rgbaALab(guia, n) : lab, zona, R, W, H, params.bloques);
  let colorBruto: Int32Array;
  let base: { paleta: RGB[]; remap: Int32Array };
  if (guia) {
    // Los colores que eligió el ilustrador para cada zona.
    const g = coloresDesdeGuia(guia, zona, dist, trazos, R, areaDeZona, UMBRAL_GUIA);
    colorBruto = g.colorDeZona;
    base = { paleta: g.paleta, remap: g.remap };
  } else {
    const familias = Math.max(3, Math.round(params.numerosPorBloque / 2));
    colorBruto = colorPorParte(partes.bloqueDeZona, areaDeZona, familias);
    const sugerida = paletaSugerida(familias);
    // El fondo va en un tono suave, no en un color fuerte de la paleta.
    const FONDO = sugerida.length;
    sugerida.push(COLOR_FONDO);
    const fondo = zonasDeFondo(zona, areaDeZona, W, H);
    for (let z = 0; z < R; z++) if (fondo[z]) colorBruto[z] = FONDO;
    // Dibujo simétrico: las zonas que se corresponden en espejo (ojos, alas) van del mismo color.
    const eje = ejeDeSimetria(lineas, W, H);
    if (eje >= 0) {
      const pareja = parejasEnEspejo(zona, etiquetas.x, etiquetas.y, areaDeZona, W, eje);
      for (let z = 0; z < R; z++) if (pareja[z] > z && !fondo[z]) colorBruto[pareja[z]] = colorBruto[z];
    }
    base = ordenarPaleta(sugerida);
  }
  const numeracion = numerarConTope(
    base.paleta,
    base.remap,
    colorBruto,
    opciones.porBloques ? partes.bloqueDeZona : new Int32Array(R),
    areaDeZona,
    opciones.porBloques ? params.numerosPorBloque : params.numerosPorBloque * params.bloques,
    topeColores,
  );
  const totalPorColor = new Int32Array(numeracion.paleta.length);
  for (let z = 0; z < R; z++) totalPorColor[numeracion.colorDeZona[z]]++;

  alProgreso('trazando');
  const contornos = trazarContornos(zona, W, H, R);

  return {
    ancho: W,
    alto: H,
    paleta: numeracion.paleta,
    zonaDePixel: zona,
    colorDeZona: numeracion.colorDeZona,
    bloqueDeColor: numeracion.bloqueDeColor,
    tinta: tintaSinManchas(opacidadDeLineas(lab.L, n), manchas, zona, areaDeZona),
    esDibujo: true,
    etiquetas,
    bbox,
    totalPorColor,
    areaDeZona,
    contornos,
  };
}

/**
 * Las manchas que quedaron como zona propia no se imprimen (se pintan). Si una mancha se fusionó
 * con una zona vecina, conserva su tinta para no dejar un hueco blanco. Modifica y devuelve `tinta`.
 */
function tintaSinManchas(
  tinta: Uint8Array,
  manchas: Uint8Array,
  zona: Int32Array,
  areaDeZona: Int32Array,
): Uint8Array {
  const enMancha = new Int32Array(areaDeZona.length);
  for (let p = 0; p < zona.length; p++) if (manchas[p]) enMancha[zona[p]]++;
  for (let p = 0; p < zona.length; p++) {
    const z = zona[p];
    if (manchas[p] && enMancha[z] * 2 > areaDeZona[z]) tinta[p] = 0;
  }
  return tinta;
}

/**
 * Color sugerido de cada zona (índice en `paletaSugerida(familias)`): la familia de tono la da
 * la parte de la imagen (partes seguidas, tonos distintos) y la variante, el tamaño de la zona
 * dentro de su parte (el tercio más grande, la más clara).
 */
export function colorPorParte(parteDeZona: Int32Array, areaDeZona: Int32Array, familias: number): Int32Array {
  const R = parteDeZona.length;
  const porParte = new Map<number, number[]>();
  for (let z = 0; z < R; z++) {
    const lista = porParte.get(parteDeZona[z]);
    if (lista) lista.push(z);
    else porParte.set(parteDeZona[z], [z]);
  }
  const color = new Int32Array(R);
  for (const [parte, zonas] of porParte) {
    zonas.sort((a, b) => areaDeZona[b] - areaDeZona[a] || a - b);
    const familia = parte % familias;
    zonas.forEach((z, i) => {
      const variante = Math.min(VARIANTES - 1, Math.floor((i * VARIANTES) / zonas.length));
      color[z] = familia * VARIANTES + variante;
    });
  }
  return color;
}

/** Paleta ordenada de oscuro a claro, con `remap`: índice original → índice ordenado. */
function ordenarPaleta(colores: RGB[]): { paleta: RGB[]; remap: Int32Array } {
  const orden = colores.map((_, i) => i);
  orden.sort((a, b) => luminancia(colores[a]) - luminancia(colores[b]) || a - b);
  const remap = new Int32Array(colores.length);
  orden.forEach((c, i) => (remap[c] = i));
  return { paleta: orden.map((c) => colores[c]), remap };
}

/**
 * Corta cada región entre líneas según los colores de la guía: colores automáticos de la guía
 * (con el umbral de la dificultad), dos pasadas de mayoría para quitar el grano del papel, y la
 * etiqueta nueva es (región, color). Las líneas siguen en -1.
 */
function cortarPorColorGuia(
  regiones: Int32Array,
  guia: Uint8ClampedArray,
  W: number,
  H: number,
  params: ParametrosDificultad,
): Int32Array {
  const n = W * H;
  const lab = rgbaALab(guia, n);
  const centros = coloresAutomaticos(lab, n, params, mulberry32(SEMILLA + 2));
  const K = centros.cL.length;
  let color = asignar(lab, n, centros);
  color = mayoria(color, W, H, K);
  color = mayoria(color, W, H, K);
  const out = new Int32Array(n);
  for (let p = 0; p < n; p++) out[p] = regiones[p] < 0 ? -1 : regiones[p] * K + color[p];
  return out;
}
