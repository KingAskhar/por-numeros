import { clamp } from '../core/pipeline';
import type { Lamina } from '../types';
import { COLOR_NUMERO } from './board';
import type { Viewport } from './viewport';
import { movimientoReducido } from './movimiento';

export const FUENTE =
  '"Bricolage Grotesque Variable", "Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif';

/** Tamaño de letra del número de una zona, en píxeles de trabajo (0.9–6). */
export function tamanoNumero(l: Lamina, z: number): number {
  const num = l.colorDeZona[z] + 1;
  return clamp(l.etiquetas.radio[z] * (num > 9 ? 0.95 : 1.25), 0.9, 6);
}

/** Por debajo de este tamaño en pantalla el número no se lee: se oculta hasta acercar. */
const TAMANO_MIN_PANTALLA = 6;
const DURACION_DESVANECER_MS = 300;

/**
 * Dibuja números en `ctx` para las zonas sin pintar. `escala` convierte píxeles de trabajo
 * a píxeles del contexto y (ox, oy) es el desplazamiento.
 */
export function dibujarNumeros(
  ctx: CanvasRenderingContext2D,
  l: Lamina,
  rellenas: Uint8Array | null,
  escala: number,
  ox: number,
  oy: number,
  ancho: number,
  alto: number,
  minimo = 0,
): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOR_NUMERO;
  let ultimo = -1;
  const { x, y } = l.etiquetas;
  for (let z = 0; z < l.colorDeZona.length; z++) {
    if (rellenas && rellenas[z]) continue;
    const fs = Math.round(tamanoNumero(l, z) * escala * 2) / 2;
    if (fs < minimo) continue;
    const px = ox + (x[z] + 0.5) * escala;
    const py = oy + (y[z] + 0.5) * escala;
    if (px < -fs || py < -fs || px > ancho + fs || py > alto + fs) continue;
    if (fs !== ultimo) {
      ctx.font = `600 ${fs}px ${FUENTE}`;
      ultimo = fs;
    }
    ctx.fillText(String(l.colorDeZona[z] + 1), px, py + fs * 0.06);
  }
}

/**
 * Capa de números sobre el tablero, dibujada a resolución de pantalla según el zoom:
 * siempre nítidos, y los que serían ilegibles se ocultan hasta acercar.
 */
export class CapaNumeros {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private pendiente = 0;
  private resaltada: { z: number; hasta: number } | null = null;
  /** zonas recién pintadas cuyo número se está desvaneciendo → instante de inicio */
  private readonly desvaneciendo = new Map<number, number>();
  lamina: Lamina | null = null;
  rellenas: Uint8Array | null = null;
  visible = true;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly vista: Viewport,
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D no disponible');
    this.ctx = ctx;
  }

  /** Pide un redibujo en el próximo cuadro (varios pedidos se agrupan). */
  pedir(): void {
    if (this.pendiente) return;
    this.pendiente = requestAnimationFrame(() => {
      this.pendiente = 0;
      this.dibujar();
    });
  }

  /** El número de la zona se agranda y se desvanece en vez de desaparecer de golpe. */
  desvanecer(z: number): void {
    if (movimientoReducido()) {
      this.pedir();
      return;
    }
    this.desvaneciendo.set(z, performance.now());
    this.pedir();
  }

  /** Marca una zona con un anillo durante un momento (lupa / pista). */
  resaltar(z: number, ms = 1600): void {
    this.resaltada = { z, hasta: performance.now() + ms };
    const animar = (): void => {
      this.dibujar();
      if (this.resaltada && performance.now() < this.resaltada.hasta) requestAnimationFrame(animar);
      else {
        this.resaltada = null;
        this.dibujar();
      }
    };
    requestAnimationFrame(animar);
  }

  private dibujar(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const l = this.lamina;
    if (!l || !this.visible) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const escala = l.escala * this.vista.s;
    dibujarNumeros(ctx, l, this.rellenas, escala, this.vista.tx, this.vista.ty, w, h, TAMANO_MIN_PANTALLA);
    if (this.desvaneciendo.size) this.dibujarDesvanecidos(l, escala);
    if (this.resaltada) this.dibujarAnillo(l, this.resaltada.z, escala);
  }

  private dibujarDesvanecidos(l: Lamina, escala: number): void {
    const ahora = performance.now();
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLOR_NUMERO;
    for (const [z, inicio] of this.desvaneciendo) {
      const t = (ahora - inicio) / DURACION_DESVANECER_MS;
      if (t >= 1) {
        this.desvaneciendo.delete(z);
        continue;
      }
      const fs = tamanoNumero(l, z) * escala * (1 + 0.5 * t);
      if (fs < TAMANO_MIN_PANTALLA) continue;
      ctx.globalAlpha = 1 - t;
      ctx.font = `600 ${fs}px ${FUENTE}`;
      ctx.fillText(
        String(l.colorDeZona[z] + 1),
        this.vista.tx + (l.etiquetas.x[z] + 0.5) * escala,
        this.vista.ty + (l.etiquetas.y[z] + 0.5) * escala + fs * 0.06,
      );
    }
    ctx.globalAlpha = 1;
    if (this.desvaneciendo.size) this.pedir();
  }

  private dibujarAnillo(l: Lamina, z: number, escala: number): void {
    const reducido = movimientoReducido();
    const t = reducido ? 0 : (performance.now() % 900) / 900;
    const cx = this.vista.tx + (l.etiquetas.x[z] + 0.5) * escala;
    const cy = this.vista.ty + (l.etiquetas.y[z] + 0.5) * escala;
    const r = Math.max(14, l.etiquetas.radio[z] * escala) * (1 + t * 0.6);
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, r, 0, Math.PI * 2);
    this.ctx.strokeStyle = `rgba(47,91,234,${1 - t * 0.8})`;
    this.ctx.lineWidth = 3;
    this.ctx.stroke();
  }
}
