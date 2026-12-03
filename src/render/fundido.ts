/**
 * Un desvanecimiento no mueve nada en pantalla, así que se muestra aunque el sistema pida
 * reducir el movimiento; solo se quita si la persona apagó las animaciones en la app.
 */
const animacionesApagadas = (): boolean => document.documentElement.dataset.movimiento === 'reducido';

const DURACION_MS = 320;

const suave = (t: number): number => 1 - (1 - t) * (1 - t);

/**
 * Cambio con desvanecimiento: guarda una copia de cómo se ve el tablero, lo redibuja con el
 * estado nuevo y la copia se va desvaneciendo encima (sigue el zoom y el desplazamiento).
 * Así, al elegir otro número, el resaltado de las zonas aparece y se va suavemente.
 */
export class Fundido {
  private readonly canvas: HTMLCanvasElement;
  private copia: HTMLCanvasElement | null = null;
  private animacion = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  /** Redibuja y desvanece encima lo que se veía antes, en `duracionMs`. */
  cambiar(redibujar: () => void, duracionMs = DURACION_MS): void {
    if (animacionesApagadas() || !this.canvas.parentElement) {
      this.detener();
      redibujar();
      return;
    }
    const copia = this.lienzo();
    const ctx = copia.getContext('2d');
    if (!ctx) {
      redibujar();
      return;
    }
    // Si había otro fundido a medias, la copia nueva parte de lo que se ve ahora.
    cancelAnimationFrame(this.animacion);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, copia.width, copia.height);
    ctx.drawImage(this.canvas, 0, 0);
    copia.style.opacity = '1';
    copia.style.transform = this.canvas.style.transform;
    this.canvas.after(copia);
    redibujar();

    const inicio = performance.now();
    const paso = (ahora: number): void => {
      const t = Math.min(1, (ahora - inicio) / duracionMs);
      copia.style.opacity = String(1 - suave(t));
      copia.style.transform = this.canvas.style.transform;
      if (t < 1) this.animacion = requestAnimationFrame(paso);
      else this.detener();
    };
    this.animacion = requestAnimationFrame(paso);
  }

  detener(): void {
    cancelAnimationFrame(this.animacion);
    this.animacion = 0;
    this.copia?.remove();
  }

  private lienzo(): HTMLCanvasElement {
    let c = this.copia;
    if (!c) {
      c = document.createElement('canvas');
      c.className = 'fundido';
      c.setAttribute('aria-hidden', 'true');
      this.copia = c;
    }
    if (c.width !== this.canvas.width || c.height !== this.canvas.height) {
      c.width = this.canvas.width;
      c.height = this.canvas.height;
    }
    return c;
  }
}
