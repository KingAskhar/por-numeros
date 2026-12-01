import { preferencias } from './preferencias';

/**
 * Sonidos suaves generados con Web Audio (sin archivos): un «pop» por zona, una campanita al
 * completar un color, un tono bajo si la zona es de otro número y una melodía al terminar.
 * Respetan la preferencia «Sonidos» y empiezan después del primer toque (lo exige el navegador).
 */
let contexto: AudioContext | null = null;
let ultimoPop = 0;
/** Con la varita o la bomba se pintan muchas zonas a la vez: un pop cada tanto, no cien juntos. */
const SEPARACION_POP_MS = 45;
const VOLUMEN = 0.06;

function obtenerContexto(): AudioContext | null {
  if (!preferencias().sonido) return null;
  try {
    contexto ??= new AudioContext();
    if (contexto.state === 'suspended') void contexto.resume();
    return contexto;
  } catch {
    return null;
  }
}

/** Una nota corta con ataque y caída suaves. */
function nota(
  frecuencia: number,
  inicio: number,
  duracion: number,
  volumen = VOLUMEN,
  tipo: OscillatorType = 'sine',
): void {
  const ctx = obtenerContexto();
  if (!ctx) return;
  const t = ctx.currentTime + inicio;
  const osc = ctx.createOscillator();
  const ganancia = ctx.createGain();
  osc.type = tipo;
  osc.frequency.setValueAtTime(frecuencia, t);
  ganancia.gain.setValueAtTime(0, t);
  ganancia.gain.linearRampToValueAtTime(volumen, t + 0.012);
  ganancia.gain.exponentialRampToValueAtTime(0.0001, t + duracion);
  osc.connect(ganancia).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + duracion + 0.02);
}

export function sonarZona(): void {
  const ahora = performance.now();
  if (ahora - ultimoPop < SEPARACION_POP_MS) return;
  ultimoPop = ahora;
  // Pequeña variación de tono para que no suene mecánico.
  nota(620 + Math.random() * 120, 0, 0.09);
}

export function sonarColorCompleto(): void {
  nota(784, 0, 0.18);
  nota(1047, 0.09, 0.28);
}

export function sonarError(): void {
  nota(196, 0, 0.12, VOLUMEN * 0.8, 'triangle');
}

export function sonarFin(): void {
  [523, 659, 784, 1047].forEach((f, i) => nota(f, i * 0.12, 0.4));
}
