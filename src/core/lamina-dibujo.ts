import type { Etapa, Lamina, OpcionesProceso, RGB } from '../types';
import { calcularBloques } from './bloques';
import { luminancia, type ImagenLab } from './color';
import { trazarContornos } from './contours';
import { lineasDelDibujo, opacidadDeLineas, paletaSugerida, regionesEntreLineas } from './dibujo';
import { transformadaDistancia } from './distance';
import { calcularEtiquetas } from './labels';
import { numerarConTope } from './numeracion';
import type { ParametrosDificultad } from './pipeline';
import { componentes, fusionar } from './regions';
import { quitarTrazos } from './tinta';

/** Lado mayor con el que se procesa un dibujo: más alto que el de una foto para no cortar las líneas finas. */
export const LADO_DIBUJO = 1200;
const RADIO_DELGADA = 1.6;
/** Variantes de claridad por familia de tono (ver `paletaSugerida`). */
const VARIANTES = 3;

export type LaminaSinVersion = Omit<Lamina, 'escala' | 'versionPipeline'>;

/**
 * Dibujo en blanco y negro (libro para colorear) → lámina con colores sugeridos.
 *
 * Las zonas son los espacios cerrados por las líneas; las líneas se reparten entre las zonas
 * vecinas y se imprimen encima. Cada parte de la imagen recibe una familia de tono y, dentro de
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
): LaminaSinVersion {
  const n = W * H;
  // Los parámetros de dificultad están pensados para `params.lado`: se escalan a esta resolución.
  const s = Math.max(W, H) / params.lado;
  const areaMin = Math.max(4, Math.round(params.areaMin * s * s));

  alProgreso('separando');
  const lineas = lineasDelDibujo(lab.L, n);
  let etiqueta = quitarTrazos(regionesEntreLineas(lineas, W, H), lineas, W, H);
  const pequena = (area: number): boolean => area < areaMin;
  const delgada = (area: number, radio: number): boolean => radio < RADIO_DELGADA * s && area < areaMin * 5;
  etiqueta = fusionar(etiqueta, W, H, pequena, false, 12);
  etiqueta = fusionar(etiqueta, W, H, delgada, true, 4);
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
  const partes = calcularBloques(lab, zona, R, W, H, params.bloques);
  const familias = Math.max(3, Math.round(params.numerosPorBloque / 2));
  const colorBruto = colorPorParte(partes.bloqueDeZona, areaDeZona, familias);
  const base = ordenarPaleta(paletaSugerida(familias));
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
    tinta: opacidadDeLineas(lab.L, n),
    esDibujo: true,
    etiquetas,
    bbox,
    totalPorColor,
    areaDeZona,
    contornos,
  };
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
