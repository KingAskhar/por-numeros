import { clamp } from '../core/pipeline';
import type { Tablero } from '../render/board';
import type { CapaNumeros } from '../render/numeros';
import { formatoDuracion, porId, prefiereMenosMovimiento } from './dom';

export interface OpcionesFin {
  tiempoMs: number;
  zonas: number;
  alRepetir(): void;
  alCompartir(): void;
  alDescargar(): void;
  alGaleria(): void;
}

/** Muestra el diálogo de lámina completa. */
export function celebrar(o: OpcionesFin): void {
  const dlg = porId<HTMLDialogElement>('dlgFin');
  porId('resumenFin').textContent = `Pintaste ${o.zonas} zonas en ${formatoDuracion(o.tiempoMs)}.`;
  porId('btnRepetir').hidden = prefiereMenosMovimiento();
  dlg.addEventListener(
    'close',
    () => {
      if (dlg.returnValue === 'repetir') o.alRepetir();
      else if (dlg.returnValue === 'compartir') o.alCompartir();
      else if (dlg.returnValue === 'descargar') o.alDescargar();
      else if (dlg.returnValue === 'galeria') o.alGaleria();
    },
    { once: true },
  );
  dlg.returnValue = '';
  dlg.showModal();
}

/** Unos 20 % más lenta que la primera versión, para disfrutar el proceso. */
const MS_POR_ZONA = 9.6;
const DURACION_MIN = 3000;
const DURACION_MAX = 9600;

/**
 * Repite el coloreado en el orden en que se pintó cada zona.
 * Devuelve una función que la cancela.
 */
export function reproducir(
  tablero: Tablero,
  numeros: CapaNumeros,
  orden: readonly number[],
  alTerminar: () => void,
): () => void {
  const tmp = new Uint8Array(tablero.lamina.colorDeZona.length);
  const estado = { rellenas: tmp, seleccionado: -1, modo: 'juego' as const };
  numeros.visible = false;
  numeros.pedir();
  tablero.dibujar(estado);
  const duracion = clamp(orden.length * MS_POR_ZONA, DURACION_MIN, DURACION_MAX);
  const inicio = performance.now();
  let i = 0;
  let activo = true;
  const paso = (): void => {
    if (!activo) return;
    const meta = Math.floor(orden.length * Math.min(1, (performance.now() - inicio) / duracion));
    if (meta > i) {
      const lote = orden.slice(i, meta);
      for (const z of lote) tmp[z] = 1;
      tablero.dibujarZonas(lote, estado);
      i = meta;
    }
    if (i < orden.length) requestAnimationFrame(paso);
    else {
      activo = false;
      numeros.visible = true;
      alTerminar();
    }
  };
  requestAnimationFrame(paso);
  return () => {
    if (!activo) return;
    activo = false;
    numeros.visible = true;
    alTerminar();
  };
}
