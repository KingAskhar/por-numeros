import type { Etapa, Lamina, MensajeAlWorker, MensajeDelWorker, Opciones } from '../types';

interface Pendiente {
  resolver: (l: Lamina) => void;
  rechazar: (e: Error) => void;
  alProgreso: (e: Etapa) => void;
}

let worker: Worker | null = null;
let siguienteId = 1;
const pendientes = new Map<number, Pendiente>();

function obtenerWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./process.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (ev: MessageEvent<MensajeDelWorker>) => {
    const m = ev.data;
    const p = pendientes.get(m.id);
    if (!p) return;
    if (m.tipo === 'progreso') {
      p.alProgreso(m.etapa);
      return;
    }
    pendientes.delete(m.id);
    if (m.tipo === 'listo') p.resolver(m.lamina);
    else p.rechazar(new Error(m.mensaje));
  };
  worker.onerror = (ev) => {
    console.error('Error en el worker', ev.message);
    for (const p of pendientes.values()) p.rechazar(new Error(ev.message || 'Falló el procesamiento'));
    pendientes.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

/** Procesa la imagen en el Web Worker sin bloquear la interfaz. */
export function procesarEnWorker(
  imagen: Blob,
  opciones: Opciones,
  alProgreso: (e: Etapa) => void = () => {},
  colores?: Blob,
): Promise<Lamina> {
  const id = siguienteId++;
  return new Promise((resolver, rechazar) => {
    pendientes.set(id, { resolver, rechazar, alProgreso });
    const mensaje: MensajeAlWorker = { tipo: 'procesar', id, imagen, opciones, colores };
    obtenerWorker().postMessage(mensaje);
  });
}
