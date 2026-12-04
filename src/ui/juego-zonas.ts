import type { Lamina } from '../types';
import { porId, vibrar } from './dom';
import { aviso } from './toast';

const AYUDAS_POR_DIBUJO = 2;

/**
 * Zona en el píxel de trabajo (x, y). Con tolerancia: si el toque cae justo al lado de una zona
 * pendiente del número elegido (a 1 px), se toma esa. `seleccionado` < 0: sin tolerancia.
 */
export function zonaBajo(
  lamina: Lamina,
  rellenas: Uint8Array,
  seleccionado: number,
  x: number,
  y: number,
): number {
  const { ancho: W, alto: H, zonaDePixel, colorDeZona } = lamina;
  if (x < 0 || y < 0 || x >= W || y >= H) return -1;
  const z = zonaDePixel[y * W + x];
  if (seleccionado < 0 || (!rellenas[z] && colorDeZona[z] === seleccionado)) return z;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const q = zonaDePixel[yy * W + xx];
      if (!rellenas[q] && colorDeZona[q] === seleccionado) return q;
    }
  }
  return z;
}

/**
 * Zona a la que lleva la lupa: la pendiente más pequeña (la más difícil de ver) del número
 * elegido; si ese número ya está completo, la más pequeña de cualquier número. Con `libre`,
 * cualquier zona pendiente. `cambiaNumero` dice si hay que elegir otro número.
 */
export function zonaParaLupa(
  lamina: Lamina,
  rellenas: Uint8Array,
  seleccionado: number,
  libre: boolean,
): { zona: number; cambiaNumero: boolean } {
  let mejor = -1;
  let mejorDeOtro = -1;
  for (let z = 0; z < rellenas.length; z++) {
    if (rellenas[z]) continue;
    const area = lamina.areaDeZona[z];
    if (libre || lamina.colorDeZona[z] === seleccionado) {
      if (mejor < 0 || area < lamina.areaDeZona[mejor]) mejor = z;
    } else if (mejorDeOtro < 0 || area < lamina.areaDeZona[mejorDeOtro]) mejorDeOtro = z;
  }
  return mejor >= 0 ? { zona: mejor, cambiaNumero: false } : { zona: mejorDeOtro, cambiaNumero: true };
}

/** Las ayudas de la lupa: 2 por dibujo, con la insignia del botón al día. */
export class Ayudas {
  private usadas: number;

  constructor(usadas: number) {
    this.usadas = usadas;
  }

  get gastadas(): number {
    return this.usadas;
  }

  /** Gasta una ayuda si quedan; si no, avisa y devuelve false. */
  gastar(): boolean {
    if (this.usadas >= AYUDAS_POR_DIBUJO) {
      aviso('Ya usaste las ayudas de este dibujo');
      vibrar(40);
      return false;
    }
    this.usadas++;
    this.mostrar();
    return true;
  }

  mostrar(): void {
    const quedan = AYUDAS_POR_DIBUJO - this.usadas;
    for (const boton of document.querySelectorAll<HTMLElement>('#juego .herramienta')) {
      const insignia = boton.querySelector('.insignia');
      if (insignia) insignia.textContent = String(quedan);
      boton.classList.toggle('agotado', quedan === 0);
    }
    porId('zLupa').setAttribute('aria-label', `Ayuda: llevar a una zona pendiente (quedan ${quedan})`);
  }
}
