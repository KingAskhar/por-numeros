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
  // Las manchas se buscan con los huecos cerrados: así las rellenas con rayado también cuentan.
  const radioMancha = Math.max(2, (RADIO_MANCHA * Math.max(W, H)) / LADO_DIBUJO);
  const areaMancha = Math.max(Math.round(areaMin * 1.5), Math.round(8 * radioMancha * radioMancha));
  const manchas = manchasDelDibujo(lineas, W, H, radioMancha, areaMancha);
  // Puntos redondos más chicos (mariquitas): con las líneas sin cerrar, para no unir trazos vecinos.
  const ep = Math.max(W, H) / LADO_DIBUJO;
  const radioPunto = Math.max(2, RADIO_PUNTO * ep);
  const centroPunto = Math.max(2.5, CENTRO_PUNTO * ep);
  const puntos = puntosDelDibujo(
    crudas,
    W,
    H,
    radioPunto,
    Math.round(Math.PI * centroPunto * centroPunto),
    centroPunto,
  );
  for (let p = 0; p < n; p++) if (puntos[p]) manchas[p] = 1;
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
/** Un pedazo cuyo borde es línea en más de esta fracción está encerrado entre líneas: no es tira. */
const LINEA_DOS_LADOS = 0.7;
const DIR_X = [1, -1, 0, 0, 1, 1, -1, -1];
const DIR_Y = [0, 0, 1, -1, 1, -1, 1, -1];
/** Un pedazo de color de la guía que está entero a menos de este múltiplo de la banda es una tira. */
const TIRA_GUIA = 3;
/** Cerca de las líneas (a menos de una tira) tampoco cuenta la tinta negra de la guía (L* menor a este valor). */
const L_TINTA_GUIA = 40;

/**
 * Corta cada región entre líneas según los colores de la guía: colores automáticos de la guía
 * (con el umbral de la dificultad), dos pasadas de mayoría para quitar el grano del papel, y la
 * etiqueta nueva es (región, color). Las líneas siguen en -1.
 *
 * La guía tiene sus propias líneas negras, corridas unos píxeles de las del dibujo: junto a cada
 * línea (y algo más lejos si la guía es negra allí), su color no se usa: se rellena desde el resto
 * de la misma región (si la región entera es dudosa, se queda como está). Lo mismo con las
 * tiras de color corridas (`marcarTiras`). Si no, quedaban tiras oscuras pegadas a las líneas
 * («doble línea») y manchas al pintar.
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
  marcarTiras(regiones, color, fuenteSegura(regiones, dudoso, W), cerca, tira, K, manchas, dudoso, W, H);
  const fuente = fuenteSegura(regiones, dudoso, W);
  const out = new Int32Array(n);
  const limpia = new Uint8ClampedArray(guia);
  for (let p = 0; p < n; p++) {
    const f = fuente[p];
    // Una mancha no se corta: los matices de la guía dentro de ella la partían en pedacitos.
    out[p] = regiones[p] < 0 ? -1 : regiones[p] * K + (manchas[p] ? 0 : color[f]);
    if (f !== p) limpia.set(guia.subarray(f * 4, f * 4 + 4), p * 4);
  }
  colorDominanteEnManchas(regiones, manchas, color, K, guia, limpia);
  return { regiones: out, guia: limpia };
}

/**
 * Cada mancha lleva en `limpia` un solo color: el más frecuente de la guía en su interior (negro
 * donde el ilustrador la dejó negra, marrón en las manchas de la jirafa). El promedio mezclaba la
 * tinta con el color de al lado y quedaban manchas de color barro. Modifica `limpia`.
 */
function colorDominanteEnManchas(
  regiones: Int32Array,
  manchas: Uint8Array,
  color: Int32Array,
  K: number,
  guia: Uint8ClampedArray,
  limpia: Uint8ClampedArray,
): void {
  const n = regiones.length;
  const cuenta = new Map<number, Int32Array>();
  for (let p = 0; p < n; p++) {
    if (!manchas[p] || regiones[p] < 0) continue;
    let c = cuenta.get(regiones[p]);
    if (!c) {
      c = new Int32Array(K);
      cuenta.set(regiones[p], c);
    }
    c[color[p]]++;
  }
  // Por mancha, el primer píxel con el color más frecuente: su RGB pinta toda la mancha.
  const muestra = new Map<number, number>();
  for (let p = 0; p < n; p++) {
    const c = manchas[p] && regiones[p] >= 0 ? cuenta.get(regiones[p]) : undefined;
    if (!c || muestra.has(regiones[p])) continue;
    let mejor = 0;
    for (let k = 1; k < K; k++) if (c[k] > c[mejor]) mejor = k;
    if (color[p] === mejor) muestra.set(regiones[p], p);
  }
  for (let p = 0; p < n; p++) {
    const q = manchas[p] && regiones[p] >= 0 ? muestra.get(regiones[p]) : undefined;
    if (q !== undefined) limpia.set(guia.subarray(q * 4, q * 4 + 4), p * 4);
  }
}

/**
 * Tiras: pedazos de un color de la guía que están enteros a menos de `tira` de una línea y cuyo
 * color es el de la región del otro lado, o que tocan línea de un solo lado (la guía corrida más
 * que la banda). Se marcan `dudoso`, salvo que la región no tenga otro pedazo
 * seguro (una región angosta entre dos líneas conserva su color). Modifica `dudoso`.
 */
function marcarTiras(
  regiones: Int32Array,
  color: Int32Array,
  fuente: Int32Array,
  cerca: Uint8Array,
  tira: number,
  K: number,
  manchas: Uint8Array,
  dudoso: Uint8Array,
  W: number,
  H: number,
): void {
  const n = W * H;
  const etiqueta = new Int32Array(n);
  for (let p = 0; p < n; p++) etiqueta[p] = regiones[p] < 0 ? -1 : regiones[p] * K + color[fuente[p]];
  const cc = componentes(etiqueta, W, H);
  const lejos = new Uint8Array(cc.total);
  for (let p = 0; p < n; p++) if (cerca[p] > tira) lejos[cc.zona[p]] = 1;
  // Solo es tira si su color se derramó desde el otro lado de la línea: a `2 × tira` en alguna
  // dirección hay el mismo color, lejos de las líneas, en otra región.
  const votos = new Int32Array(cc.total);
  const salto = 2 * tira;
  for (let p = 0; p < n; p++) {
    const c = cc.zona[p];
    if (regiones[p] < 0 || lejos[c]) continue;
    const x = p % W;
    const y = (p - x) / W;
    for (let v = 0; v < 8; v++) {
      const xx = x + DIR_X[v] * salto;
      const yy = y + DIR_Y[v] * salto;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const q = yy * W + xx;
      if (
        regiones[q] >= 0 &&
        regiones[q] !== regiones[p] &&
        etiqueta[q] % K === etiqueta[p] % K &&
        lejos[cc.zona[q]]
      ) {
        votos[c]++;
        break;
      }
    }
  }
  // O si toca línea solo de un lado: una franja entre dos líneas (un ala angosta) es dibujo.
  const borde = new Int32Array(cc.total);
  const conLinea = new Int32Array(cc.total);
  for (let p = 0; p < n; p++) {
    if (regiones[p] < 0) continue;
    const c = cc.zona[p];
    const x = p % W;
    for (let v = 0; v < 4; v++) {
      if ((v === 0 && x === 0) || (v === 1 && x === W - 1)) continue;
      const q = v === 0 ? p - 1 : v === 1 ? p + 1 : v === 2 ? p - W : p + W;
      if (q < 0 || q >= n || cc.zona[q] === c) continue;
      borde[c]++;
      if (regiones[q] < 0) conLinea[c]++;
    }
  }
  for (let c = 0; c < cc.total; c++) {
    const derramada = votos[c] * 3 >= cc.area[c];
    const unLado = conLinea[c] < borde[c] * LINEA_DOS_LADOS;
    if (!derramada && !unLado) lejos[c] = 1;
  }
  let maxRegion = 0;
  for (let p = 0; p < n; p++) if (regiones[p] > maxRegion) maxRegion = regiones[p];
  // Píxeles seguros que le quedarían a cada región.
  const seguros = new Int32Array(maxRegion + 1);
  for (let p = 0; p < n; p++) {
    if (regiones[p] >= 0 && !dudoso[p] && lejos[cc.zona[p]]) seguros[regiones[p]]++;
  }
  for (let p = 0; p < n; p++) {
    if (regiones[p] >= 0 && !lejos[cc.zona[p]] && seguros[regiones[p]] > 0 && !manchas[p]) dudoso[p] = 1;
  }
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
