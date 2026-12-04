/** Una obra de dominio público incluida en la app (ver public/biblioteca/biblioteca.json). */
export interface ObraBiblioteca {
  id: string;
  archivo: string;
  titulo: string;
  autor: string;
  fecha: string;
  categoria: 'colorear' | 'japoneses' | 'naturaleza' | 'pinturas' | 'fantasia';
  fuente: string;
  licencia: string;
  /** versión coloreada por el autor, alineada con el dibujo (da los colores de los números) */
  colores?: string;
  /** página de donde sale la versión coloreada */
  fuenteColores?: string;
  ancho: number;
  alto: number;
}

export const CATEGORIAS: { id: ObraBiblioteca['categoria']; nombre: string }[] = [
  { id: 'colorear', nombre: 'Para colorear' },
  { id: 'fantasia', nombre: 'Fantasía y mitología' },
  { id: 'japoneses', nombre: 'Grabados japoneses' },
  { id: 'naturaleza', nombre: 'Naturaleza' },
  { id: 'pinturas', nombre: 'Pinturas famosas' },
];

/** Ruta pública de un archivo de la biblioteca (respeta la base de Vite: web, Pages y APK). */
export const urlBiblioteca = (archivo: string): string => `${import.meta.env.BASE_URL}biblioteca/${archivo}`;

let cache: Promise<ObraBiblioteca[]> | null = null;

/** Lee el catálogo una sola vez; si falta o está dañado, la biblioteca queda vacía. */
export function cargarBiblioteca(): Promise<ObraBiblioteca[]> {
  cache ??= fetch(urlBiblioteca('biblioteca.json'))
    .then((r) => (r.ok ? (r.json() as Promise<unknown>) : []))
    .then((datos) =>
      Array.isArray(datos) ? (datos as ObraBiblioteca[]).filter((o) => o?.id && o?.archivo) : [],
    )
    .catch((e: unknown) => {
      console.warn('No se pudo leer la biblioteca', e);
      return [];
    });
  return cache;
}

/**
 * Dibujo del día: el mismo para todos durante un día (según la fecha local) y distinto al
 * día siguiente. Recorre el catálogo en un orden mezclado, sin depender de internet.
 */
export function dibujoDelDia<T>(obras: readonly T[], fecha: Date): T | null {
  if (!obras.length) return null;
  const dias = Math.floor(Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()) / 86_400_000);
  // Paso coprimo con el tamaño: visita todas las obras antes de repetir.
  let paso = 7;
  while (mcd(paso, obras.length) !== 1) paso++;
  return obras[(((dias * paso) % obras.length) + obras.length) % obras.length];
}

function mcd(a: number, b: number): number {
  return b === 0 ? a : mcd(b, a % b);
}
