// Fuente incluida en la app (licencia OFL): funciona sin internet, también en el APK.
import '@fontsource-variable/bricolage-grotesque';
import './styles/tokens.css';
import './styles/app.css';
import './styles/menu.css';
import { VERSION_PIPELINE } from './core/pipeline';
import { guardarProyecto, migrarDesdePrototipo, nuevoId, obtenerProyecto } from './storage/projects';
import type { Etapa, Lamina, Opciones, Proyecto } from './types';
import { cuadro, ocupado, porId } from './ui/dom';
import { mostrarPresentacion } from './ui/presentacion';
import {
  desmontarMenu,
  montarBiblioteca,
  montarConfiguracion,
  montarInicio,
  montarNuevaLamina,
} from './ui/app/montar';
import type { ImagenElegida } from './ui/imagen';
import { abrirJuego, type Juego } from './ui/juego';
import { conectarBotonAtras, esNativo } from './ui/nativo';
import { aplicarPreferencias } from './ui/preferencias';
import { aviso } from './ui/toast';
import { registrarRutaAnterior } from './ui/app/navegacion';
import { marcarSeccion, mostrarPantalla, type Seccion } from './ui/toolbar';
import { procesarEnWorker } from './worker/cliente';

const TEXTO_ETAPA: Record<Etapa, string> = {
  preparando: 'Preparando la imagen…',
  agrupando: 'Agrupando colores…',
  separando: 'Separando zonas…',
  numerando: 'Numerando zonas…',
  trazando: 'Trazando contornos…',
};

let juegoActual: Juego | null = null;
/** Cambia con cada navegación: una carga lenta sabe si sigue vigente. */
let navegacion = 0;
/** La última lámina procesada, para no regenerarla al volver a abrir el mismo proyecto. */
let cache: { clave: string; lamina: Lamina } | null = null;

const claveCache = (p: Proyecto): string => `${p.id}|${JSON.stringify(p.opciones)}`;

/** Cierre en curso: cualquier ruta lo espera, así nunca se lee un progreso a medio guardar. */
let cierre: Promise<void> = Promise.resolve();

function cerrarJuego(): Promise<void> {
  const j = juegoActual;
  juegoActual = null;
  if (j) cierre = j.cerrar().catch((e: unknown) => console.error('Error al cerrar la lámina', e));
  return cierre;
}

/** Turno de navegación actual: `vigente()` deja de ser cierto en cuanto el usuario navega a otro lado. */
function turnoActual(): () => boolean {
  const turno = navegacion;
  return () => turno === navegacion;
}

/** Pantallas de menú (Preact): inicio, nueva lámina y configuración. */
async function irAMenu(seccion: Seccion, montar: () => void): Promise<void> {
  const vigente = turnoActual();
  await cerrarJuego();
  if (!vigente()) return;
  mostrarPantalla('menu');
  marcarSeccion(seccion);
  montar();
  porId('pantallas').scrollTop = 0; // cada pantalla empieza arriba
}

const alEliminado = (id: string): void => {
  if (cache?.clave.startsWith(id)) cache = null;
};

async function irALamina(id: string): Promise<void> {
  const vigente = turnoActual();
  await cerrarJuego();
  let proyecto: Proyecto | undefined;
  try {
    proyecto = await obtenerProyecto(id);
  } catch (e) {
    console.error('No se pudo leer la lámina', e);
    aviso('No se pudo abrir la lámina');
    location.hash = '#/';
    return;
  }
  if (!vigente()) return;
  if (!proyecto) {
    aviso('No se encontró esa lámina');
    location.hash = '#/';
    return;
  }
  if (!vigente()) return;
  desmontarMenu();
  mostrarPantalla('juego');
  porId<HTMLCanvasElement>('tablero').width = 0; // no mostrar la lámina anterior mientras carga
  ocupado(true, TEXTO_ETAPA.preparando);
  await cuadro();
  try {
    const clave = claveCache(proyecto);
    const lamina =
      cache?.clave === clave
        ? cache.lamina
        : await procesarEnWorker(
            proyecto.imagenFuente,
            proyecto.opciones,
            (e) => {
              if (vigente()) ocupado(true, TEXTO_ETAPA[e]);
            },
            proyecto.imagenColores,
          );
    cache = { clave, lamina };
    if (!vigente()) return; // el usuario navegó a otro lado mientras tanto
    if (proyecto.versionPipeline !== VERSION_PIPELINE && proyecto.rellenas.some((v) => v === 1)) {
      aviso('Esta lámina se creó con otra versión: el progreso puede no coincidir');
    }
    const fuente = proyecto.opciones.revelarOriginal ? await createImageBitmap(proyecto.imagenFuente) : null;
    if (!vigente()) {
      fuente?.close();
      return;
    }
    ocupado(false);
    juegoActual = abrirJuego({ proyecto, lamina, fuente }, () => (location.hash = '#/'));
  } catch (e) {
    console.error(e);
    if (!vigente()) return;
    ocupado(false);
    aviso('No se pudo procesar la imagen. Prueba con otra.');
    location.hash = '#/';
  }
}

async function crearProyecto(imagen: ImagenElegida, opciones: Opciones): Promise<void> {
  const ahora = Date.now();
  const proyecto: Proyecto = {
    id: nuevoId(),
    nombre: imagen.nombre,
    creado: ahora,
    actualizado: ahora,
    imagenFuente: imagen.blob,
    // En pintura libre no hacen falta: cada quien elige sus colores.
    ...(imagen.colores && !opciones.pinturaLibre ? { imagenColores: imagen.colores } : {}),
    opciones,
    rellenas: new Uint8Array(0),
    orden: new Int32Array(0),
    miniatura: imagen.blob,
    versionPipeline: VERSION_PIPELINE,
    tiempoMs: 0,
  };
  try {
    await guardarProyecto(proyecto);
  } catch (e) {
    console.error('No se pudo guardar el proyecto', e);
    aviso('No hay espacio para guardar la lámina en este navegador');
    return;
  }
  location.hash = `#/lamina/${proyecto.id}`;
}

function enrutar(): void {
  navegacion++;
  ocupado(false);
  const h = location.hash;
  const m = /^#\/lamina\/([\w-]+)$/.exec(h);
  const obra = /^#\/nueva\/biblioteca\/([\w-]+)$/.exec(h);
  if (m) void irALamina(m[1]);
  else if (obra)
    void irAMenu('biblioteca', () =>
      montarNuevaLamina((imagen, opciones) => void crearProyecto(imagen, opciones), obra[1]),
    );
  else if (h === '#/biblioteca') void irAMenu('biblioteca', montarBiblioteca);
  else if (h === '#/nueva')
    void irAMenu('subidos', () =>
      montarNuevaLamina((imagen, opciones) => void crearProyecto(imagen, opciones)),
    );
  else if (h === '#/configuracion') void irAMenu('configuracion', montarConfiguracion);
  else if (h === '#/proceso') void irAMenu('proceso', () => montarInicio('proceso', alEliminado));
  else void irAMenu('subidos', () => montarInicio('subidos', alEliminado));
}

aplicarPreferencias();
conectarBotonAtras();
window.addEventListener('hashchange', (e) => {
  registrarRutaAnterior(new URL(e.oldURL).hash || '#/');
  enrutar();
});
window.addEventListener('pagehide', () => void cerrarJuego());
// Al volver desde la caché de navegación (bfcache) el juego ya se cerró: se vuelve a abrir.
window.addEventListener('pageshow', (e) => {
  if (e.persisted) enrutar();
});

void migrarDesdePrototipo(new Blob()).then((migrada) => {
  if (migrada) aviso('Se importó la lámina que tenías en el prototipo');
  enrutar();
});
mostrarPresentacion();

// App instalable y sin conexión (solo en la web publicada; el APK ya trae todo adentro).
if (import.meta.env.PROD && 'serviceWorker' in navigator && !esNativo()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e: unknown) => {
      console.warn('No se pudo activar el modo sin conexión', e);
    });
  });
}
