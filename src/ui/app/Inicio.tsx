import { useEffect, useMemo, useState } from 'preact/hooks';
import { eliminarProyecto, listarProyectos } from '../../storage/projects';
import type { Proyecto } from '../../types';
import { formatoDuracion } from '../dom';
import { usePreferencias } from '../preferencias';
import { ACEPTA_COPIAS, importarArchivo } from '../copias';
import { aviso } from '../toast';
import { Anillo, Dialogo, IconoMas, IconoPapelera } from './componentes';
import { cargarBiblioteca, dibujoDelDia, type ObraBiblioteca, urlBiblioteca } from './biblioteca-datos';
import { Guia } from './Guia';
import { presentacionTerminada } from '../presentacion';
import { NOMBRE_DIFICULTAD } from './textos';

const porcentaje = (p: Proyecto): number => {
  const total = p.rellenas.length;
  if (!total) return 0;
  let hechas = 0;
  for (let i = 0; i < total; i++) hechas += p.rellenas[i];
  return Math.floor((hechas / total) * 100);
};

/** «subidos»: subir una imagen y las láminas terminadas; «proceso»: las que van a medias. */
export type VistaInicio = 'subidos' | 'proceso';

/** URL temporal para una miniatura; se libera al desmontar. */
function useUrl(blob: Blob): string {
  const url = useMemo(() => URL.createObjectURL(blob), [blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return url;
}

function Tarjeta(props: { p: Proyecto; pct: number; i: number; alEliminar: () => void }) {
  const { p, pct } = props;
  const url = useUrl(p.miniatura);
  return (
    <li class="tarjeta" style={{ '--i': props.i }}>
      <a class="tarjeta-abrir" href={`#/lamina/${p.id}`} aria-label={`Abrir ${p.nombre}, ${pct} % pintado`}>
        <img src={url} alt="" loading="lazy" />
        <div class="tarjeta-info">
          <span class="tarjeta-nombre">{p.nombre}</span>
          <span class="tarjeta-meta">
            {[
              p.opciones.pinturaLibre
                ? 'Pintura libre'
                : p.opciones.dificultad === 'auto'
                  ? ''
                  : NOMBRE_DIFICULTAD[p.opciones.dificultad],
              p.tiempoMs > 0 ? formatoDuracion(p.tiempoMs) : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
        <span class="tarjeta-anillo">
          <Anillo porcentaje={pct} tam={40} />
        </span>
      </a>
      <button
        class="tarjeta-borrar"
        aria-label={`Eliminar ${p.nombre}`}
        title="Eliminar"
        onClick={props.alEliminar}
      >
        <IconoPapelera />
      </button>
    </li>
  );
}

export function Inicio(props: { vista: VistaInicio; alEliminado: (id: string) => void }) {
  const prefs = usePreferencias();
  const [proyectos, setProyectos] = useState<Proyecto[] | null>(null);
  const [porEliminar, setPorEliminar] = useState<Proyecto | null>(null);
  const [delDia, setDelDia] = useState<ObraBiblioteca | null>(null);
  const [guiaLista, setGuiaLista] = useState(false);
  useEffect(() => {
    void presentacionTerminada.then(() => setGuiaLista(true));
  }, []);
  useEffect(() => {
    void cargarBiblioteca().then((obras) => {
      // El dibujo del día sale de las páginas para colorear, si las hay.
      const paraColorear = obras.filter((o) => o.categoria === 'colorear');
      setDelDia(dibujoDelDia(paraColorear.length ? paraColorear : obras, new Date()));
    });
  }, []);

  const cargar = (): void => {
    listarProyectos()
      .then(setProyectos)
      .catch((e: unknown) => {
        console.error('No se pudo leer la galería', e);
        aviso('No se pudieron cargar tus láminas');
        setProyectos([]);
      });
  };
  useEffect(cargar, []);

  const conPct = (proyectos ?? []).map((p) => ({ p, pct: porcentaje(p) }));
  const enProgreso = conPct.filter((x) => x.pct < 100);
  const terminadas = conPct.filter((x) => x.pct === 100);
  const enSubidos = props.vista === 'subidos';
  const lista = enSubidos ? terminadas : enProgreso;

  async function confirmarEliminar(valor: string): Promise<void> {
    const p = porEliminar;
    setPorEliminar(null);
    if (valor !== 'eliminar' || !p) return;
    try {
      await eliminarProyecto(p.id);
      props.alEliminado(p.id);
      aviso('Lámina eliminada');
      cargar();
    } catch (e) {
      console.error('No se pudo eliminar', e);
      aviso('No se pudo eliminar la lámina');
    }
  }

  async function importar(input: HTMLInputElement): Promise<void> {
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    try {
      aviso(await importarArchivo(f));
      cargar();
    } catch (e) {
      aviso(e instanceof Error ? e.message : 'No se pudo importar ese archivo');
    }
  }

  if (proyectos === null) return <section class="pantalla inicio" aria-busy="true" />;

  return (
    <section class="pantalla inicio" aria-labelledby="tituloGaleria">
      <header class="inicio-cabecera">
        <div class="inicio-titulo">
          <h1 id="tituloGaleria">{enSubidos ? 'Mis láminas' : 'En proceso'}</h1>
          {enSubidos && (
            <label class="ghost importar">
              <input type="file" accept={ACEPTA_COPIAS} onChange={(e) => void importar(e.currentTarget)} />
              Importar
            </label>
          )}
        </div>
        <p class="lede">
          {enSubidos
            ? proyectos.length === 0
              ? 'Convierte cualquier foto en una lámina para colorear por números.'
              : `${terminadas.length} ${terminadas.length === 1 ? 'terminada' : 'terminadas'}`
            : enProgreso.length === 0
              ? 'Aquí aparecen las láminas que dejas a medias.'
              : `${enProgreso.length} a medias`}
        </p>
      </header>

      {enSubidos && proyectos.length === 0 && (
        <div class="vacio">
          <div class="vacio-ilustracion" aria-hidden="true">
            <span style={{ background: '#F2B33D' }}>3</span>
            <span style={{ background: '#2F5BEA' }}>1</span>
            <span style={{ background: '#E0533F' }}>2</span>
            <span>4</span>
          </div>
          <p>Elige una foto o un dibujo. La app calcula los colores, separa las zonas y las numera por ti.</p>
          <a class="primary" href="#/nueva">
            Crear mi primera lámina
          </a>
        </div>
      )}

      {enSubidos && proyectos.length > 0 && (
        <a class="subir" href="#/nueva">
          <span class="subir-icono" aria-hidden="true">
            <IconoMas />
          </span>
          <span class="continuar-texto">
            <strong>Subir una imagen</strong>
            <span class="tarjeta-meta">Una foto o un dibujo para colorear</span>
          </span>
        </a>
      )}

      {enSubidos && delDia && (
        <div class="destacados">
          <a class="continuar dia" href={`#/nueva/biblioteca/${delDia.id}`}>
            <img src={urlBiblioteca(delDia.archivo)} alt="" />
            <span class="continuar-texto">
              <span class="continuar-etiqueta">Dibujo del día</span>
              <strong>{delDia.titulo}</strong>
              <span class="tarjeta-meta">{delDia.autor}</span>
            </span>
          </a>
        </div>
      )}

      {enSubidos && terminadas.length > 0 && <h2 class="grupo">Terminadas</h2>}
      {!enSubidos && enProgreso.length === 0 && (
        <div class="vacio">
          <p>No tienes láminas a medias. ¿Empezamos otra?</p>
          <a class="primary" href="#/nueva">
            Subir una imagen
          </a>
        </div>
      )}
      {lista.length > 0 && (
        <ul class="tarjetas" key={props.vista}>
          {lista.map((x, i) => (
            <Tarjeta key={x.p.id} p={x.p} pct={x.pct} i={i} alEliminar={() => setPorEliminar(x.p)} />
          ))}
        </ul>
      )}

      {porEliminar && (
        <Dialogo titulo={`¿Eliminar «${porEliminar.nombre}»?`} alCerrar={(v) => void confirmarEliminar(v)}>
          <p class="dialogo-texto">Se perderá su progreso y no se puede deshacer.</p>
          <button class="peligro" value="eliminar">
            Eliminar
          </button>
          <button class="ghost" value="">
            Cancelar
          </button>
        </Dialogo>
      )}

      {!prefs.guiaVista && guiaLista && <Guia />}
    </section>
  );
}
