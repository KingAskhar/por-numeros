import { AnimadorRelleno } from '../render/animacion';
import { COLOR_RESALTE, COLOR_RESALTE_FUERTE, Tablero, type EstadoTablero } from '../render/board';
import { laminaPNG, laminaSVG, miniatura, resultadoPNG } from '../render/export';
import { Fundido } from '../render/fundido';
import { CapaNumeros } from '../render/numeros';
import { laminaPDF } from '../render/pdf';
import { Viewport } from '../render/viewport';
import { actualizarProgreso, obtenerProyecto, type CambiosProgreso } from '../storage/projects';
import type { Lamina, Proyecto } from '../types';
import { celebrar, reproducir } from './celebracion';
import { porId, vibrar } from './dom';
import { guardarCopiaLamina } from './copias';
import { compartirArchivo, guardarArchivo } from './nativo';
import { Bandeja } from './palette';
import { empaquetarRgb, PALETA_LIBRE } from './paleta-libre';
import { sonarColorCompleto, sonarError, sonarFin, sonarZona } from './sonido';
import { preferencias } from './preferencias';
import { aviso } from './toast';
import { elegirDescarga, mostrarProgreso, type TipoDescarga } from './toolbar';

const GUARDAR_TRAS_MS = 600;
const MINIATURA_CADA = 15;
/** Un hueco mayor sin pintar no cuenta como tiempo coloreando. */
const PAUSA_MAX_MS = 120_000;
const ZOOM_PASO = 1.5;
const DESPLAZAMIENTO_TECLA = 60;
const AYUDAS_POR_DIBUJO = 2;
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
  /** Pintura libre (solo dibujos en blanco y negro): cualquier color en cualquier zona, sin números. */
  const libre = proyecto.opciones.pinturaLibre && lamina.esDibujo;
  const coloresLibres = new Int32Array(R).fill(-1);
  if (libre && progresoValido && proyecto.coloresLibres?.length === R)
    coloresLibres.set(proyecto.coloresLibres);
  if (!progresoValido && proyecto.rellenas.length > 0) {
    aviso('La lámina cambió de versión: el progreso anterior no coincide y se reinició');
  }

  let seleccionado = 0;
  let vistaResultado = false;
  let desdeMiniatura = 0;
  let tiempoMs = proyecto.tiempoMs;
  let marcaTiempo = performance.now();
  let temporizadorGuardar = 0;
  let cancelarRepeticion: (() => void) | null = null;
  let ocultarFin: (() => void) | null = null;
  let ayudasUsadas = progresoValido ? (proyecto.ayudasUsadas ?? 0) : 0;
  let cerrado = false;

  const ac = new AbortController();
  const senal = { signal: ac.signal };
  const canvas = porId<HTMLCanvasElement>('tablero');
  const contenedor = porId('viewport');
  // En un dibujo en blanco y negro la imagen original no tiene colores que revelar.
  const revelar = proyecto.opciones.revelarOriginal && !lamina.esDibujo && datos.fuente !== null;
  const tablero = new Tablero(
    canvas,
    lamina,
    revelar ? datos.fuente : null,
    preferencias().resaltadoFuerte ? COLOR_RESALTE_FUERTE : COLOR_RESALTE,
  );
  if (libre) tablero.usarColoresLibres(coloresLibres);
  const vista = new Viewport(contenedor, canvas, () => numeros.pedir());
  const numeros = new CapaNumeros(porId('capaNumeros'), vista);
  numeros.lamina = libre ? null : lamina;
  numeros.rellenas = rellenas;
  numeros.visible = true;
  vista.configurar(canvas.width, canvas.height);
  const coloresBandeja = libre ? PALETA_LIBRE : lamina.paleta;
  const bandeja = new Bandeja(porId('bandeja'), coloresBandeja, elegir, libre);
  const fundido = new Fundido(canvas);

  const estado = (): EstadoTablero => ({
    rellenas,
    seleccionado: libre ? -1 : seleccionado,
    modo: vistaResultado ? 'resultado' : 'juego',
  });
  const animador = new AnimadorRelleno(tablero, estado);
  const porcentaje = (): number => (R ? Math.floor((orden.length / R) * 100) : 0);

  function refrescarProgreso(): void {
    mostrarProgreso(`${porcentaje()} %`);
  }

  function redibujar(): void {
    tablero.dibujar(estado());
    numeros.visible = !vistaResultado;
    numeros.pedir();
  }

  function elegir(i: number): void {
    if (cancelarRepeticion) return;
    seleccionado = i;
    if (libre) {
      bandeja.actualizar(lamina.totalPorColor, hechos, seleccionado);
      bandeja.enfocar(i);
      return;
    }
    refrescarProgreso();
    bandeja.actualizar(lamina.totalPorColor, hechos, seleccionado);
    bandeja.enfocar(i);
    fundido.cambiar(redibujar);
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
    const p = vista.aTablero(cx, cy);
    pintarDesde(z, p.x / K, p.y / K);
  }

  /** Pinta la zona `z`; el color se expande desde (wx, wy), en píxeles de trabajo. */
  function pintarDesde(z: number, wx: number, wy: number): void {
    if (rellenas[z]) return;
    const c = lamina.colorDeZona[z];
    rellenas[z] = 1;
    orden.push(z);
    hechos[c]++;
    desdeMiniatura++;
    animador.iniciar(z, wx, wy);
    numeros.desvanecer(z);
    refrescarProgreso();
    programarGuardado();
    if (hechos[c] < lamina.totalPorColor[c]) {
      vibrar(VIBRACION_ZONA_MS);
      sonarZona();
      bandeja.actualizar(lamina.totalPorColor, hechos, seleccionado);
      return;
    }
    vibrar(VIBRACION_COLOR_MS);
    if (orden.length < R) sonarColorCompleto();
    if (orden.length === R) {
      bandeja.actualizar(lamina.totalPorColor, hechos, seleccionado);
      terminar();
      return;
    }
    // El siguiente número lo elige la persona (no se cambia solo).
    bandeja.actualizar(lamina.totalPorColor, hechos, seleccionado);
    refrescarProgreso();
  }

  function tocar(cx: number, cy: number): void {
    if (vistaResultado || cancelarRepeticion) return;
    if (libre) {
      pintarLibre(cx, cy);
      return;
    }
    const z = zonaEn(cx, cy);
    if (z < 0 || rellenas[z]) return;
    const c = lamina.colorDeZona[z];
    if (c !== seleccionado) {
      aviso(`Esa zona es el número ${c + 1}`);
      vibrar(40);
      sonarError();
      return;
    }
    pintar(z, cx, cy);
  }

  /** Pintura libre: la zona tocada toma el color elegido (también si ya estaba pintada de otro). */
  function pintarLibre(cx: number, cy: number): void {
    const p = vista.aTablero(cx, cy);
    const x = Math.floor(p.x / K);
    const y = Math.floor(p.y / K);
    if (x < 0 || y < 0 || x >= W || y >= lamina.alto) return;
    const z = lamina.zonaDePixel[y * W + x];
    const color = empaquetarRgb(PALETA_LIBRE[seleccionado]);
    if (rellenas[z] && coloresLibres[z] === color) return;
    const nueva = !rellenas[z];
    coloresLibres[z] = color;
    if (nueva) {
      rellenas[z] = 1;
      orden.push(z);
      hechos[lamina.colorDeZona[z]]++;
      desdeMiniatura++;
    }
    animador.iniciar(z, p.x / K, p.y / K);
    vibrar(VIBRACION_ZONA_MS);
    sonarZona();
    refrescarProgreso();
    programarGuardado();
    if (nueva && orden.length === R) terminar();
  }

  /** Gasta una ayuda si quedan; si no, avisa y devuelve false. */
  function gastarAyuda(): boolean {
    if (ayudasUsadas >= AYUDAS_POR_DIBUJO) {
      aviso('Ya usaste las ayudas de este dibujo');
      vibrar(40);
      return false;
    }
    ayudasUsadas++;
    mostrarAyudas();
    programarGuardado();
    return true;
  }

  /** Ayudas de la lupa que quedan en este dibujo. */
  function mostrarAyudas(): void {
    const quedan = AYUDAS_POR_DIBUJO - ayudasUsadas;
    for (const boton of document.querySelectorAll<HTMLElement>('#juego .herramienta')) {
      const insignia = boton.querySelector('.insignia');
      if (insignia) insignia.textContent = String(quedan);
      boton.classList.toggle('agotado', quedan === 0);
    }
    porId('zLupa').setAttribute('aria-label', `Ayuda: llevar a una zona pendiente (quedan ${quedan})`);
  }

  /**
   * Ayuda «buscar»: lleva a la zona pendiente más difícil de ver (la más pequeña) del número
   * elegido; si ese número ya está completo, a la más pequeña de cualquier número, y lo elige.
   */
  function lupa(): void {
    let mejor = -1;
    let mejorDeOtro = -1;
    for (let z = 0; z < R; z++) {
      if (rellenas[z]) continue;
      const area = lamina.areaDeZona[z];
      if (libre || lamina.colorDeZona[z] === seleccionado) {
        if (mejor < 0 || area < lamina.areaDeZona[mejor]) mejor = z;
      } else if (mejorDeOtro < 0 || area < lamina.areaDeZona[mejorDeOtro]) mejorDeOtro = z;
    }
    const z = mejor >= 0 ? mejor : mejorDeOtro;
    if (z < 0 || !gastarAyuda()) return;
    if (mejor < 0) elegir(lamina.colorDeZona[z]);
    const { x, y, radio } = lamina.etiquetas;
    vista.centrarEn((x[z] + 0.5) * K, (y[z] + 0.5) * K, 40 / (radio[z] * K));
    numeros.resaltar(z);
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
      ayudasUsadas,
      versionPipeline: lamina.versionPipeline,
    };
    if (libre) cambios.coloresLibres = coloresLibres.slice();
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

  async function descargarArchivo(tipo: TipoDescarga): Promise<void> {
    const base =
      proyecto.nombre
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase() || 'lamina';
    try {
      if (tipo === 'copia') {
        // Primero se guarda el progreso, así la copia lleva lo último que se pintó.
        await guardar(false);
        const actual = await obtenerProyecto(proyecto.id);
        if (actual) await guardarCopiaLamina(actual);
      } else if (tipo === 'pdf') {
        await guardarArchivo(await laminaPDF(lamina, proyecto.nombre), `${base}-lamina.pdf`);
      } else if (tipo === 'svg')
        await guardarArchivo(laminaSVG(lamina, proyecto.nombre), `${base}-lamina.svg`);
      else if (tipo === 'lamina') await guardarArchivo(await laminaPNG(lamina), `${base}-lamina.png`);
      else {
        const png = await resultadoPNG(lamina, revelar ? datos.fuente : null, libre ? coloresLibres : null);
        await guardarArchivo(png, `${base}-resultado.png`);
      }
    } catch (e) {
      console.error('No se pudo exportar', e);
      aviso('No se pudo crear el archivo');
    }
  }

  /** Comparte la imagen terminada con el menú del sistema (o la descarga si no hay). */
  async function compartirObra(): Promise<void> {
    try {
      const png = await resultadoPNG(lamina, revelar ? datos.fuente : null, libre ? coloresLibres : null);
      const minutos = Math.max(1, Math.round(tiempoMs / 60000));
      await compartirArchivo(
        png,
        `${proyecto.nombre}.png`,
        `Pinté «${proyecto.nombre}» en ${minutos} min con Por números`,
      );
    } catch (e) {
      console.error('No se pudo compartir', e);
      aviso('No se pudo compartir la imagen');
    }
  }

  function terminar(): void {
    void guardar(true);
    sonarFin();
    mostrarFin(true);
  }

  /**
   * Panel de lámina completa, abajo de la imagen en lugar de la bandeja. Al terminar primero
   * pregunta si se quiere ver la repetición; al abrir una lámina ya terminada, o después de
   * la repetición, muestra directo el menú.
   */
  function mostrarFin(preguntar: boolean): void {
    if (cerrado) return;
    ocultarFin?.();
    porId('bandeja').hidden = true;
    ocultarFin = celebrar(
      {
        tiempoMs,
        zonas: R,
        alRepetir: () => {
          if (cerrado || cancelarRepeticion) return;
          ocultarFin?.();
          ocultarFin = null;
          vista.ajustar();
          animador.detener();
          cancelarRepeticion = reproducir(tablero, numeros, orden, () => {
            cancelarRepeticion = null;
            redibujar();
            mostrarFin(false);
          });
        },
        alCompartir: () => {
          if (!cerrado) void compartirObra();
        },
        alDescargar: () => {
          if (!cerrado) void descargarArchivo('resultado');
        },
        alGaleria: () => {
          if (!cerrado) alSalir();
        },
      },
      preguntar,
    );
    // El panel le quita alto al tablero: se vuelve a encuadrar la imagen completa arriba.
    vista.ajustar();
  }

  // ---------- eventos ----------
  const quitarGestos = vista.conectarGestos({
    alTocar: tocar,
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
        '[': () => elegir((seleccionado + coloresBandeja.length - 1) % coloresBandeja.length),
        ']': () => elegir((seleccionado + 1) % coloresBandeja.length),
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
  if (libre || !siguienteIncompleto()) elegir(0);
  if (libre) redibujar(); // en pintura libre elegir un color no redibuja
  vista.ajustar();
  refrescarProgreso();
  mostrarAyudas();
  void document.fonts?.ready.then(() => numeros.pedir());
  void guardar(true);
  if (R > 0 && orden.length === R) mostrarFin(false);

  return {
    async cerrar() {
      if (cerrado) return;
      cerrado = true;
      ocultarFin?.();
      ocultarFin = null;
      animador.detener();
      fundido.detener();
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
