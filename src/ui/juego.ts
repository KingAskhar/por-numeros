import { AnimadorRelleno } from '../render/animacion';
import { COLOR_RESALTE, COLOR_RESALTE_FUERTE, Tablero, type EstadoTablero } from '../render/board';
import { descargar, laminaPNG, laminaSVG, miniatura, resultadoPNG } from '../render/export';
import { CapaNumeros } from '../render/numeros';
import { Viewport } from '../render/viewport';
import { actualizarProgreso, type CambiosProgreso } from '../storage/projects';
import type { Lamina, Proyecto } from '../types';
import { celebrar, reproducir } from './celebracion';
import { porId, vibrar } from './dom';
import { Bandeja } from './palette';
import { preferencias } from './preferencias';
import { aviso } from './toast';
import { elegirDescarga, mostrarProgreso } from './toolbar';

const GUARDAR_TRAS_MS = 600;
const MINIATURA_CADA = 15;
/** Un hueco mayor sin pintar no cuenta como tiempo coloreando. */
const PAUSA_MAX_MS = 120_000;
const ZOOM_PASO = 1.5;
const DESPLAZAMIENTO_TECLA = 60;
const VIBRACION_ZONA_MS = 8;
const VIBRACION_COLOR_MS = 30;

export interface DatosJuego {
  proyecto: Proyecto;
  lamina: Lamina;
  fuente: ImageBitmap | null;
}

export interface Juego {
  cerrar(): Promise<void>;
}

/** Pantalla de juego: pinta zonas, guarda el progreso y celebra al terminar. */
export function abrirJuego(datos: DatosJuego, alSalir: () => void): Juego {
  const { proyecto, lamina } = datos;
  const R = lamina.colorDeZona.length;
  const P = lamina.paleta.length;
  const K = lamina.escala;
  const W = lamina.ancho;
  const progresoValido = proyecto.rellenas.length === R;
  const rellenas = progresoValido ? new Uint8Array(proyecto.rellenas) : new Uint8Array(R);
  const orden: number[] = progresoValido
    ? Array.from(proyecto.orden).filter((z) => z >= 0 && z < R && rellenas[z])
    : [];
  const enOrden = new Set(orden);
  for (let z = 0; z < R; z++) if (rellenas[z] && !enOrden.has(z)) orden.push(z);
  const hechos = new Int32Array(P);
  for (let z = 0; z < R; z++) if (rellenas[z]) hechos[lamina.colorDeZona[z]]++;
  if (!progresoValido && proyecto.rellenas.length > 0) {
    aviso('La lámina cambió de versión: el progreso anterior no coincide y se reinició');
  }

  let seleccionado = 0;
  let vistaResultado = false;
  let cursorLupa = 0;
  let desdeMiniatura = 0;
  let tiempoMs = proyecto.tiempoMs;
  let marcaTiempo = performance.now();
  let temporizadorGuardar = 0;
  let cancelarRepeticion: (() => void) | null = null;
  let avisoArrastre = false;
  let cerrado = false;

  const ac = new AbortController();
  const senal = { signal: ac.signal };
  const canvas = porId<HTMLCanvasElement>('tablero');
  const contenedor = porId('viewport');
  const revelar = proyecto.opciones.revelarOriginal && datos.fuente !== null;
  const tablero = new Tablero(
    canvas,
    lamina,
    revelar ? datos.fuente : null,
    preferencias().resaltadoFuerte ? COLOR_RESALTE_FUERTE : COLOR_RESALTE,
  );
  const vista = new Viewport(contenedor, canvas, () => numeros.pedir());
  const numeros = new CapaNumeros(porId('capaNumeros'), vista);
  numeros.lamina = lamina;
  numeros.rellenas = rellenas;
  numeros.visible = true;
  vista.configurar(canvas.width, canvas.height);
  const bandeja = new Bandeja(porId('bandeja'), lamina.paleta, elegir);

  const estado = (): EstadoTablero => ({
    rellenas,
    seleccionado,
    modo: vistaResultado ? 'resultado' : 'juego',
  });
  const animador = new AnimadorRelleno(tablero, estado);
  const porcentaje = (): number => (R ? Math.floor((orden.length / R) * 100) : 0);
  const totalBloques = lamina.bloqueDeColor.length ? Math.max(...lamina.bloqueDeColor) + 1 : 1;

  function refrescarProgreso(): void {
    const texto =
      totalBloques > 1
        ? `${porcentaje()} % · bloque ${lamina.bloqueDeColor[seleccionado] + 1}/${totalBloques}`
        : `${porcentaje()} %`;
    mostrarProgreso(texto);
  }

  function bloqueCompleto(b: number): boolean {
    for (let c = 0; c < P; c++)
      if (lamina.bloqueDeColor[c] === b && hechos[c] < lamina.totalPorColor[c]) return false;
    return true;
  }

  /** Lleva la vista, con una transición, a las zonas pendientes del bloque `b`. */
  function enfocarBloque(b: number): void {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let z = 0; z < R; z++) {
      if (rellenas[z] || lamina.bloqueDeColor[lamina.colorDeZona[z]] !== b) continue;
      const i = z * 4;
      x0 = Math.min(x0, lamina.bbox[i]);
      y0 = Math.min(y0, lamina.bbox[i + 1]);
      x1 = Math.max(x1, lamina.bbox[i + 2] + 1);
      y1 = Math.max(y1, lamina.bbox[i + 3] + 1);
    }
    if (x1 > x0) vista.encuadrar(x0 * K, y0 * K, x1 * K, y1 * K);
  }

  function redibujar(): void {
    tablero.dibujar(estado());
    numeros.visible = !vistaResultado;
    numeros.pedir();
  }

  function elegir(i: number): void {
    if (cancelarRepeticion) return;
    seleccionado = i;
    cursorLupa = 0;
    refrescarProgreso();
    bandeja.actualizar(lamina.totalPorColor, hechos, seleccionado);
    bandeja.enfocar(i);
    redibujar();
  }

  function siguienteIncompleto(): boolean {
    for (let j = 0; j < P; j++) {
      const i = (seleccionado + j) % P;
      if (hechos[i] < lamina.totalPorColor[i]) {
        elegir(i);
        return true;
      }
    }
    bandeja.actualizar(lamina.totalPorColor, hechos, seleccionado);
    return false;
  }

  /** Zona bajo el puntero; con tolerancia, prefiere una vecina del color elegido a 1 px. */
  function zonaEn(cx: number, cy: number): number {
    const p = vista.aTablero(cx, cy);
    const x = Math.floor(p.x / K);
    const y = Math.floor(p.y / K);
    if (x < 0 || y < 0 || x >= W || y >= lamina.alto) return -1;
    const z = lamina.zonaDePixel[y * W + x];
    if (!rellenas[z] && lamina.colorDeZona[z] === seleccionado) return z;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= lamina.alto) continue;
        const q = lamina.zonaDePixel[yy * W + xx];
        if (!rellenas[q] && lamina.colorDeZona[q] === seleccionado) return q;
      }
    }
    return z;
  }

  /** Pinta la zona `z`; el color se expande desde el punto de cliente (cx, cy). */
  function pintar(z: number, cx: number, cy: number): void {
    const c = lamina.colorDeZona[z];
    rellenas[z] = 1;
    orden.push(z);
    hechos[c]++;
    desdeMiniatura++;
    const p = vista.aTablero(cx, cy);
    animador.iniciar(z, p.x / K, p.y / K);
    numeros.desvanecer(z);
    refrescarProgreso();
    programarGuardado();
    if (hechos[c] < lamina.totalPorColor[c]) {
      vibrar(VIBRACION_ZONA_MS);
      bandeja.actualizar(lamina.totalPorColor, hechos, seleccionado);
      return;
    }
    vibrar(VIBRACION_COLOR_MS);
    if (orden.length === R) {
      bandeja.actualizar(lamina.totalPorColor, hechos, seleccionado);
      terminar();
      return;
    }
    const bloqueAntes = lamina.bloqueDeColor[c];
    siguienteIncompleto();
    const bloqueNuevo = lamina.bloqueDeColor[seleccionado];
    if (bloqueNuevo !== bloqueAntes && bloqueCompleto(bloqueAntes)) {
      aviso(`¡Bloque ${bloqueAntes + 1} completo! Sigue el ${bloqueNuevo + 1} de ${totalBloques}`);
      enfocarBloque(bloqueNuevo);
    }
    refrescarProgreso();
  }

  function tocar(cx: number, cy: number): void {
    if (vistaResultado || cancelarRepeticion) return;
    const z = zonaEn(cx, cy);
    if (z < 0 || rellenas[z]) return;
    const c = lamina.colorDeZona[z];
    if (c !== seleccionado) {
      aviso(`Esa zona es el número ${c + 1}`);
      vibrar(40);
      return;
    }
    pintar(z, cx, cy);
  }

  function arrastrar(cx: number, cy: number): void {
    if (vistaResultado || cancelarRepeticion) return;
    const z = zonaEn(cx, cy);
    if (z >= 0 && !rellenas[z] && lamina.colorDeZona[z] === seleccionado) pintar(z, cx, cy);
  }

  function lupa(): void {
    const pendientes: number[] = [];
    for (let z = 0; z < R; z++)
      if (!rellenas[z] && lamina.colorDeZona[z] === seleccionado) pendientes.push(z);
    if (!pendientes.length) {
      aviso('Ya no quedan zonas de este color');
      return;
    }
    pendientes.sort((a, b) => lamina.etiquetas.radio[b] - lamina.etiquetas.radio[a]);
    const z = pendientes[cursorLupa % pendientes.length];
    cursorLupa++;
    const { x, y, radio } = lamina.etiquetas;
    vista.centrarEn((x[z] + 0.5) * K, (y[z] + 0.5) * K, 40 / (radio[z] * K));
    numeros.resaltar(z);
    const n = pendientes.length;
    aviso(
      n === 1
        ? `Queda 1 zona del número ${seleccionado + 1}`
        : `Quedan ${n} zonas del número ${seleccionado + 1}`,
    );
  }

  function acumularTiempo(): void {
    const ahora = performance.now();
    if (document.visibilityState === 'visible') tiempoMs += Math.min(ahora - marcaTiempo, PAUSA_MAX_MS);
    marcaTiempo = ahora;
  }

  function programarGuardado(): void {
    window.clearTimeout(temporizadorGuardar);
    temporizadorGuardar = window.setTimeout(
      () => void guardar(desdeMiniatura >= MINIATURA_CADA),
      GUARDAR_TRAS_MS,
    );
  }

  /** Los guardados van en cola: uno viejo nunca pisa a uno más nuevo. */
  let colaGuardado: Promise<void> = Promise.resolve();
  function guardar(conMiniatura: boolean): Promise<void> {
    colaGuardado = colaGuardado.then(() => guardarAhora(conMiniatura));
    return colaGuardado;
  }

  async function guardarAhora(conMiniatura: boolean): Promise<void> {
    window.clearTimeout(temporizadorGuardar);
    acumularTiempo();
    const cambios: CambiosProgreso = {
      rellenas: rellenas.slice(),
      orden: Int32Array.from(orden),
      tiempoMs,
      versionPipeline: lamina.versionPipeline,
    };
    try {
      if (conMiniatura && !vistaResultado && !cancelarRepeticion) {
        cambios.miniatura = await miniatura(canvas);
        desdeMiniatura = 0;
      }
      await actualizarProgreso(proyecto.id, cambios);
    } catch (e) {
      console.error('No se pudo guardar el progreso', e);
      aviso('No se pudo guardar el progreso');
    }
  }

  async function descargarArchivo(tipo: 'svg' | 'lamina' | 'resultado'): Promise<void> {
    const base =
      proyecto.nombre
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase() || 'lamina';
    try {
      if (tipo === 'svg') descargar(laminaSVG(lamina, proyecto.nombre), `${base}-lamina.svg`);
      else if (tipo === 'lamina') descargar(await laminaPNG(lamina), `${base}-lamina.png`);
      else descargar(await resultadoPNG(lamina, revelar ? datos.fuente : null), `${base}-resultado.png`);
    } catch (e) {
      console.error('No se pudo exportar', e);
      aviso('No se pudo crear el archivo');
    }
  }

  function terminar(): void {
    void guardar(true);
    vista.ajustar();
    celebrar({
      tiempoMs,
      zonas: R,
      alRepetir: () => {
        if (cerrado) return;
        vista.ajustar();
        animador.detener();
        cancelarRepeticion = reproducir(tablero, numeros, orden, () => {
          cancelarRepeticion = null;
          redibujar();
        });
      },
      alDescargar: () => {
        if (!cerrado) void descargarArchivo('resultado');
      },
      alGaleria: () => {
        if (!cerrado) alSalir();
      },
    });
  }

  // ---------- eventos ----------
  const quitarGestos = vista.conectarGestos({
    alTocar: tocar,
    alIniciarPintura: (cx, cy) => {
      if (vistaResultado) return;
      vibrar(15);
      if (!avisoArrastre) {
        aviso(`Arrastra para pintar las zonas del número ${seleccionado + 1}`);
        avisoArrastre = true;
      }
      arrastrar(cx, cy);
    },
    alPintarArrastrando: arrastrar,
  });

  porId('zMas').addEventListener('click', () => vista.zoomCentro(ZOOM_PASO), senal);
  porId('zMenos').addEventListener('click', () => vista.zoomCentro(1 / ZOOM_PASO), senal);
  porId('zAjustar').addEventListener('click', () => vista.ajustar(), senal);
  porId('zLupa').addEventListener('click', lupa, senal);
  const btnResultado = porId('btnResultado');
  btnResultado.setAttribute('aria-pressed', 'false');
  btnResultado.addEventListener(
    'click',
    () => {
      if (cancelarRepeticion) return;
      animador.detener();
      vistaResultado = !vistaResultado;
      btnResultado.setAttribute('aria-pressed', String(vistaResultado));
      redibujar();
    },
    senal,
  );
  porId('btnDescargar').addEventListener(
    'click',
    async () => {
      const tipo = await elegirDescarga();
      if (tipo) await descargarArchivo(tipo);
    },
    senal,
  );

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return; // no robar el zoom del navegador
      if (e.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return;
      const acciones: Record<string, () => void> = {
        '+': () => vista.zoomCentro(ZOOM_PASO),
        '=': () => vista.zoomCentro(ZOOM_PASO),
        '-': () => vista.zoomCentro(1 / ZOOM_PASO),
        '0': () => vista.ajustar(),
        ArrowLeft: () => vista.desplazar(DESPLAZAMIENTO_TECLA, 0),
        ArrowRight: () => vista.desplazar(-DESPLAZAMIENTO_TECLA, 0),
        ArrowUp: () => vista.desplazar(0, DESPLAZAMIENTO_TECLA),
        ArrowDown: () => vista.desplazar(0, -DESPLAZAMIENTO_TECLA),
        '[': () => elegir((seleccionado + P - 1) % P),
        ']': () => elegir((seleccionado + 1) % P),
      };
      const accion = acciones[e.key];
      if (accion) {
        e.preventDefault();
        accion();
      }
    },
    senal,
  );

  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState === 'hidden') void guardar(false);
      else marcaTiempo = performance.now();
    },
    senal,
  );

  let anchoPrevio = 0;
  const observador = new ResizeObserver((entradas) => {
    const w = entradas[0].contentRect.width;
    if (Math.abs(w - anchoPrevio) > 1) {
      anchoPrevio = w;
      vista.ajustar();
    }
  });
  observador.observe(contenedor);

  // ---------- arranque ----------
  seleccionado = 0;
  if (!siguienteIncompleto()) elegir(0);
  vista.ajustar();
  refrescarProgreso();
  // Por bloques: primero se ve la lámina completa y luego la vista se acerca al bloque actual.
  if (totalBloques > 1 && orden.length < R) {
    const temporizador = window.setTimeout(() => enfocarBloque(lamina.bloqueDeColor[seleccionado]), 800);
    ac.signal.addEventListener('abort', () => window.clearTimeout(temporizador));
  }
  void document.fonts?.ready.then(() => numeros.pedir());
  void guardar(true);

  return {
    async cerrar() {
      if (cerrado) return;
      cerrado = true;
      const dlgFin = porId<HTMLDialogElement>('dlgFin');
      if (dlgFin.open) dlgFin.close();
      animador.detener();
      cancelarRepeticion?.();
      ac.abort();
      quitarGestos();
      observador.disconnect();
      await guardar(true);
      bandeja.desconectar();
      numeros.lamina = null;
      numeros.pedir();
      datos.fuente?.close();
    },
  };
}
