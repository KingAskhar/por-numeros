import { useEffect, useState } from 'preact/hooks';
import { CATEGORIAS, cargarBiblioteca, type ObraBiblioteca, urlBiblioteca } from './biblioteca-datos';
import { IconoAtras } from './componentes';

/** Biblioteca de obras de dominio público, por categorías, con sus créditos. */
export function Biblioteca() {
  const [obras, setObras] = useState<ObraBiblioteca[] | null>(null);
  const [categoria, setCategoria] = useState<ObraBiblioteca['categoria']>('fantasia');

  useEffect(() => {
    void cargarBiblioteca().then(setObras);
  }, []);

  const visibles = (obras ?? []).filter((o) => o.categoria === categoria);
  return (
    <section class="pantalla biblioteca">
      <div class="biblioteca-contenido">
        <a class="volver" href="#/">
          <IconoAtras /> Mis láminas
        </a>
        <h1>Biblioteca</h1>
        <p class="lede">Obras de dominio público para pintar. Toca una para elegir la dificultad.</p>

        <div class="pestanas desplazable" role="tablist" aria-label="Categorías">
          {CATEGORIAS.map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={categoria === c.id}
              onClick={() => setCategoria(c.id)}
            >
              {c.nombre}
            </button>
          ))}
        </div>

        {obras === null ? null : visibles.length === 0 ? (
          <p class="vacio-pestana">Todavía no hay obras en esta categoría.</p>
        ) : (
          <ul class="tarjetas" key={categoria}>
            {visibles.map((o, i) => (
              <li class="tarjeta" key={o.id} style={{ '--i': i }}>
                <a
                  class="tarjeta-abrir"
                  href={`#/nueva/biblioteca/${o.id}`}
                  aria-label={`Pintar ${o.titulo}`}
                >
                  <img src={urlBiblioteca(o.archivo)} alt="" loading="lazy" />
                  <div class="tarjeta-info tarjeta-info-ancha">
                    <span class="tarjeta-nombre">{o.titulo}</span>
                    <span class="tarjeta-meta">
                      {o.autor} · {o.fecha}
                    </span>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        )}

        {obras && obras.length > 0 && (
          <details class="creditos">
            <summary>Créditos de las obras</summary>
            <ul>
              {obras.map((o) => (
                <li key={o.id}>
                  <strong>{o.titulo}</strong>, {o.autor} ({o.fecha}). {o.licencia}.{' '}
                  <a href={o.fuente} target="_blank" rel="noopener noreferrer">
                    Fuente
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}
