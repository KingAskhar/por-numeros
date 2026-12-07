import { useEffect, useRef, useState } from 'preact/hooks';
import { VERSION_PIPELINE } from '../../core/pipeline';
import type { FondoTablero, Tema } from '../../storage/preferencias';
import { listarProyectos } from '../../storage/projects';
import { guardarCopiaCompleta, importarArchivo, ACEPTA_COPIAS } from '../copias';
import { cambiarPreferencias, usePreferencias } from '../preferencias';
import { formatoDuracion } from '../dom';
import { calcularEstadisticas, type Estadisticas } from '../estadisticas';
import { aviso } from '../toast';
import { IconoAtras, Interruptor } from './componentes';
import { Guia } from './Guia';
import { rutaAnterior, volverAtras } from './navegacion';

/** Pantallas que no están en la barra de abajo: desde ellas se ofrece «Volver». */
const FUERA_DE_LA_BARRA = /^#\/(nueva|lamina)(\/|$)/;

const TEMAS: { valor: Tema; nombre: string }[] = [
  { valor: 'sistema', nombre: 'Sistema' },
  { valor: 'claro', nombre: 'Claro' },
  { valor: 'oscuro', nombre: 'Oscuro' },
];

const FONDOS: { valor: FondoTablero; nombre: string }[] = [
  { valor: 'puntos', nombre: 'Con puntos' },
  { valor: 'blanco', nombre: 'Blanco' },
];

/** Toques seguidos sobre la versión que activan o desactivan el modo desarrollador. */
const TOQUES_DESARROLLADOR = 7;
/** Si pasa más que esto entre dos toques, la cuenta vuelve a empezar. */
const PAUSA_MAXIMA_MS = 1500;

export function Configuracion() {
  const p = usePreferencias();
  const toques = useRef({ cuenta: 0, ultimo: 0 });
  const [verGuia, setVerGuia] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [vieneDeOtraPantalla] = useState(() => FUERA_DE_LA_BARRA.test(rutaAnterior() ?? ''));
  const [estadisticas, setEstadisticas] = useState<Estadisticas | null>(null);
  useEffect(() => {
    void listarProyectos()
      .then((ps) => setEstadisticas(calcularEstadisticas(ps, new Date())))
      .catch(() => setEstadisticas(null));
  }, []);

  async function copiaCompleta(): Promise<void> {
    setOcupado(true);
    try {
      const proyectos = await listarProyectos();
      if (!proyectos.length) aviso('Todavía no tienes láminas para copiar');
      else await guardarCopiaCompleta(proyectos);
    } catch (e) {
      console.error('No se pudo crear la copia', e);
      aviso('No se pudo crear la copia');
    } finally {
      setOcupado(false);
    }
  }

  function tocarVersion(): void {
    const ahora = Date.now();
    const t = toques.current;
    t.cuenta = ahora - t.ultimo > PAUSA_MAXIMA_MS ? 1 : t.cuenta + 1;
    t.ultimo = ahora;
    if (t.cuenta < TOQUES_DESARROLLADOR) return;
    t.cuenta = 0;
    const activar = !p.desarrollador;
    cambiarPreferencias({ desarrollador: activar });
    aviso(activar ? 'Modo desarrollador activado' : 'Modo desarrollador desactivado');
  }

  async function restaurar(input: HTMLInputElement): Promise<void> {
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    try {
      aviso(await importarArchivo(f));
    } catch (e) {
      aviso(e instanceof Error ? e.message : 'No se pudo importar ese archivo');
    }
  }
  return (
    <section class="pantalla configuracion">
      <div class="nueva-contenido">
        {vieneDeOtraPantalla && (
          <a class="volver" href="#/" onClick={volverAtras}>
            <IconoAtras /> Volver
          </a>
        )}
        <h1>Configuración</h1>

        <h2 class="grupo">Al pintar</h2>
        <div class="ajustes">
          <Interruptor
            etiqueta="Vibración"
            descripcion="Un toque sutil al pintar cada zona y al completar un color."
            activo={p.vibracion}
            alCambiar={(v) => cambiarPreferencias({ vibracion: v })}
          />
          <Interruptor
            etiqueta="Sonidos"
            descripcion="Una melodía corta y suave al terminar la lámina. Mientras pintas no suena nada."
            activo={p.sonido}
            alCambiar={(v) => cambiarPreferencias({ sonido: v })}
          />
          <Interruptor
            etiqueta="Animaciones"
            descripcion="Relleno que se expande, números que se desvanecen y transiciones. Manda sobre el ajuste del sistema."
            activo={p.animaciones}
            alCambiar={(v) => cambiarPreferencias({ animaciones: v })}
          />
          <Interruptor
            etiqueta="Resaltado fuerte"
            descripcion="Gris más oscuro en las zonas del color elegido; ayuda con muchos colores parecidos."
            activo={p.resaltadoFuerte}
            alCambiar={(v) => cambiarPreferencias({ resaltadoFuerte: v })}
          />
        </div>

        <h2 class="grupo">Apariencia</h2>
        <fieldset class="seg">
          <legend class="visualmente-oculto">Tema</legend>
          <div class="seg-row tres">
            {TEMAS.map((t) => (
              <label key={t.valor}>
                <input
                  type="radio"
                  name="tema"
                  checked={p.tema === t.valor}
                  onChange={() => cambiarPreferencias({ tema: t.valor })}
                />
                {t.nombre}
              </label>
            ))}
          </div>
        </fieldset>
        <p class="hint ayuda-grupo ajuste-fondo">Fondo detrás de la lámina, mientras pintas:</p>
        <fieldset class="seg">
          <legend class="visualmente-oculto">Fondo del tablero</legend>
          <div class="seg-row dos">
            {FONDOS.map((f) => (
              <label key={f.valor}>
                <input
                  type="radio"
                  name="fondo"
                  checked={p.fondoTablero === f.valor}
                  onChange={() => cambiarPreferencias({ fondoTablero: f.valor })}
                />
                {f.nombre}
              </label>
            ))}
          </div>
        </fieldset>

        <h2 class="grupo">Copia de seguridad</h2>
        <p class="hint ayuda-grupo">
          Tus láminas se guardan solo en este dispositivo. Guarda una copia antes de reinstalar la app o para
          pasarlas a otro teléfono o al computador.
        </p>
        <div class="botones-copia">
          <button class="ghost ancho" disabled={ocupado} onClick={() => void copiaCompleta()}>
            Guardar copia de todas mis láminas
          </button>
          <label class="ghost ancho importar">
            <input type="file" accept={ACEPTA_COPIAS} onChange={(e) => void restaurar(e.currentTarget)} />
            Restaurar desde una copia
          </label>
        </div>

        {estadisticas && estadisticas.laminas > 0 && (
          <>
            <h2 class="grupo">Tus estadísticas</h2>
            <dl class="estadisticas">
              <div>
                <dt>Zonas pintadas</dt>
                <dd>{estadisticas.zonas.toLocaleString('es')}</dd>
              </div>
              <div>
                <dt>Hoy</dt>
                <dd>{estadisticas.zonasHoy.toLocaleString('es')}</dd>
              </div>
              <div>
                <dt>Láminas terminadas</dt>
                <dd>
                  {estadisticas.terminadas} de {estadisticas.laminas}
                </dd>
              </div>
              <div>
                <dt>Tiempo pintando</dt>
                <dd>{formatoDuracion(estadisticas.tiempoMs)}</dd>
              </div>
              <div>
                <dt>Zonas por sesión</dt>
                <dd>{estadisticas.sesiones ? estadisticas.zonasPorSesion : '—'}</dd>
              </div>
              <div>
                <dt>Mejor sesión</dt>
                <dd>
                  {estadisticas.sesiones
                    ? `${estadisticas.mejorSesion} ${estadisticas.mejorSesion === 1 ? 'zona' : 'zonas'}`
                    : '—'}
                </dd>
              </div>
            </dl>
          </>
        )}

        {p.desarrollador && (
          <>
            <h2 class="grupo">Desarrollador</h2>
            <p class="hint ayuda-grupo">
              Herramientas para probar la app. Toca 7 veces la versión, abajo, para esconderlas.
            </p>
            <div class="ajustes">
              <Interruptor
                etiqueta="Varita mágica infinita"
                descripcion="Botón en el tablero que pinta de una vez todas las zonas del número elegido, sin límite."
                activo={p.varitaInfinita}
                alCambiar={(v) => cambiarPreferencias({ varitaInfinita: v })}
              />
              <Interruptor
                etiqueta="Pintar todo"
                descripcion="Botón en el tablero que termina la lámina de un toque."
                activo={p.pintarTodo}
                alCambiar={(v) => cambiarPreferencias({ pintarTodo: v })}
              />
            </div>
          </>
        )}

        <h2 class="grupo">Ayuda</h2>
        <button class="ghost ancho" onClick={() => setVerGuia(true)}>
          Ver la guía otra vez
        </button>

        <p class="hint" onClick={tocarVersion}>
          Por números · procesador v{VERSION_PIPELINE}. Tus láminas y ajustes se guardan solo en este
          dispositivo.
        </p>
      </div>
      {verGuia && <Guia alTerminar={() => setVerGuia(false)} />}
    </section>
  );
}
