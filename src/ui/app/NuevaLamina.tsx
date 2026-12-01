import { useEffect, useState } from 'preact/hooks';
import { DIFICULTADES, type Dificultad, type Opciones } from '../../types';
import { abrirImagen, type ImagenElegida } from '../imagen';
import { esNativo } from '../nativo';
import { cargarBiblioteca, urlBiblioteca } from './biblioteca-datos';
import { cambiarPreferencias, usePreferencias } from '../preferencias';
import { aviso } from '../toast';
import { IconoAtras } from './componentes';
import { DESCRIPCION_DIFICULTAD, NIVEL_DIFICULTAD, NOMBRE_DIFICULTAD } from './textos';

export function NuevaLamina(props: {
  alGenerar: (imagen: ImagenElegida, opciones: Opciones) => void;
  /** obra de la biblioteca que se carga de entrada */
  idObra?: string;
}) {
  const prefs = usePreferencias();
  const [imagen, setImagen] = useState<ImagenElegida | null>(null);
  const [url, setUrl] = useState('');
  const [abriendo, setAbriendo] = useState(false);
  const [sobre, setSobre] = useState(false);
  const [dificultad, setDificultad] = useState<Dificultad>(prefs.dificultad);
  const [revelar, setRevelar] = useState(true);
  const [porBloques, setPorBloques] = useState(true);
  const [lineas, setLineas] = useState(true);

  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);

  // Obra de la biblioteca: se carga sola y se nombra con su título.
  useEffect(() => {
    if (!props.idObra) return;
    let vigente = true;
    setAbriendo(true);
    void cargarBiblioteca()
      .then(async (obras) => {
        const obra = obras.find((o) => o.id === props.idObra);
        if (!obra) throw new Error('No se encontró esa obra');
        const r = await fetch(urlBiblioteca(obra.archivo));
        if (!r.ok) throw new Error('No se pudo abrir la obra');
        const blob = await r.blob();
        if (!vigente) return;
        setImagen({ blob, nombre: obra.titulo });
        setUrl(URL.createObjectURL(blob));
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
      const elegida = await abrirImagen(f);
      setImagen(elegida);
      setUrl(URL.createObjectURL(elegida.blob));
    } catch (e) {
      aviso(e instanceof Error ? e.message : 'No se pudo abrir esa imagen');
    } finally {
      setAbriendo(false);
    }
  }

  function generar(): void {
    if (!imagen) return;
    cambiarPreferencias({ dificultad });
    props.alGenerar(imagen, { dificultad, revelarOriginal: revelar, porBloques, lineasImpresas: lineas });
  }

  return (
    <section class="pantalla nueva">
      <div class="nueva-contenido">
        <a class="volver" href="#/">
          <IconoAtras /> Mis láminas
        </a>
        <h1>Nueva lámina</h1>
        <p class="lede">Elige una foto o un dibujo. La app calcula sola cuántos colores necesita.</p>

        <label
          class={`drop${sobre ? ' over' : ''}${imagen ? ' con-imagen' : ''}`}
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
          {url && <img src={url} alt="Imagen elegida" />}
          <span>
            {abriendo
              ? 'Abriendo imagen…'
              : imagen
                ? 'Toca para cambiar la imagen'
                : esNativo()
                  ? 'Toca para elegir una imagen'
                  : 'Toca para elegir una imagen o arrástrala aquí'}
          </span>
        </label>

        <fieldset class="dificultades">
          <legend>Dificultad</legend>
          {DIFICULTADES.map((d) => (
            <label key={d} class="dificultad">
              <input
                type="radio"
                name="dificultad"
                value={d}
                checked={dificultad === d}
                onChange={() => setDificultad(d)}
              />
              <span class="dificultad-nivel" aria-hidden="true">
                {[1, 2, 3, 4].map((n) => (
                  <i key={n} class={n <= NIVEL_DIFICULTAD[d] ? 'lleno' : ''} />
                ))}
              </span>
              <strong>{NOMBRE_DIFICULTAD[d]}</strong>
              <span class="dificultad-desc">{DESCRIPCION_DIFICULTAD[d]}</span>
            </label>
          ))}
        </fieldset>

        <label class="check">
          <input type="checkbox" checked={revelar} onChange={(e) => setRevelar(e.currentTarget.checked)} />
          <span>
            <strong>Pintar con la imagen original</strong>
            <br />
            Al tocar una zona aparece la imagen real en lugar del color plano, así al terminar queda idéntica
            a la original.
          </span>
        </label>

        <label class="check">
          <input type="checkbox" checked={lineas} onChange={(e) => setLineas(e.currentTarget.checked)} />
          <span>
            <strong>Líneas del dibujo</strong>
            <br />
            Los trazos oscuros de la imagen se ven desde el principio, como en un libro para colorear, y tú
            solo pones los colores. Ideal para dibujos e ilustraciones.
          </span>
        </label>

        <label class="check">
          <input
            type="checkbox"
            checked={porBloques}
            onChange={(e) => setPorBloques(e.currentTarget.checked)}
          />
          <span>
            <strong>Números agrupados</strong>
            <br />
            Al elegir un número, todas sus zonas quedan juntas en la misma parte de la imagen y el número
            siguiente está al lado. Así pintas a tu ritmo sin tener que buscar.
          </span>
        </label>

        <button class="primary" disabled={!imagen || abriendo} onClick={generar}>
          Generar lámina
        </button>
      </div>
    </section>
  );
}
