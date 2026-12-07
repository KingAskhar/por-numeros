/** Controla el tamaño de las zonas y qué tan finos son los colores; la cantidad de colores es automática. */
export type Dificultad = 'facil' | 'media' | 'dificil' | 'experto';

export const DIFICULTADES: Dificultad[] = ['facil', 'media', 'dificil', 'experto'];

/** «auto»: la app elige la dificultad según lo detallada que es la imagen (lo normal en láminas nuevas). */
export type DificultadElegida = Dificultad | 'auto';

export type RGB = [number, number, number];

export interface Opciones {
  dificultad: DificultadElegida;
  /** por defecto true */
  revelarOriginal: boolean;
  /** numerar por bloques (cara, cuerpo, fondo…) en lugar de por color en toda la imagen; por defecto true */
  porBloques: boolean;
  /** imprimir las líneas del dibujo (trazos oscuros y delgados) como en un libro para colorear; por defecto true */
  lineasImpresas: boolean;
  /** dibujos en blanco y negro: pintar cada zona con el color que se quiera, sin números */
  pinturaLibre: boolean;
}

export const OPCIONES_POR_DEFECTO: Opciones = {
  dificultad: 'auto',
  revelarOriginal: true,
  porBloques: true,
  lineasImpresas: true,
  pinturaLibre: false,
};

/** Lo que necesita el procesador: la dificultad ya resuelta. */
export type OpcionesProceso = Pick<Opciones, 'revelarOriginal' | 'porBloques' | 'lineasImpresas'> & {
  dificultad: Dificultad;
};

/**
 * Contornos vectoriales compartidos entre zonas vecinas.
 * Cada cadena separa exactamente dos zonas (o una zona y el exterior, -1),
 * así que dos zonas vecinas usan la misma geometría y no quedan huecos.
 */
export interface Contornos {
  /** x0, y0, x1, y1, … de todas las cadenas, en píxeles de trabajo */
  puntos: Float32Array;
  /** cadena i: pares de puntos desde inicioCadena[i] hasta inicioCadena[i+1] */
  inicioCadena: Int32Array;
  zonaA: Int32Array;
  zonaB: Int32Array;
  /** minX, minY, maxX, maxY por cadena */
  bboxCadena: Float32Array;
  /**
   * Anillos de cada zona como referencias a cadenas: ±(índice + 1), negativo si va invertida,
   * y 0 como separador entre anillos. Zona z: desde inicioZona[z] hasta inicioZona[z+1].
   */
  refsZona: Int32Array;
  inicioZona: Int32Array;
}

/** Líneas de un dibujo redibujadas como vectores (ver `core/trazos.ts`). */
export interface Trazos {
  /** x0, y0, x1, y1, … de todos los trazos, en píxeles de trabajo */
  puntos: Float32Array;
  /** trazo i: pares de puntos desde inicio[i] hasta inicio[i+1] */
  inicio: Int32Array;
  /** ancho parejo de cada trazo, en píxeles de trabajo */
  ancho: Float32Array;
}

export interface Etiquetas {
  x: Int32Array;
  y: Int32Array;
  radio: Float32Array;
}

export interface Lamina {
  /** W, resolución de trabajo */
  ancho: number;
  /** H */
  alto: number;
  /** K, píxeles de pantalla por píxel de trabajo */
  escala: number;
  /** ordenada de oscuro a claro; número = índice + 1 */
  paleta: RGB[];
  /** W*H, id de zona por píxel */
  zonaDePixel: Int32Array;
  /** id de zona → índice de paleta */
  colorDeZona: Int32Array;
  /** índice de paleta → bloque (0 = el primero que se pinta); todo 0 si no se pinta por bloques */
  bloqueDeColor: Int32Array;
  /** W*H, opacidad 0–255 de las líneas del dibujo impresas (todo 0 si no hay) */
  tinta: Uint8Array;
  /** solo dibujos: las líneas como vectores, para imprimirlas nítidas en lugar de `tinta` */
  trazos?: Trazos;
  /** true si la imagen era un dibujo en blanco y negro: los colores son sugeridos, no los de la imagen */
  esDibujo: boolean;
  etiquetas: Etiquetas;
  /** minX, minY, maxX, maxY (inclusive) por zona, en píxeles de trabajo */
  bbox: Int32Array;
  /** zonas por color */
  totalPorColor: Int32Array;
  /** área en píxeles por zona */
  areaDeZona: Int32Array;
  contornos: Contornos;
  versionPipeline: number;
}

/** Una sesión de pintura: desde que se abre una lámina hasta que se cierra. */
export interface SesionPintura {
  /** cuándo empezó (ms desde 1970) */
  inicio: number;
  /** zonas pintadas en la sesión */
  zonas: number;
  /** tiempo coloreando en la sesión, en ms */
  ms: number;
}

export interface Proyecto {
  id: string;
  nombre: string;
  creado: number;
  actualizado: number;
  /** JPEG, lado mayor ≤ 1920 px */
  imagenFuente: Blob;
  opciones: Opciones;
  /** 1 si la zona está pintada */
  rellenas: Uint8Array;
  /** ids de zona en el orden en que se pintaron (para la repetición final) */
  orden: Int32Array;
  /** pintura libre: color elegido por zona (0xRRGGBB, -1 sin pintar); falta en las demás láminas */
  coloresLibres?: Int32Array;
  /** dibujos de la biblioteca: la versión coloreada por el ilustrador, de donde salen los colores */
  imagenColores?: Blob;
  miniatura: Blob;
  versionPipeline: number;
  /** milisegundos coloreando */
  tiempoMs: number;
  /** ayudas gastadas en este dibujo (buscar); falta en láminas anteriores */
  ayudasUsadas?: number;
  /** sesiones de pintura (cada vez que se abrió la lámina y se pintó algo), las últimas 50 */
  sesiones?: SesionPintura[];
}

export type Etapa = 'preparando' | 'agrupando' | 'separando' | 'numerando' | 'trazando';

export type MensajeAlWorker = {
  tipo: 'procesar';
  id: number;
  imagen: Blob;
  opciones: Opciones;
  /** versión coloreada del dibujo, alineada y del mismo tamaño (obras de la biblioteca) */
  colores?: Blob;
};

export type MensajeDelWorker =
  | { tipo: 'progreso'; id: number; etapa: Etapa }
  | { tipo: 'listo'; id: number; lamina: Lamina }
  | { tipo: 'error'; id: number; mensaje: string };
