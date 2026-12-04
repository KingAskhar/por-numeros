import { miniatura } from '../render/export';
import { actualizarProgreso, type CambiosProgreso } from '../storage/projects';
import { aviso } from './toast';

const GUARDAR_TRAS_MS = 600;
const MINIATURA_CADA = 15;
/** Un hueco mayor sin pintar no cuenta como tiempo coloreando. */
const PAUSA_MAX_MS = 120_000;

/**
 * Guardado del progreso de una lámina: agrupa los cambios (un guardado poco después del último
 * toque), los pone en cola para que uno viejo nunca pise a uno más nuevo, cuenta el tiempo
 * coloreando y renueva la miniatura cada tantas zonas.
 */
export class GuardadoLamina {
  private readonly id: string;
  private readonly canvas: HTMLCanvasElement;
  /** progreso actual de la lámina (sin tiempo ni miniatura) */
  private readonly progreso: () => CambiosProgreso;
  /** false mientras la imagen del tablero no sirve de miniatura (p. ej. durante la repetición) */
  private readonly miniaturaValida: () => boolean;
  private tiempo: number;
  private marca = performance.now();
  private temporizador = 0;
  private cola: Promise<void> = Promise.resolve();
  private zonasSinMiniatura = 0;

  constructor(
    id: string,
    tiempoMs: number,
    canvas: HTMLCanvasElement,
    progreso: () => CambiosProgreso,
    miniaturaValida: () => boolean,
  ) {
    this.id = id;
    this.tiempo = tiempoMs;
    this.canvas = canvas;
    this.progreso = progreso;
    this.miniaturaValida = miniaturaValida;
  }

  /** Tiempo coloreando, en ms. */
  get tiempoMs(): number {
    return this.tiempo;
  }

  /** Se pintó una zona: cuenta para renovar la miniatura. */
  zonaPintada(): void {
    this.zonasSinMiniatura++;
  }

  /** La pantalla volvió a verse: el tiempo en segundo plano no cuenta. */
  reanudar(): void {
    this.marca = performance.now();
  }

  programar(): void {
    window.clearTimeout(this.temporizador);
    this.temporizador = window.setTimeout(
      () => void this.guardar(this.zonasSinMiniatura >= MINIATURA_CADA),
      GUARDAR_TRAS_MS,
    );
  }

  guardar(conMiniatura: boolean): Promise<void> {
    this.cola = this.cola.then(() => this.guardarAhora(conMiniatura));
    return this.cola;
  }

  private acumularTiempo(): void {
    const ahora = performance.now();
    if (document.visibilityState === 'visible') this.tiempo += Math.min(ahora - this.marca, PAUSA_MAX_MS);
    this.marca = ahora;
  }

  private async guardarAhora(conMiniatura: boolean): Promise<void> {
    window.clearTimeout(this.temporizador);
    this.acumularTiempo();
    const cambios: CambiosProgreso = { ...this.progreso(), tiempoMs: this.tiempo };
    try {
      if (conMiniatura && this.miniaturaValida()) {
        cambios.miniatura = await miniatura(this.canvas);
        this.zonasSinMiniatura = 0;
      }
      await actualizarProgreso(this.id, cambios);
    } catch (e) {
      console.error('No se pudo guardar el progreso', e);
      aviso('No se pudo guardar el progreso');
    }
  }
}
