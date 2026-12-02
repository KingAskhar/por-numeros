import { luminancia, rgbCss } from '../core/color';
import type { RGB } from '../types';
import { prefiereMenosMovimiento } from './dom';

const LUMINANCIA_TEXTO_OSCURO = 150;
/** Con más colores que esto la bandeja usa dos filas y un botón para verlos todos. */
const UMBRAL_MUCHOS = 20;

const ICONO_EXPANDIR =
  '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12l5-5 5 5"/></svg>';

/**
 * Bandeja de colores con un anillo de progreso por color. Pensada también para
 * paletas grandes (150+ colores): dos filas, cuadrícula desplegable y los colores
 * terminados salen con una animación.
 */
export class Bandeja {
  private readonly nav: HTMLElement;
  private readonly lista: HTMLElement;
  private readonly botones: HTMLButtonElement[];
  private readonly expandir: HTMLButtonElement | null = null;
  private readonly completos: boolean[];
  /** En la primera actualización los colores ya completos se ocultan sin animación. */
  private esCargaInicial = true;
  /** pintura libre: colores sin número ni progreso, que nunca se acaban */
  private readonly libre: boolean;

  constructor(nav: HTMLElement, paleta: RGB[], alElegir: (i: number) => void, libre = false) {
    this.nav = nav;
    this.libre = libre;
    nav.textContent = '';
    nav.classList.remove('abierta', 'completa');
    nav.classList.toggle('muchos', paleta.length > UMBRAL_MUCHOS);
    this.completos = paleta.map(() => false);

    if (paleta.length > UMBRAL_MUCHOS) {
      const b = document.createElement('button');
      b.className = 'tray-expandir';
      b.setAttribute('aria-expanded', 'false');
      b.addEventListener('click', () => this.alternar());
      nav.append(b);
      this.expandir = b;
    }

    this.lista = document.createElement('div');
    this.lista.className = 'tray-lista';
    nav.append(this.lista);

    this.botones = paleta.map((rgb, i) => {
      const b = document.createElement('button');
      b.className = 'swatch';
      b.style.setProperty('--c', rgbCss(rgb));
      b.style.setProperty('--fg', luminancia(rgb) > LUMINANCIA_TEXTO_OSCURO ? '#1E2330' : '#FFFFFF');
      const punto = document.createElement('span');
      punto.className = 'dot';
      b.append(punto);
      b.addEventListener('click', () => {
        alElegir(i);
        if (this.nav.classList.contains('abierta')) this.alternar();
      });
      b.addEventListener('animationend', () => {
        b.classList.remove('saliendo');
        b.classList.add('done');
      });
      this.lista.append(b);
      return b;
    });
  }

  /** Abre o cierra la cuadrícula con todos los colores. */
  private alternar(): void {
    const abierta = this.nav.classList.toggle('abierta');
    this.expandir?.setAttribute('aria-expanded', String(abierta));
    if (!abierta) this.enfocar(this.botones.findIndex((b) => b.getAttribute('aria-pressed') === 'true'));
  }

  /** Pintura libre: solo marca el color elegido. */
  private marcarLibre(seleccionado: number): void {
    this.botones.forEach((b, i) => {
      b.style.setProperty('--p', '0deg');
      b.setAttribute('aria-pressed', i === seleccionado ? 'true' : 'false');
      b.setAttribute('aria-label', `Color ${i + 1}`);
    });
    if (this.expandir) {
      this.expandir.innerHTML = ICONO_EXPANDIR;
      this.expandir.setAttribute('aria-label', 'Ver todos los colores');
    }
  }

  actualizar(totales: Int32Array, hechos: Int32Array, seleccionado: number): void {
    if (this.libre) {
      this.marcarLibre(seleccionado);
      return;
    }
    let pendientes = 0;
    this.botones.forEach((b, i) => {
      const t = totales[i];
      const h = hechos[i];
      const completo = h >= t;
      if (!completo) pendientes++;
      b.style.setProperty('--p', `${t ? (h / t) * 360 : 0}deg`);
      if (completo && !this.completos[i]) {
        // Recién completado: sale con animación (o de golpe con movimiento reducido o al abrir).
        if (prefiereMenosMovimiento() || !b.isConnected || this.esCargaInicial) b.classList.add('done');
        else b.classList.add('saliendo');
      } else if (!completo) b.classList.remove('done', 'saliendo');
      this.completos[i] = completo;
      (b.firstChild as HTMLElement).textContent = completo ? '✓' : String(i + 1);
      b.setAttribute('aria-pressed', i === seleccionado ? 'true' : 'false');
      b.setAttribute(
        'aria-label',
        completo ? `Color ${i + 1}, completo` : `Color ${i + 1}, faltan ${t - h} de ${t} zonas`,
      );
    });
    this.esCargaInicial = false;
    this.nav.classList.toggle('completa', pendientes === 0);
    if (this.expandir) {
      this.expandir.innerHTML = `${ICONO_EXPANDIR}<span>${pendientes}</span>`;
      this.expandir.setAttribute('aria-label', `Ver los ${pendientes} colores pendientes`);
    }
  }

  enfocar(i: number): void {
    const b = this.botones[i];
    if (b) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }

  desconectar(): void {
    this.nav.textContent = '';
    this.nav.classList.remove('muchos', 'abierta', 'completa');
  }
}
