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
import { NOMBRE_DIFICULTAD } from './textos';

const porcentaje = (p: Proyecto): number => {
  const total = p.rellenas.length;
  if (!total) return 0;
  let hechas = 0;
  for (let i = 0; i < total; i++) hechas += p.rellenas[i];
  return Math.floor((hechas / total) * 100);
};

type Pestana = 'progreso' | 'terminadas';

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
            {NOMBRE_DIFICULTAD[p.opciones.dificultad]}
            {p.tiempoMs > 0 && ` · ${formatoDuracion(p.tiempoMs)}`}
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

function Continuar(props: { p: Proyecto; pct: number }) {
  const url = useUrl(props.p.miniatura);
  return (
    <a class="continuar" href={`#/lamina/${props.p.id}`}>
      <img src={url} alt="" />
      <span class="continuar-texto">
        <span class="continuar-etiqueta">Continuar</span>
        <strong>{props.p.nombre}</strong>
        <span class="barra-progreso">
          <span style={{ width: `${props.pct}%` }} />
        </span>
        <span class="tarjeta-meta">{props.pct} % pintado</span>
      </span>
    </a>
  );
}

export function Inicio(props: { alEliminado: (id: string) => void }) {
  const prefs = usePreferencias();
  const [proyectos, setProyectos] = useState<Proyecto[] | null>(null);
  const [pestana, setPestana] = useState<Pestana>('progreso');
  const [porEliminar, setPorEliminar] = useState<Proyecto | null>(null);
  const [delDia, setDelDia] = useState<ObraBiblioteca | null>(null);
  useEffect(() => {
    void cargarBiblioteca().then((obras) => setDelDia(dibujoDelDia(obras, new Date())));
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
  const lista = pestana === 'progreso' ? enProgreso : terminadas;
  const ultima = enProgreso[0];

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
          <h1 id="tituloGaleria">Mis láminas</h1>
          <label class="ghost importar">
            <input type="file" accept={ACEPTA_COPIAS} onChange={(e) => void importar(e.currentTarget)} />
            Importar
          </label>
        </div>
        <p class="lede">
          {proyectos.length === 0
            ? 'Convierte cualquier foto en una lámina para colorear por números.'
            : `${enProgreso.length} en progreso · ${terminadas.length} ${terminadas.length === 1 ? 'terminada' : 'terminadas'}`}
        </p>
      </header>

      {delDia && (
        <div class="destacados">
          <a class="continuar dia" href={`#/nueva/biblioteca/${delDia.id}`}>
            <img src={urlBiblioteca(delDia.archivo)} alt="" />
            <span class="continuar-texto">
              <span class="continuar-etiqueta">Dibujo del día</span>
              <strong>{delDia.titulo}</strong>
              <span class="tarjeta-meta">{delDia.autor}</span>
            </span>
          </a>
          <a class="ghost ancho explorar" href="#/biblioteca">
            Explorar la biblioteca
          </a>
        </div>
      )}

      {proyectos.length === 0 ? (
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
      ) : (
        <>
          {ultima && pestana === 'progreso' && <Continuar p={ultima.p} pct={ultima.pct} />}
          <div class="pestanas" role="tablist" aria-label="Filtrar láminas">
            <button role="tab" aria-selected={pestana === 'progreso'} onClick={() => setPestana('progreso')}>
              En progreso <span class="cuenta">{enProgreso.length}</span>
            </button>
            <button
              role="tab"
              aria-selected={pestana === 'terminadas'}
              onClick={() => setPestana('terminadas')}
            >
              Terminadas <span class="cuenta">{terminadas.length}</span>
            </button>
          </div>
          {lista.length === 0 ? (
            <p class="vacio-pestana">
              {pestana === 'progreso'
                ? 'No tienes láminas a medias. ¿Empezamos otra?'
                : 'Aquí aparecerán las láminas que completes.'}
            </p>
          ) : (
            <ul class="tarjetas" key={pestana}>
              {lista.map((x, i) => (
                <Tarjeta key={x.p.id} p={x.p} pct={x.pct} i={i} alEliminar={() => setPorEliminar(x.p)} />
              ))}
            </ul>
          )}
        </>
      )}

      <a class="fab" href="#/nueva" aria-label="Nueva lámina" title="Nueva lámina">
        <IconoMas />
      </a>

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

      {!prefs.guiaVista && <Guia />}
    </section>
  );
}
