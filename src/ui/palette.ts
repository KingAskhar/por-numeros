import { luminancia, rgbCss } from '../core/color';
import type { RGB } from '../types';

const LUMINANCIA_TEXTO_OSCURO = 150;

/** Bandeja de colores con un anillo de progreso por color. */
export class Bandeja {
  private readonly nav: HTMLElement;
  private readonly botones: HTMLButtonElement[];

  constructor(nav: HTMLElement, paleta: RGB[], alElegir: (i: number) => void) {
    this.nav = nav;
    nav.textContent = '';
    this.botones = paleta.map((rgb, i) => {
      const b = document.createElement('button');
      b.className = 'swatch';
      b.style.setProperty('--c', rgbCss(rgb));
      b.style.setProperty('--fg', luminancia(rgb) > LUMINANCIA_TEXTO_OSCURO ? '#1E2330' : '#FFFFFF');
      const punto = document.createElement('span');
      punto.className = 'dot';
      b.append(punto);
      b.addEventListener('click', () => alElegir(i));
      nav.append(b);
      return b;
    });
  }

  actualizar(totales: Int32Array, hechos: Int32Array, seleccionado: number): void {
    let todos = true;
    this.botones.forEach((b, i) => {
      const t = totales[i];
      const h = hechos[i];
      const completo = h >= t;
      if (!completo) todos = false;
      b.style.setProperty('--p', `${t ? (h / t) * 360 : 0}deg`);
      b.classList.toggle('done', completo);
      (b.firstChild as HTMLElement).textContent = completo ? '✓' : String(i + 1);
      b.setAttribute('aria-pressed', i === seleccionado ? 'true' : 'false');
      b.setAttribute(
        'aria-label',
        completo ? `Color ${i + 1}, completo` : `Color ${i + 1}, faltan ${t - h} de ${t} zonas`,
      );
    });
    this.nav.classList.toggle('completa', todos);
  }

  enfocar(i: number): void {
    const b = this.botones[i];
    if (b) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }

  desconectar(): void {
    this.nav.textContent = '';
  }
}
