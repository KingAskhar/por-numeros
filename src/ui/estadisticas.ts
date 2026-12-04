import type { Proyecto } from '../types';

export interface Estadisticas {
  laminas: number;
  terminadas: number;
  /** zonas pintadas en todas las láminas */
  zonas: number;
  /** tiempo coloreando en todas las láminas, en ms */
  tiempoMs: number;
  sesiones: number;
  /** promedio de zonas por sesión (0 si no hay sesiones) */
  zonasPorSesion: number;
  /** la sesión con más zonas */
  mejorSesion: number;
  /** zonas pintadas hoy (según la fecha local de `ahora`) */
  zonasHoy: number;
}

/** Resumen de lo pintado en este dispositivo, a partir de las láminas guardadas. Función pura. */
export function calcularEstadisticas(proyectos: readonly Proyecto[], ahora: Date): Estadisticas {
  const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()).getTime();
  let terminadas = 0;
  let zonas = 0;
  let tiempoMs = 0;
  let sesiones = 0;
  let zonasEnSesiones = 0;
  let mejorSesion = 0;
  let zonasHoy = 0;
  for (const p of proyectos) {
    let hechas = 0;
    for (let i = 0; i < p.rellenas.length; i++) hechas += p.rellenas[i];
    zonas += hechas;
    if (p.rellenas.length > 0 && hechas === p.rellenas.length) terminadas++;
    tiempoMs += p.tiempoMs;
    for (const s of p.sesiones ?? []) {
      sesiones++;
      zonasEnSesiones += s.zonas;
      mejorSesion = Math.max(mejorSesion, s.zonas);
      if (s.inicio >= inicioHoy) zonasHoy += s.zonas;
    }
  }
  return {
    laminas: proyectos.length,
    terminadas,
    zonas,
    tiempoMs,
    sesiones,
    zonasPorSesion: sesiones ? Math.round(zonasEnSesiones / sesiones) : 0,
    mejorSesion,
    zonasHoy,
  };
}
