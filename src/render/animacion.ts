import type { EstadoTablero, Tablero } from './board';
import { type Rect, rectDeZona, rectUnion } from './geometria';
import { movimientoReducido } from './movimiento';

const DURACION_MS = 380;

interface Relleno {
  cx: number;
  cy: number;
  radioMax: number;
  inicio: number;
}

const salidaCubica = (t: number): number => 1 - Math.pow(1 - t, 3);

/**
 * Anima el relleno de zonas: el color se expande en círculo desde el punto tocado,
 * como en las apps de colorear por números. Admite varias zonas a la vez (pintar
 * arrastrando). Con «movimiento reducido» el relleno es instantáneo.
 */
export class AnimadorRelleno {
  private readonly activas = new Map<number, Relleno>();
  private pedido = 0;
  private readonly tablero: Tablero;
  private readonly estado: () => EstadoTablero;

  constructor(tablero: Tablero, estado: () => EstadoTablero) {
    this.tablero = tablero;
    this.estado = estado;
  }

  /** Empieza a rellenar la zona `z` desde (cx, cy), en píxeles de trabajo. */
  iniciar(z: number, cx: number, cy: number): void {
    if (movimientoReducido()) {
      this.tablero.dibujarZonas([z], this.estado());
      return;
    }
    const b = rectDeZona(this.tablero.lamina.bbox, z);
    const radioMax = Math.max(
      Math.hypot(cx - b.x0, cy - b.y0),
      Math.hypot(cx - b.x1, cy - b.y0),
      Math.hypot(cx - b.x0, cy - b.y1),
      Math.hypot(cx - b.x1, cy - b.y1),
    );
    this.activas.set(z, { cx, cy, radioMax: radioMax + 1, inicio: performance.now() });
    if (!this.pedido) this.pedido = requestAnimationFrame(this.cuadro);
  }

  /** Termina de golpe todas las animaciones (al cerrar la lámina o cambiar de vista). */
  detener(): void {
    if (this.pedido) cancelAnimationFrame(this.pedido);
    this.pedido = 0;
    const zonas = [...this.activas.keys()];
    this.activas.clear();
    if (zonas.length) this.tablero.dibujarZonas(zonas, this.estado());
  }

  private readonly cuadro = (ahora: number): void => {
    this.pedido = 0;
    const estado = this.estado();
    const mascara = estado.rellenas.slice();
    let area: Rect | null = null;
    const enCurso: [number, Relleno, number][] = [];
    for (const [z, a] of this.activas) {
      area = rectUnion(area, rectDeZona(this.tablero.lamina.bbox, z, 2));
      const t = Math.min(1, (ahora - a.inicio) / DURACION_MS);
      if (t >= 1) this.activas.delete(z);
      else {
        mascara[z] = 0; // se dibuja sin pintar y encima el círculo que crece
        enCurso.push([z, a, t]);
      }
    }
    if (area) this.tablero.dibujar({ ...estado, rellenas: mascara }, area);
    for (const [z, a, t] of enCurso) this.tablero.revelarCirculo(z, a.cx, a.cy, a.radioMax * salidaCubica(t));
    if (this.activas.size) this.pedido = requestAnimationFrame(this.cuadro);
  };
}
