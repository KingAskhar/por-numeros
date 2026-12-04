import { preferencias } from './preferencias';

/**
 * Sonido generado con Web Audio (sin archivos): solo una melodía corta al terminar la lámina.
 * Mientras se pinta no suena nada (pedido del usuario el 3 de diciembre de 2026). Respeta la
 * preferencia «Sonidos» y empieza después del primer toque (lo exige el navegador).
 */
let contexto: AudioContext | null = null;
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

export function sonarFin(): void {
  [523, 659, 784, 1047].forEach((f, i) => nota(f, i * 0.12, 0.4));
}
