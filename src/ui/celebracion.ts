import type { Tablero } from '../render/board';
import type { Fundido } from '../render/fundido';
import type { CapaNumeros } from '../render/numeros';
import { formatoDuracion, porId } from './dom';

export interface OpcionesFin {
  tiempoMs: number;
  zonas: number;
  alRepetir(): void;
  alCompartir(): void;
  alDescargar(): void;
  alGaleria(): void;
}

/**
 * Panel de lámina completa, abajo de la imagen (no la tapa). Con `preguntar`, primero pregunta
 * si se quiere ver la repetición; si no, muestra directo el menú. Compartir y descargar no lo
 * cierran. Devuelve una función que lo oculta.
 */
export function celebrar(o: OpcionesFin, preguntar: boolean): () => void {
  const panel = porId('panelFin');
  const pregunta = porId('preguntaFin');
  const menu = porId('menuFin');
  porId('resumenFin').textContent = `Pintaste ${o.zonas} zonas en ${formatoDuracion(o.tiempoMs)}.`;
  const verMenu = (): void => {
    pregunta.hidden = true;
    menu.hidden = false;
  };
  pregunta.hidden = !preguntar;
  menu.hidden = preguntar;
  panel.hidden = false;
  const ac = new AbortController();
  const en = (id: string, f: () => void): void =>
    porId(id).addEventListener('click', f, { signal: ac.signal });
  en('btnVerRepeticion', o.alRepetir);
  en('btnSinRepeticion', verMenu);
  en('btnRepetir', o.alRepetir);
  en('btnCompartir', o.alCompartir);
  en('btnDescargarFin', o.alDescargar);
  en('btnGaleria', o.alGaleria);
  return () => {
    ac.abort();
    panel.hidden = true;
  };
}

/** La repetición dura siempre lo mismo, sin importar cuántas zonas tenga la lámina. */
const DURACION_REPETICION = 15_000;
/** La lámina en blanco aparece desvaneciendo la imagen terminada, y después empieza a pintarse. */
const DURACION_ENTRADA = 700;

/**
 * Repite el coloreado en el orden en que se pintó cada zona. La imagen terminada se desvanece
 * hacia la lámina en blanco antes de empezar. Devuelve una función que la cancela.
 */
export function reproducir(
  tablero: Tablero,
  numeros: CapaNumeros,
  fundido: Fundido,
  orden: readonly number[],
  alTerminar: () => void,
): () => void {
  const tmp = new Uint8Array(tablero.lamina.colorDeZona.length);
  const estado = { rellenas: tmp, seleccionado: -1, modo: 'juego' as const };
  numeros.visible = false;
  numeros.pedir();
  fundido.cambiar(() => tablero.dibujar(estado), DURACION_ENTRADA);
  const duracion = DURACION_REPETICION;
  const inicio = performance.now() + DURACION_ENTRADA;
  let i = 0;
  let activo = true;
  const paso = (): void => {
    if (!activo) return;
    const meta = Math.floor(orden.length * Math.max(0, Math.min(1, (performance.now() - inicio) / duracion)));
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
    fundido.detener();
    numeros.visible = true;
    alTerminar();
  };
}
