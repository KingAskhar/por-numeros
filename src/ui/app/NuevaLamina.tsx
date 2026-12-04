import { useEffect, useState } from 'preact/hooks';
import { OPCIONES_POR_DEFECTO, type Opciones } from '../../types';
import { abrirImagen, esDibujoEnBlancoYNegro, type ImagenElegida } from '../imagen';
import { esNativo } from '../nativo';
import { aviso } from '../toast';
import { cargarBiblioteca, urlBiblioteca } from './biblioteca-datos';
import { IconoAtras } from './componentes';
import { volverAtras } from './navegacion';

interface Elegida {
  imagen: ImagenElegida;
  /** null mientras se revisa si es un dibujo en blanco y negro */
  esDibujo: boolean | null;
}

/**
 * La imagen elegida se recuerda mientras la app está abierta: si la persona va a la
 * configuración (o a otra pantalla) y vuelve, la sigue encontrando aquí.
 */
let recordada: { clave: string; elegida: Elegida; pinturaLibre: boolean } | null = null;

export function NuevaLamina(props: {
  alGenerar: (imagen: ImagenElegida, opciones: Opciones) => void;
  /** obra de la biblioteca que se carga de entrada */
  idObra?: string;
}) {
  const clave = props.idObra ?? 'propia';
  const previa = recordada?.clave === clave ? recordada : null;
  const [elegida, setElegidaEstado] = useState<Elegida | null>(previa?.elegida ?? null);
  const [pinturaLibre, setPinturaLibreEstado] = useState(previa?.pinturaLibre ?? false);
  // Se recuerda en el momento (no en un efecto): así no se pierde si se navega enseguida.
  const recordar = (e: Elegida | null, libre: boolean): void => {
    if (e) recordada = { clave, elegida: e, pinturaLibre: libre };
  };
  const setPinturaLibre = (libre: boolean): void => {
    setPinturaLibreEstado(libre);
    recordar(elegida, libre);
  };
  const setElegida = (f: (e: Elegida | null) => Elegida | null): void =>
    setElegidaEstado((e) => {
      const nueva = f(e);
      recordar(nueva, recordada?.clave === clave ? recordada.pinturaLibre : false);
      return nueva;
    });
  const [url, setUrl] = useState('');
  const [abriendo, setAbriendo] = useState(false);
  const [sobre, setSobre] = useState(false);

  useEffect(() => {
    if (!elegida) return;
    const u = URL.createObjectURL(elegida.imagen.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [elegida?.imagen]);

  /** Muestra la imagen y revisa en segundo plano si es un dibujo para colorear. */
  function usar(imagen: ImagenElegida): void {
    setElegida(() => ({ imagen, esDibujo: null }));
    void esDibujoEnBlancoYNegro(imagen.blob)
      .catch(() => false)
      .then((esDibujo) => setElegida((e) => (e?.imagen === imagen ? { imagen, esDibujo } : e)));
  }

  // Obra de la biblioteca: se carga sola y se nombra con su título.
  useEffect(() => {
    if (!props.idObra || previa) return;
    let vigente = true;
    setAbriendo(true);
    void cargarBiblioteca()
      .then(async (obras) => {
        const obra = obras.find((o) => o.id === props.idObra);
        if (!obra) throw new Error('No se encontró esa obra');
        const r = await fetch(urlBiblioteca(obra.archivo));
        if (!r.ok) throw new Error('No se pudo abrir la obra');
        const blob = await r.blob();
        // Si la obra trae la versión coloreada por su autor, los números usan esos colores.
        const rc = obra.colores ? await fetch(urlBiblioteca(obra.colores)) : null;
        const colores = rc?.ok ? await rc.blob() : undefined;
        if (vigente) usar({ blob, nombre: obra.titulo, colores });
      })
      .catch((e: unknown) => aviso(e instanceof Error ? e.message : 'No se pudo abrir la obra'))
      .finally(() => vigente && setAbriendo(false));
    return () => {
      vigente = false;
    };
  }, [props.idObra]);

  async function tomar(f: File | undefined): Promise<void> {
    if (!f) return;
    setAbriendo(true);
    try {
      usar(await abrirImagen(f));
    } catch (e) {
      aviso(e instanceof Error ? e.message : 'No se pudo abrir esa imagen');
    } finally {
      setAbriendo(false);
    }
  }

  function generar(): void {
    if (!elegida) return;
    recordada = null;
    props.alGenerar(elegida.imagen, {
      ...OPCIONES_POR_DEFECTO,
      pinturaLibre: elegida.esDibujo === true && pinturaLibre,
    });
  }

  return (
    <section class="pantalla nueva">
      <div class="nueva-contenido">
        <a class="volver" href="#/" onClick={volverAtras}>
          <IconoAtras /> Volver
        </a>
        <h1>Nueva lámina</h1>
        <p class="lede">Elige una foto o un dibujo. La app calcula sola los colores y la dificultad.</p>

        <label
          class={`drop${sobre ? ' over' : ''}${elegida ? ' con-imagen' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setSobre(true);
          }}
          onDragLeave={() => setSobre(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSobre(false);
            void tomar(e.dataTransfer?.files[0]);
          }}
        >
          <input
            type="file"
            id="archivo"
            accept="image/*"
            onChange={(e) => void tomar(e.currentTarget.files?.[0])}
          />
          {url && <img src={url} alt="Imagen elegida" class={props.idObra ? 'obra-gris' : undefined} />}
          <span>
            {abriendo
              ? 'Abriendo imagen…'
              : elegida
                ? 'Toca para cambiar la imagen'
                : esNativo()
                  ? 'Toca para elegir una imagen'
                  : 'Toca para elegir una imagen o arrástrala aquí'}
          </span>
        </label>

        {elegida?.esDibujo && (
          <fieldset class="modo-dibujo">
            <legend>Es un dibujo en blanco y negro. ¿Cómo quieres pintarlo?</legend>
            <label class="modo">
              <input
                type="radio"
                name="modo"
                checked={!pinturaLibre}
                onChange={() => setPinturaLibre(false)}
              />
              <strong>Con números</strong>
              <span>La app te sugiere los colores y cada zona lleva su número.</span>
            </label>
            <label class="modo">
              <input type="radio" name="modo" checked={pinturaLibre} onChange={() => setPinturaLibre(true)} />
              <strong>Pintura libre</strong>
              <span>Sin números: eliges cualquier color y tocas la zona que quieras.</span>
            </label>
          </fieldset>
        )}

        <button
          class="primary"
          disabled={!elegida || abriendo || elegida.esDibujo === null}
          onClick={generar}
        >
          Generar lámina
        </button>
      </div>
    </section>
  );
}
