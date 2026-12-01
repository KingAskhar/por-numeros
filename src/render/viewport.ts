import { clamp } from '../core/pipeline';
import { movimientoReducido } from './movimiento';

const UMBRAL_ARRASTRE = 6;
const ESPERA_PINTAR_MS = 380;
const MARGEN_AJUSTE = 32;
const DURACION_TRANSICION_MS = 450;

const suave = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export interface AccionesGesto {
  /** toque o clic sin arrastre, en coordenadas de cliente */
  alTocar(cx: number, cy: number): void;
  /** al mantener pulsado: empieza el modo «pintar arrastrando» */
  alIniciarPintura(cx: number, cy: number): void;
  alPintarArrastrando(cx: number, cy: number): void;
  /** ¿Deslizar desde este punto pinta (en vez de mover la vista)? */
  empiezaPintando(cx: number, cy: number): boolean;
}

/**
 * Zoom y desplazamiento del tablero con transformaciones CSS, más los gestos:
 * arrastre, pellizco, rueda, toque y mantener pulsado para pintar arrastrando.
 */
export class Viewport {
  s = 1;
  tx = 0;
  ty = 0;
  ajuste = 1;
  max = 3;
  private anchoPx = 1;
  private altoPx = 1;
  private readonly contenedor: HTMLElement;
  private readonly objetivo: HTMLElement;
  private readonly alCambiar: () => void;

  constructor(contenedor: HTMLElement, objetivo: HTMLElement, alCambiar: () => void) {
    this.contenedor = contenedor;
    this.objetivo = objetivo;
    this.alCambiar = alCambiar;
  }

  configurar(anchoPx: number, altoPx: number): void {
    this.anchoPx = anchoPx;
    this.altoPx = altoPx;
    this.objetivo.style.width = `${anchoPx}px`;
    this.objetivo.style.height = `${altoPx}px`;
  }

  private animacion = 0;

  /** Corta una transición en curso (cualquier gesto de la persona tiene prioridad). */
  private cancelarTransicion(): void {
    if (this.animacion) cancelAnimationFrame(this.animacion);
    this.animacion = 0;
  }

  /** Lleva la vista a (s, tx, ty) con una transición suave, o de golpe con movimiento reducido. */
  private irA(s: number, tx: number, ty: number): void {
    this.cancelarTransicion();
    if (movimientoReducido()) {
      this.s = s;
      this.tx = tx;
      this.ty = ty;
      this.aplicar();
      return;
    }
    const desde = { s: this.s, tx: this.tx, ty: this.ty };
    const inicio = performance.now();
    const paso = (ahora: number): void => {
      const t = Math.min(1, (ahora - inicio) / DURACION_TRANSICION_MS);
      const e = suave(t);
      this.s = desde.s + (s - desde.s) * e;
      this.tx = desde.tx + (tx - desde.tx) * e;
      this.ty = desde.ty + (ty - desde.ty) * e;
      this.aplicar();
      this.animacion = t < 1 ? requestAnimationFrame(paso) : 0;
    };
    this.animacion = requestAnimationFrame(paso);
  }

  private aplicar(): void {
    this.objetivo.style.transform = `translate(${this.tx}px,${this.ty}px) scale(${this.s})`;
    this.alCambiar();
  }

  ajustar(): void {
    this.cancelarTransicion();
    const r = this.contenedor.getBoundingClientRect();
    const s = Math.min((r.width - MARGEN_AJUSTE) / this.anchoPx, (r.height - MARGEN_AJUSTE) / this.altoPx);
    this.ajuste = s;
    this.max = Math.max(3, s * 4);
    this.s = s;
    this.tx = (r.width - this.anchoPx * s) / 2;
    this.ty = (r.height - this.altoPx * s) / 2;
    this.aplicar();
  }

  zoomEn(cx: number, cy: number, escala: number): void {
    this.cancelarTransicion();
    const ns = clamp(escala, this.ajuste * 0.7, this.max);
    const r = this.contenedor.getBoundingClientRect();
    const x = cx - r.left;
    const y = cy - r.top;
    const bx = (x - this.tx) / this.s;
    const by = (y - this.ty) / this.s;
    this.s = ns;
    this.tx = x - bx * ns;
    this.ty = y - by * ns;
    this.aplicar();
  }

  zoomCentro(factor: number): void {
    const r = this.contenedor.getBoundingClientRect();
    this.zoomEn(r.left + r.width / 2, r.top + r.height / 2, this.s * factor);
  }

  desplazar(dx: number, dy: number): void {
    this.cancelarTransicion();
    this.tx += dx;
    this.ty += dy;
    this.aplicar();
  }

  /** Centra un punto del tablero (en px de canvas) con la escala dada. */
  centrarEn(bx: number, by: number, escala: number): void {
    const r = this.contenedor.getBoundingClientRect();
    const s = clamp(escala, this.ajuste, this.max);
    this.irA(s, r.width / 2 - bx * s, r.height / 2 - by * s);
  }

  /** Muestra el rectángulo (px de canvas) lo más grande posible, con margen, en una transición. */
  encuadrar(x0: number, y0: number, x1: number, y1: number): void {
    const r = this.contenedor.getBoundingClientRect();
    const escala = Math.min(
      (r.width - MARGEN_AJUSTE * 2) / Math.max(1, x1 - x0),
      (r.height - MARGEN_AJUSTE * 2) / Math.max(1, y1 - y0),
    );
    this.centrarEn((x0 + x1) / 2, (y0 + y1) / 2, escala);
  }

  /** Coordenadas de cliente → px de canvas. */
  aTablero(cx: number, cy: number): { x: number; y: number } {
    const r = this.contenedor.getBoundingClientRect();
    return { x: (cx - r.left - this.tx) / this.s, y: (cy - r.top - this.ty) / this.s };
  }

  /** Conecta los gestos de puntero y rueda. Devuelve una función para desconectarlos. */
  conectarGestos(acciones: AccionesGesto): () => void {
    const el = this.contenedor;
    const puntos = new Map<number, { x: number; y: number }>();
    let arrastre: { x: number; y: number; tx: number; ty: number } | null = null;
    let pellizco: { d: number; s: number; cx: number; cy: number; tx: number; ty: number } | null = null;
    let movido = false;
    let pintando = false;
    /** el dedo bajó sobre una zona que se puede pintar: si se desliza, pinta en vez de mover */
    let deslizaPintando = false;
    let temporizador = 0;
    const cancelarEspera = (): void => window.clearTimeout(temporizador);

    const abajo = (e: PointerEvent): void => {
      this.cancelarTransicion();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Puntero ya liberado (o sintético): se sigue sin captura.
      }
      puntos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (puntos.size === 1) {
        arrastre = { x: e.clientX, y: e.clientY, tx: this.tx, ty: this.ty };
        movido = false;
        pintando = false;
        deslizaPintando = acciones.empiezaPintando(e.clientX, e.clientY);
        temporizador = window.setTimeout(() => {
          if (movido || puntos.size !== 1) return;
          pintando = true;
          const p = [...puntos.values()][0];
          acciones.alIniciarPintura(p.x, p.y);
        }, ESPERA_PINTAR_MS);
      } else if (puntos.size === 2) {
        cancelarEspera();
        pintando = false;
        const [a, b] = [...puntos.values()];
        pellizco = {
          d: Math.hypot(a.x - b.x, a.y - b.y),
          s: this.s,
          cx: (a.x + b.x) / 2,
          cy: (a.y + b.y) / 2,
          tx: this.tx,
          ty: this.ty,
        };
        movido = true;
      }
    };

    const mover = (e: PointerEvent): void => {
      if (!puntos.has(e.pointerId)) return;
      puntos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pintando) {
        acciones.alPintarArrastrando(e.clientX, e.clientY);
        return;
      }
      if (puntos.size === 2 && pellizco) {
        const [a, b] = [...puntos.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const r = el.getBoundingClientRect();
        const ns = clamp((pellizco.s * d) / pellizco.d, this.ajuste * 0.7, this.max);
        const bx = (pellizco.cx - r.left - pellizco.tx) / pellizco.s;
        const by = (pellizco.cy - r.top - pellizco.ty) / pellizco.s;
        this.s = ns;
        this.tx = (a.x + b.x) / 2 - r.left - bx * ns;
        this.ty = (a.y + b.y) / 2 - r.top - by * ns;
        this.aplicar();
      } else if (puntos.size === 1 && arrastre) {
        const dx = e.clientX - arrastre.x;
        const dy = e.clientY - arrastre.y;
        if (!movido && Math.hypot(dx, dy) > UMBRAL_ARRASTRE) {
          movido = true;
          cancelarEspera();
          if (deslizaPintando) {
            pintando = true;
            acciones.alIniciarPintura(arrastre.x, arrastre.y);
            acciones.alPintarArrastrando(e.clientX, e.clientY);
            return;
          }
        }
        if (movido) {
          this.tx = arrastre.tx + dx;
          this.ty = arrastre.ty + dy;
          this.aplicar();
        }
      }
    };

    const fin = (e: PointerEvent): void => {
      if (!puntos.has(e.pointerId)) return;
      const eraUno = puntos.size === 1;
      puntos.delete(e.pointerId);
      cancelarEspera();
      if (eraUno && !movido && !pintando && e.type === 'pointerup') acciones.alTocar(e.clientX, e.clientY);
      if (puntos.size < 2) pellizco = null;
      if (puntos.size === 1) {
        const p = [...puntos.values()][0];
        arrastre = { x: p.x, y: p.y, tx: this.tx, ty: this.ty };
        movido = true;
      }
      if (puntos.size === 0) {
        arrastre = null;
        pintando = false;
      }
    };

    const rueda = (e: WheelEvent): void => {
      e.preventDefault();
      this.zoomEn(e.clientX, e.clientY, this.s * Math.exp(-e.deltaY * 0.0016));
    };

    el.addEventListener('pointerdown', abajo);
    el.addEventListener('pointermove', mover);
    el.addEventListener('pointerup', fin);
    el.addEventListener('pointercancel', fin);
    el.addEventListener('wheel', rueda, { passive: false });
    return () => {
      cancelarEspera();
      el.removeEventListener('pointerdown', abajo);
      el.removeEventListener('pointermove', mover);
      el.removeEventListener('pointerup', fin);
      el.removeEventListener('pointercancel', fin);
      el.removeEventListener('wheel', rueda);
    };
  }
}
