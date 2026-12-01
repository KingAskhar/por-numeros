import { deltaE2000, rgbaALab, rgbCss } from '../core/color';
import type { Lamina } from '../types';
import { caminoCadena, caminoZona, type Rect, rectDeZona, rectsSeCruzan, rectUnion } from './geometria';

export type Modo = 'juego' | 'resultado' | 'lamina';

export const COLOR_RESALTE = '#CED5E1';
/** Resaltado fuerte, para láminas con muchos colores parecidos. */
export const COLOR_RESALTE_FUERTE = '#A9B4C6';
export const COLOR_LINEA = '#969FAF';

/**
 * Las líneas se dibujan con tres pesos según cuánto contrastan los colores a cada lado,
 * para que en la lámina en blanco se reconozca el dibujo (como en Happy Color): los
 * bordes de las figuras se marcan y las divisiones entre tonos parecidos casi no se ven.
 */
const ESTILO_LINEA = [
  { color: '#DDE1E8', grosor: 0.7 }, // mismo color o casi igual (cortes de zonas grandes)
  { color: '#B3BAC7', grosor: 1 }, // tonos parecidos
  { color: '#6F7789', grosor: 1.7 }, // borde de figura
] as const;
const DELTA_E_SUAVE = 4;
const DELTA_E_FUERTE = 16;
export const COLOR_NUMERO = '#454D5E';

export interface EstadoTablero {
  rellenas: Uint8Array;
  seleccionado: number;
  modo: Modo;
}

/**
 * Dibuja la lámina en un canvas de W·K × H·K.
 *
 * Capas: una base (la imagen original con «revelar», o el mapa de colores de la paleta), encima
 * las zonas vectoriales (blanco, gris si son del color elegido, o su color si están pintadas) y por
 * último los contornos compartidos. Con «revelar», una zona pintada simplemente deja ver la base,
 * así no hay costuras entre zonas pintadas y el resultado final es idéntico a la original.
 */
export class Tablero {
  readonly canvas: HTMLCanvasElement;
  readonly lamina: Lamina;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly base: HTMLCanvasElement;
  private readonly revelar: boolean;
  private readonly colores: string[];
  private readonly caminos: (Path2D | null)[];
  private readonly resalte: string;
  /** peso de línea de cada cadena de contorno: 0 suave, 1 media, 2 fuerte */
  private readonly nivelCadena: Uint8Array;

  constructor(
    canvas: HTMLCanvasElement,
    lamina: Lamina,
    fuente: CanvasImageSource | null,
    resalte: string = COLOR_RESALTE,
  ) {
    this.resalte = resalte;
    this.canvas = canvas;
    this.lamina = lamina;
    const K = lamina.escala;
    canvas.width = lamina.ancho * K;
    canvas.height = lamina.alto * K;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D no disponible');
    this.ctx = ctx;
    this.revelar = fuente !== null;
    this.colores = lamina.paleta.map(rgbCss);
    this.caminos = new Array<Path2D | null>(lamina.colorDeZona.length).fill(null);
    this.base = fuente ? crearBaseOriginal(lamina, fuente) : crearBasePaleta(lamina);
    this.nivelCadena = nivelesDeLinea(lamina);
  }

  private camino(z: number): Path2D {
    let c = this.caminos[z];
    if (!c) {
      c = caminoZona(this.lamina.contornos, z);
      this.caminos[z] = c;
    }
    return c;
  }

  /** Redibuja la lámina completa o solo el rectángulo indicado (en píxeles de trabajo). */
  dibujar(estado: EstadoTablero, rect?: Rect, ctx: CanvasRenderingContext2D = this.ctx): void {
    const { ancho: W, alto: H, escala: K } = this.lamina;
    const r: Rect = rect
      ? {
          x0: Math.max(0, rect.x0),
          y0: Math.max(0, rect.y0),
          x1: Math.min(W, rect.x1),
          y1: Math.min(H, rect.y1),
        }
      : { x0: 0, y0: 0, x1: W, y1: H };
    if (r.x1 <= r.x0 || r.y1 <= r.y0) return;
    const { rellenas, seleccionado, modo } = estado;
    const colorDeZona = this.lamina.colorDeZona;

    ctx.save();
    ctx.setTransform(K, 0, 0, K, 0, 0);
    ctx.beginPath();
    ctx.rect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
    ctx.clip();
    ctx.lineJoin = 'round';
    ctx.drawImage(
      this.base,
      r.x0 * K,
      r.y0 * K,
      (r.x1 - r.x0) * K,
      (r.y1 - r.y0) * K,
      r.x0,
      r.y0,
      r.x1 - r.x0,
      r.y1 - r.y0,
    );

    const grosor = 1 / K;
    for (let z = 0; z < colorDeZona.length; z++) {
      if (!rectsSeCruzan(rectDeZona(this.lamina.bbox, z), r)) continue;
      const pintada = modo === 'resultado' || (modo === 'juego' && rellenas[z] === 1);
      let color: string;
      if (pintada) {
        if (this.revelar) continue;
        color = this.colores[colorDeZona[z]];
      } else {
        color = modo === 'juego' && colorDeZona[z] === seleccionado ? this.resalte : '#FFFFFF';
      }
      const c = this.camino(z);
      ctx.fillStyle = color;
      ctx.fill(c, 'evenodd');
      // Un trazo fino del mismo color tapa las costuras del antialiasing entre zonas vecinas.
      ctx.strokeStyle = color;
      ctx.lineWidth = grosor;
      ctx.stroke(c);
    }

    if (modo !== 'resultado') this.trazarContornos(ctx, r, modo === 'juego' ? rellenas : null, grosor);
    ctx.restore();
  }

  private trazarContornos(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    rellenas: Uint8Array | null,
    grosor: number,
  ): void {
    const c = this.lamina.contornos;
    // Primero las suaves y al final las fuertes, para que los bordes de figura queden encima.
    for (let nivel = 0; nivel < ESTILO_LINEA.length; nivel++) {
      ctx.beginPath();
      let alguna = false;
      for (let k = 0; k < c.zonaA.length; k++) {
        if (this.nivelCadena[k] !== nivel) continue;
        const a = c.zonaA[k];
        const b = c.zonaB[k];
        if (a < 0 || b < 0) continue; // sin marco alrededor de la imagen, como el prototipo
        if (rellenas && rellenas[a] && rellenas[b]) continue;
        const bb = k * 4;
        const rc: Rect = {
          x0: c.bboxCadena[bb],
          y0: c.bboxCadena[bb + 1],
          x1: c.bboxCadena[bb + 2],
          y1: c.bboxCadena[bb + 3],
        };
        if (!rectsSeCruzan(rc, r, 1)) continue;
        caminoCadena(ctx, c, k);
        alguna = true;
      }
      if (!alguna) continue;
      ctx.strokeStyle = ESTILO_LINEA[nivel].color;
      ctx.lineWidth = grosor * ESTILO_LINEA[nivel].grosor;
      ctx.stroke();
    }
  }

  /**
   * Dibuja la zona `z` ya pintada, pero solo dentro de un círculo de centro (cx, cy) y radio `radio`
   * (en píxeles de trabajo). Se usa para la animación de relleno.
   */
  revelarCirculo(z: number, cx: number, cy: number, radio: number): void {
    if (radio <= 0) return;
    const { escala: K, bbox } = this.lamina;
    const r = rectDeZona(bbox, z, 1);
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(K, 0, 0, K, 0, 0);
    ctx.clip(this.camino(z), 'evenodd');
    ctx.beginPath();
    ctx.arc(cx, cy, radio, 0, Math.PI * 2);
    ctx.clip();
    if (this.revelar) {
      const x0 = Math.max(0, r.x0);
      const y0 = Math.max(0, r.y0);
      const w = Math.min(this.lamina.ancho, r.x1) - x0;
      const h = Math.min(this.lamina.alto, r.y1) - y0;
      ctx.drawImage(this.base, x0 * K, y0 * K, w * K, h * K, x0, y0, w, h);
    } else {
      ctx.fillStyle = this.colores[this.lamina.colorDeZona[z]];
      ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
    }
    ctx.restore();
  }

  /** Repinta solo la caja delimitadora de las zonas indicadas. */
  dibujarZonas(zonas: number[], estado: EstadoTablero): void {
    let r: Rect | null = null;
    for (const z of zonas) r = rectUnion(r, rectDeZona(this.lamina.bbox, z, 2));
    if (r) this.dibujar(estado, r);
  }
}

/** Nivel de línea de cada cadena según la diferencia de color (ΔE2000) de las zonas que separa. */
function nivelesDeLinea(l: Lamina): Uint8Array {
  const P = l.paleta.length;
  const px = new Uint8ClampedArray(P * 4);
  l.paleta.forEach(([r, g, b], i) => px.set([r, g, b, 255], i * 4));
  const { L, A, B } = rgbaALab(px, P);
  const c = l.contornos;
  const niveles = new Uint8Array(c.zonaA.length);
  for (let k = 0; k < c.zonaA.length; k++) {
    const za = c.zonaA[k];
    const zb = c.zonaB[k];
    if (za < 0 || zb < 0) continue;
    const i = l.colorDeZona[za];
    const j = l.colorDeZona[zb];
    const d = i === j ? 0 : deltaE2000(L[i], A[i], B[i], L[j], A[j], B[j]);
    niveles[k] = d < DELTA_E_SUAVE ? 0 : d < DELTA_E_FUERTE ? 1 : 2;
  }
  return niveles;
}

function crearCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function crearBaseOriginal(l: Lamina, fuente: CanvasImageSource): HTMLCanvasElement {
  const c = crearCanvas(l.ancho * l.escala, l.alto * l.escala);
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fuente, 0, 0, c.width, c.height);
  return c;
}

/** Mapa de colores planos de la paleta, a resolución de pantalla. */
function crearBasePaleta(l: Lamina): HTMLCanvasElement {
  const { ancho: W, alto: H, escala: K } = l;
  const cw = W * K;
  const c = crearCanvas(cw, H * K);
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  const img = ctx.createImageData(cw, H * K);
  const u32 = new Uint32Array(img.data.buffer);
  const pal = Uint32Array.from(l.paleta, ([r, g, b]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const col = pal[l.colorDeZona[l.zonaDePixel[y * W + x]]];
      const base = y * K * cw + x * K;
      for (let dy = 0; dy < K; dy++) u32.fill(col, base + dy * cw, base + dy * cw + K);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
