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
import { manchasDelDibujo, puntosDelDibujo, regionesDeManchas } from './manchas';
import { componentes, fusionar } from './regions';
import { quitarTrazos } from './tinta';
import { trazosDeTinta } from './trazos';

/** Lado mayor con el que se procesa un dibujo: más alto que el de una foto para no cortar las líneas finas. */
export const LADO_DIBUJO = 1200;
const RADIO_DELGADA = 1.6;
/** Los huecos entre líneas de hasta 2 × este radio (px de trabajo) se cierran. */
const RADIO_CIERRE = 2;
/** La tinta más gruesa que un disco de este radio (px de trabajo a `LADO_DIBUJO`) es una mancha: zona propia. */
const RADIO_MANCHA = 6;
/** Puntos redondos: apertura con este radio y centro de al menos esta profundidad (px a `LADO_DIBUJO`). */
const RADIO_PUNTO = 3;
const CENTRO_PUNTO = 5;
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
  const crudas = lineasDelDibujo(lab.L, n);
  const lineas = cerrarHuecos(crudas, W, H, RADIO_CIERRE);
  // Manchas y puntos como zonas propias solo con guía de colores: es la guía la que dice de qué
  // color van. Sin guía (imágenes subidas) eran manchas de colores al azar sobre pestañas,
  // pupilas, escamas y uniones de líneas gruesas: se quedan como tinta impresa.
  const manchas = guia ? manchasYPuntos(lineas, crudas, W, H, areaMin) : new Uint8Array(n);
  // Trazos finos: las líneas sin las manchas.
  const trazos = new Uint8Array(n);
  for (let p = 0; p < n; p++) trazos[p] = lineas[p] && !manchas[p] ? 1 : 0;
  let regiones = regionesDeManchas(regionesEntreLineas(lineas, W, H), manchas, W);
  // Con guía de colores, una región también se separa donde la guía cambia de color: así un
  // dibujo de líneas abiertas (pétalos que no cierran) igual queda en zonas con sentido.
  if (guia) {
    const cortes = cortarPorColorGuia(regiones, guia, lineas, manchas, W, H, params);
    regiones = cortes.regiones;
    guia = cortes.guia;
  }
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
  const tinta = tintaSinManchas(opacidadDeLineas(lab.L, n), manchas, zona, areaDeZona);

  return {
    ancho: W,
    alto: H,
    paleta: numeracion.paleta,
    zonaDePixel: zona,
    colorDeZona: numeracion.colorDeZona,
    bloqueDeColor: numeracion.bloqueDeColor,
    tinta,
    trazos: trazosDeTinta(tinta, W, H, Math.max(W, H) / LADO_DIBUJO),
    esDibujo: true,
    etiquetas,
    bbox,
    totalPorColor,
    areaDeZona,
    contornos,
  };
}

/**
 * Manchas negras gruesas (buscadas con los huecos cerrados: así las rellenas con rayado también
 * cuentan) y puntos redondos más chicos (mariquitas; con las líneas sin cerrar, para no unir
 * trazos vecinos). 1 donde la tinta es una zona para pintar.
 */
function manchasYPuntos(
  lineas: Uint8Array,
  crudas: Uint8Array,
  W: number,
  H: number,
  areaMin: number,
): Uint8Array {
  const ep = Math.max(W, H) / LADO_DIBUJO;
  const radioMancha = Math.max(2, RADIO_MANCHA * ep);
  const areaMancha = Math.max(Math.round(areaMin * 1.5), Math.round(8 * radioMancha * radioMancha));
  const manchas = manchasDelDibujo(lineas, W, H, radioMancha, areaMancha);
  const radioPunto = Math.max(2, RADIO_PUNTO * ep);
  const centroPunto = Math.max(2.5, CENTRO_PUNTO * ep);
  const areaPunto = Math.round(Math.PI * centroPunto * centroPunto);
  const puntos = puntosDelDibujo(crudas, W, H, radioPunto, areaPunto, centroPunto);
  for (let p = 0; p < manchas.length; p++) if (puntos[p]) manchas[p] = 1;
  return manchas;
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

/** Cerca de las líneas del dibujo, el color de la guía no cuenta (px de trabajo a `LADO_DIBUJO`). */
const BANDA_GUIA = 3;
/** Hasta este múltiplo de la banda tampoco cuenta la tinta negra de la guía (L* menor a `L_TINTA_GUIA`). */
const TIRA_GUIA = 3;
/** Negro de la guía: L* menor a este valor. */
const L_TINTA_GUIA = 40;

/**
 * Corta cada región entre líneas según los colores de la guía: colores automáticos de la guía
 * (con el umbral de la dificultad), dos pasadas de mayoría para quitar el grano del papel, y la
 * etiqueta nueva es (región, color). Las líneas siguen en -1.
 *
 * La guía tiene sus propias líneas negras, corridas unos píxeles de las del dibujo: junto a cada
 * línea (y algo más lejos si la guía es negra allí), su color no se usa: se rellena desde el resto
 * de la misma región (si la región entera es dudosa, se queda como está). Si no, quedaban tiras
 * oscuras pegadas a las líneas («doble línea»). Las partes angostas (patas, cuellos) conservan
 * su propio color: desde v14 ya no se las trata como tiras corridas de la guía.
 */
function cortarPorColorGuia(
  regiones: Int32Array,
  guia: Uint8ClampedArray,
  lineas: Uint8Array,
  manchas: Uint8Array,
  W: number,
  H: number,
  params: ParametrosDificultad,
): { regiones: Int32Array; guia: Uint8ClampedArray } {
  const n = W * H;
  const lab = rgbaALab(guia, n);
  const centros = coloresAutomaticos(lab, n, params, mulberry32(SEMILLA + 2));
  const K = centros.cL.length;
  let color = asignar(lab, n, centros);
  color = mayoria(color, W, H, K);
  color = mayoria(color, W, H, K);
  const banda = Math.max(2, Math.round((BANDA_GUIA * Math.max(W, H)) / LADO_DIBUJO));
  const tira = TIRA_GUIA * banda;
  const cerca = distanciaALineas(lineas, W, H, tira);
  const dudoso = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (regiones[p] < 0 || manchas[p]) continue; // en las manchas, el negro de la guía es su color
    dudoso[p] = cerca[p] <= banda || (cerca[p] <= tira && lab.L[p] < L_TINTA_GUIA) ? 1 : 0;
  }
  const fuente = fuenteSegura(regiones, dudoso, W);
  const out = new Int32Array(n);
  const limpia = new Uint8ClampedArray(guia);
  for (let p = 0; p < n; p++) {
    const f = fuente[p];
    // Una mancha no se corta: los matices de la guía dentro de ella la partían en pedacitos.
    out[p] = regiones[p] < 0 ? -1 : regiones[p] * K + (manchas[p] ? 0 : color[f]);
    if (f !== p) limpia.set(guia.subarray(f * 4, f * 4 + 4), p * 4);
  }
  colorClaroEnManchas(regiones, manchas, lab.L, guia, limpia);
  return { regiones: out, guia: limpia };
}

/**
 * Cada mancha lleva en `limpia` un solo color: el promedio de la mitad más clara de la guía en su
 * interior. En una mancha rayada (el cuerpo del avestruz) el ilustrador pintó un marrón sobre el
 * que quedan las rayas negras: el promedio de todo daba casi negro y el color más frecuente, el
 * negro de las rayas. En una mancha negra de verdad la mitad más clara también es negra.
 * Modifica `limpia`.
 */
function colorClaroEnManchas(
  regiones: Int32Array,
  manchas: Uint8Array,
  L: Float32Array,
  guia: Uint8ClampedArray,
  limpia: Uint8ClampedArray,
): void {
  const n = regiones.length;
  // Histograma de L* (enteros 0..100) por mancha, para hallar su mediana.
  const hist = new Map<number, Int32Array>();
  for (let p = 0; p < n; p++) {
    if (!manchas[p] || regiones[p] < 0) continue;
    let h = hist.get(regiones[p]);
    if (!h) {
      h = new Int32Array(102);
      hist.set(regiones[p], h);
    }
    h[nivelL(L[p])]++;
    h[101]++;
  }
  const mediana = new Map<number, number>();
  for (const [r, h] of hist) {
    let acum = 0;
    let m = 0;
    while (m < 100 && (acum += h[m]) * 2 < h[101]) m++;
    mediana.set(r, m);
  }
  const suma = new Map<number, Float64Array>();
  for (let p = 0; p < n; p++) {
    if (!manchas[p] || regiones[p] < 0) continue;
    const r = regiones[p];
    if (nivelL(L[p]) < (mediana.get(r) ?? 0)) continue;
    let sm = suma.get(r);
    if (!sm) {
      sm = new Float64Array(4);
      suma.set(r, sm);
    }
    sm[0] += guia[p * 4];
    sm[1] += guia[p * 4 + 1];
    sm[2] += guia[p * 4 + 2];
    sm[3]++;
  }
  for (let p = 0; p < n; p++) {
    const sm = manchas[p] && regiones[p] >= 0 ? suma.get(regiones[p]) : undefined;
    if (!sm || !sm[3]) continue;
    limpia[p * 4] = sm[0] / sm[3];
    limpia[p * 4 + 1] = sm[1] / sm[3];
    limpia[p * 4 + 2] = sm[2] / sm[3];
    limpia[p * 4 + 3] = 255;
  }
}

function nivelL(l: number): number {
  return Math.max(0, Math.min(100, Math.round(l)));
}

/** Pasos (vecindad 8) hasta la línea más cercana, hasta `tope`; más lejos queda `tope + 1`. */
function distanciaALineas(lineas: Uint8Array, W: number, H: number, tope: number): Uint8Array {
  const n = W * H;
  const d = new Uint8Array(n).fill(Math.min(255, tope + 1));
  const cola = new Int32Array(n);
  let fin = 0;
  for (let p = 0; p < n; p++) {
    if (lineas[p]) {
      d[p] = 0;
      cola[fin++] = p;
    }
  }
  for (let cabeza = 0; cabeza < fin; cabeza++) {
    const p = cola[cabeza];
    if (d[p] >= tope) continue;
    const x = p % W;
    const y = (p - x) / W;
    for (let vy = Math.max(0, y - 1); vy <= Math.min(H - 1, y + 1); vy++) {
      for (let vx = Math.max(0, x - 1); vx <= Math.min(W - 1, x + 1); vx++) {
        const q = vy * W + vx;
        if (d[q] > d[p] + 1) {
          d[q] = d[p] + 1;
          cola[fin++] = q;
        }
      }
    }
  }
  return d;
}

/**
 * Para cada píxel, el píxel de donde toma su color: él mismo si es seguro; si es `dudoso`, el
 * seguro más cercano de su misma región (búsqueda en anchura, vecindad 4). Una región sin
 * píxeles seguros conserva los suyos.
 */
function fuenteSegura(region: Int32Array, dudoso: Uint8Array, W: number): Int32Array {
  const n = region.length;
  const fuente = new Int32Array(n);
  const cola = new Int32Array(n);
  const listo = new Uint8Array(n);
  let fin = 0;
  for (let p = 0; p < n; p++) {
    fuente[p] = p;
    if (region[p] >= 0 && !dudoso[p]) {
      listo[p] = 1;
      cola[fin++] = p;
    }
  }
  for (let cabeza = 0; cabeza < fin; cabeza++) {
    const p = cola[cabeza];
    const x = p % W;
    for (let v = 0; v < 4; v++) {
      if ((v === 0 && x === 0) || (v === 1 && x === W - 1)) continue;
      const q = v === 0 ? p - 1 : v === 1 ? p + 1 : v === 2 ? p - W : p + W;
      if (q < 0 || q >= n || listo[q] || !dudoso[q] || region[q] !== region[p]) continue;
      listo[q] = 1;
      fuente[q] = fuente[p];
      cola[fin++] = q;
    }
  }
  return fuente;
}
