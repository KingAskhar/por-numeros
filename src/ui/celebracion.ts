import type { Tablero } from '../render/board';
import type { Fundido } from '../render/fundido';
import { rectDeZona, rectUnion, type Rect } from '../render/geometria';
import { movimientoReducido } from '../render/movimiento';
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
/** Cada zona de la repetición aparece con un desvanecido de esta duración, sin saltar de golpe. */
const DURACION_ZONA = 450;

const suave = (t: number): number => 1 - (1 - t) * (1 - t);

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
  const fundirZonas = !movimientoReducido();
  /** Zonas que están apareciendo: id → momento en que empezaron. */
  const apareciendo = new Map<number, number>();
  let i = 0;
  let activo = true;
  const paso = (ahora: number): void => {
    if (!activo) return;
    const meta = Math.floor(orden.length * Math.max(0, Math.min(1, (ahora - inicio) / duracion)));
    let area: Rect | null = null;
    for (; i < meta; i++) {
      const z = orden[i];
      tmp[z] = 1;
      if (fundirZonas) apareciendo.set(z, ahora);
      else area = rectUnion(area, rectDeZona(tablero.lamina.bbox, z, 2));
    }
    if (apareciendo.size) area = dibujarApareciendo(tablero, estado, apareciendo, ahora, area);
    else if (area) tablero.dibujar(estado, area);
    if (i < orden.length || apareciendo.size) requestAnimationFrame(paso);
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

/**
 * Dibuja el cuadro de las zonas que están apareciendo: la región se redibuja con esas zonas sin
 * pintar y encima cada una con la opacidad de su avance. Las que terminan salen del mapa.
 */
function dibujarApareciendo(
  tablero: Tablero,
  estado: { rellenas: Uint8Array; seleccionado: number; modo: 'juego' },
  apareciendo: Map<number, number>,
  ahora: number,
  areaPrevia: Rect | null,
): Rect | null {
  let area = areaPrevia;
  const mascara = estado.rellenas.slice();
  const avance: [number, number][] = [];
  for (const [z, desde] of apareciendo) {
    area = rectUnion(area, rectDeZona(tablero.lamina.bbox, z, 2));
    const t = Math.min(1, (ahora - desde) / DURACION_ZONA);
    if (t >= 1) apareciendo.delete(z);
    else {
      mascara[z] = 0;
      avance.push([z, suave(t)]);
    }
  }
  if (area) tablero.dibujar({ ...estado, rellenas: mascara }, area);
  for (const [z, alfa] of avance) tablero.fundirZona(z, alfa);
  return area;
}
