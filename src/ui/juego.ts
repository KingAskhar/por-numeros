import { AnimadorRelleno } from '../render/animacion';
import { COLOR_RESALTE, COLOR_RESALTE_FUERTE, Tablero, type EstadoTablero } from '../render/board';
import { Fundido } from '../render/fundido';
import { CapaNumeros } from '../render/numeros';
import { Viewport } from '../render/viewport';
import type { Lamina, Proyecto, SesionPintura } from '../types';
import { porId, vibrar } from './dom';
import { compartirObra, descargarArchivo, type ArchivosLamina } from './juego-archivos';
import { GuardadoLamina } from './juego-guardado';
import { conectarControles } from './juego-controles';
import { conectarDesarrollador, zonasPendientes } from './juego-desarrollador';
import { FinLamina } from './juego-fin';
import { Ayudas, zonaBajo, zonaParaLupa } from './juego-zonas';
import { Bandeja } from './palette';
import { empaquetarRgb, PALETA_LIBRE } from './paleta-libre';
import { sonarFin } from './sonido';
import { preferencias } from './preferencias';
import { aviso } from './toast';
import { elegirDescarga, mostrarProgreso } from './toolbar';

const VIBRACION_ZONA_MS = 8;
/** Sesiones de pintura que se guardan por lámina. */
const MAX_SESIONES = 50;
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
  const ayudas = new Ayudas(progresoValido ? (proyecto.ayudasUsadas ?? 0) : 0);
  let cerrado = false;
  // El final se crea más abajo, cuando ya existen sus piezas.
  let fin: FinLamina | null = null;
  const repitiendo = (): boolean => fin?.repitiendo ?? false;

  const ac = new AbortController();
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
  // Sesión de pintura: lo que se pinte desde ahora hasta cerrar la lámina.
  const sesion = { inicio: Date.now(), zonasAlAbrir: orden.length, msAlAbrir: proyecto.tiempoMs };
  const sesionesPrevias = (proyecto.sesiones ?? []).slice(-(MAX_SESIONES - 1));
  const guardado = new GuardadoLamina(
    proyecto.id,
    proyecto.tiempoMs,
    canvas,
    () => ({
      rellenas: rellenas.slice(),
      orden: Int32Array.from(orden),
      ayudasUsadas: ayudas.gastadas,
      versionPipeline: lamina.versionPipeline,
      ...(libre ? { coloresLibres: coloresLibres.slice() } : {}),
      sesiones: sesionesConLaActual(),
    }),
    () => !repitiendo(),
  );
  function sesionesConLaActual(): SesionPintura[] {
    const zonas = orden.length - sesion.zonasAlAbrir;
    if (zonas <= 0) return sesionesPrevias;
    return [
      ...sesionesPrevias,
      { inicio: sesion.inicio, zonas, ms: Math.max(0, guardado.tiempoMs - sesion.msAlAbrir) },
    ];
  }
  const guardar = (conMiniatura: boolean): Promise<void> => guardado.guardar(conMiniatura);
  const programarGuardado = (): void => guardado.programar();
  const archivos: ArchivosLamina = {
    lamina,
    proyectoId: proyecto.id,
    nombre: proyecto.nombre,
    fuente: revelar ? datos.fuente : null,
    coloresLibres: libre ? coloresLibres : null,
    guardar: () => guardar(false),
  };

  const estado = (): EstadoTablero => ({
    rellenas,
    seleccionado: libre ? -1 : seleccionado,
    modo: 'juego',
  });
  const animador = new AnimadorRelleno(tablero, estado);
  const porcentaje = (): number => (R ? Math.floor((orden.length / R) * 100) : 0);

  function refrescarProgreso(): void {
    mostrarProgreso(`${porcentaje()} %`);
  }

  function redibujar(): void {
    tablero.dibujar(estado());
    numeros.pedir();
  }

  function elegir(i: number): void {
    if (repitiendo()) return;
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

  /** Zona bajo el punto de cliente (cx, cy); con tolerancia si `tolerante`. */
  function zonaEn(cx: number, cy: number, tolerante = true): number {
    const p = vista.aTablero(cx, cy);
    return zonaBajo(
      lamina,
      rellenas,
      tolerante ? seleccionado : -1,
      Math.floor(p.x / K),
      Math.floor(p.y / K),
    );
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
    guardado.zonaPintada();
    animador.iniciar(z, wx, wy);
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
    // El siguiente número lo elige la persona (no se cambia solo).
    bandeja.actualizar(lamina.totalPorColor, hechos, seleccionado);
    refrescarProgreso();
  }

  function tocar(cx: number, cy: number): void {
    if (repitiendo()) return;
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
      return;
    }
    pintar(z, cx, cy);
  }

  /** Pintura libre: la zona tocada toma el color elegido (también si ya estaba pintada de otro). */
  function pintarLibre(cx: number, cy: number): void {
    const p = vista.aTablero(cx, cy);
    const z = zonaEn(cx, cy, false);
    if (z < 0) return;
    const color = empaquetarRgb(PALETA_LIBRE[seleccionado]);
    if (rellenas[z] && coloresLibres[z] === color) return;
    const nueva = !rellenas[z];
    coloresLibres[z] = color;
    if (nueva) {
      rellenas[z] = 1;
      orden.push(z);
      hechos[lamina.colorDeZona[z]]++;
      guardado.zonaPintada();
    }
    animador.iniciar(z, p.x / K, p.y / K);
    vibrar(VIBRACION_ZONA_MS);
    refrescarProgreso();
    programarGuardado();
    if (nueva && orden.length === R) terminar();
  }

  /**
   * Ayuda «buscar»: lleva a la zona pendiente más difícil de ver (la más pequeña) del número
   * elegido; si ese número ya está completo, a la más pequeña de cualquier número, y lo elige.
   */
  function lupa(): void {
    const { zona: z, cambiaNumero } = zonaParaLupa(lamina, rellenas, seleccionado, libre);
    if (z < 0 || !ayudas.gastar()) return;
    programarGuardado();
    if (cambiaNumero) elegir(lamina.colorDeZona[z]);
    const { x, y, radio } = lamina.etiquetas;
    vista.centrarEn((x[z] + 0.5) * K, (y[z] + 0.5) * K, 40 / (radio[z] * K));
    numeros.resaltar(z);
  }

  /** Modo desarrollador: pinta las zonas pendientes del color `color` (-1: todas), sin límite. */
  function pintarPendientes(color: number): void {
    if (repitiendo()) return;
    if (libre) {
      aviso('En pintura libre no hay números que completar');
      return;
    }
    const pendientes = zonasPendientes(lamina, rellenas, color);
    if (!pendientes.length) {
      aviso('Elige un número que tenga zonas pendientes');
      return;
    }
    const { x, y } = lamina.etiquetas;
    for (const z of pendientes) pintarDesde(z, x[z] + 0.5, y[z] + 0.5);
  }

  function terminar(): void {
    void guardar(true);
    sonarFin();
    mostrarFin(true);
  }

  fin = new FinLamina({
    tablero,
    numeros,
    fundido,
    vista,
    animador,
    orden,
    tiempoMs: () => guardado.tiempoMs,
    redibujar,
    compartir: () => void compartirObra(archivos, guardado.tiempoMs),
    descargar: () => void descargarArchivo('resultado', archivos),
    salir: alSalir,
  });
  const mostrarFin = (preguntar: boolean): void => fin?.mostrar(preguntar);

  // ---------- eventos ----------
  const quitarGestos = vista.conectarGestos({
    alTocar: tocar,
  });

  const soltarControles = conectarControles(
    vista,
    contenedor,
    {
      cambiarColor: (paso) => elegir((seleccionado + coloresBandeja.length + paso) % coloresBandeja.length),
      lupa,
      descargar: () =>
        void elegirDescarga(R > 0 && orden.length === R).then(
          (tipo) => tipo && descargarArchivo(tipo, archivos),
        ),
      alOcultar: () => void guardar(false),
      alMostrar: () => guardado.reanudar(),
    },
    ac.signal,
  );
  conectarDesarrollador(
    { varita: () => pintarPendientes(seleccionado), pintarTodo: () => pintarPendientes(-1) },
    ac.signal,
  );

  // ---------- arranque ----------
  seleccionado = 0;
  if (libre || !siguienteIncompleto()) elegir(0);
  if (libre) redibujar(); // en pintura libre elegir un color no redibuja
  vista.ajustar();
  refrescarProgreso();
  ayudas.mostrar();
  void document.fonts?.ready.then(() => numeros.pedir());
  void guardar(true);
  if (R > 0 && orden.length === R) mostrarFin(false);

  return {
    async cerrar() {
      if (cerrado) return;
      cerrado = true;
      fin?.cerrar();
      animador.detener();
      fundido.detener();
      ac.abort();
      quitarGestos();
      soltarControles();
      await guardar(true);
      bandeja.desconectar();
      numeros.lamina = null;
      numeros.pedir();
      datos.fuente?.close();
    },
  };
}
