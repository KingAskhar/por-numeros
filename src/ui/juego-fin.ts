import type { AnimadorRelleno } from '../render/animacion';
import type { Tablero } from '../render/board';
import type { Fundido } from '../render/fundido';
import type { CapaNumeros } from '../render/numeros';
import type { Viewport } from '../render/viewport';
import { celebrar, reproducir } from './celebracion';
import { porId } from './dom';

export interface PiezasFin {
  tablero: Tablero;
  numeros: CapaNumeros;
  fundido: Fundido;
  vista: Viewport;
  animador: AnimadorRelleno;
  /** zonas en el orden en que se pintaron */
  orden: readonly number[];
  tiempoMs: () => number;
  /** vuelve a dibujar el estado del juego (después de la repetición) */
  redibujar: () => void;
  compartir: () => void;
  descargar: () => void;
  salir: () => void;
}

/**
 * Final de la lámina: el panel de abajo (pregunta por la repetición y menú) y la repetición
 * del coloreado. Mientras se repite, el juego no acepta toques ni cambios de color.
 */
export class FinLamina {
  private readonly p: PiezasFin;
  private ocultarPanel: (() => void) | null = null;
  private cancelarRepeticion: (() => void) | null = null;
  private cerrado = false;

  constructor(piezas: PiezasFin) {
    this.p = piezas;
  }

  /** ¿Se está mostrando la repetición? */
  get repitiendo(): boolean {
    return this.cancelarRepeticion !== null;
  }

  /**
   * Panel de lámina completa, abajo de la imagen en lugar de la bandeja. Al terminar primero
   * pregunta si se quiere ver la repetición; al abrir una lámina ya terminada, o después de
   * la repetición, muestra directo el menú.
   */
  mostrar(preguntar: boolean): void {
    if (this.cerrado) return;
    const { vista } = this.p;
    this.ocultarPanel?.();
    porId('bandeja').hidden = true;
    this.ocultarPanel = celebrar(
      {
        tiempoMs: this.p.tiempoMs(),
        zonas: this.p.tablero.lamina.colorDeZona.length,
        alRepetir: () => this.repetir(),
        alCompartir: () => !this.cerrado && this.p.compartir(),
        alDescargar: () => !this.cerrado && this.p.descargar(),
        alGaleria: () => !this.cerrado && this.p.salir(),
      },
      preguntar,
    );
    // El panel le quita alto al tablero: la imagen se acomoda arriba con una transición mientras
    // el panel sube desde abajo.
    vista.ajustar(true);
  }

  private repetir(): void {
    if (this.cerrado || this.cancelarRepeticion) return;
    const { tablero, numeros, fundido, vista, animador, orden } = this.p;
    this.ocultarPanel?.();
    this.ocultarPanel = null;
    vista.ajustar(true);
    animador.detener();
    this.cancelarRepeticion = reproducir(tablero, numeros, fundido, orden, () => {
      this.cancelarRepeticion = null;
      this.p.redibujar();
      this.mostrar(false);
    });
  }

  cerrar(): void {
    this.cerrado = true;
    this.ocultarPanel?.();
    this.ocultarPanel = null;
    this.cancelarRepeticion?.();
  }
}
