import { useState } from 'preact/hooks';
import { VERSION_PIPELINE } from '../../core/pipeline';
import type { Tema } from '../../storage/preferencias';
import { cambiarPreferencias, usePreferencias } from '../preferencias';
import { IconoAtras, Interruptor } from './componentes';
import { Guia } from './Guia';

const TEMAS: { valor: Tema; nombre: string }[] = [
  { valor: 'sistema', nombre: 'Sistema' },
  { valor: 'claro', nombre: 'Claro' },
  { valor: 'oscuro', nombre: 'Oscuro' },
];

export function Configuracion() {
  const p = usePreferencias();
  const [verGuia, setVerGuia] = useState(false);
  return (
    <section class="pantalla configuracion">
      <div class="nueva-contenido">
        <a class="volver" href="#/">
          <IconoAtras /> Mis láminas
        </a>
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
            etiqueta="Animaciones"
            descripcion="Relleno que se expande, números que se desvanecen y transiciones."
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

        <h2 class="grupo">Ayuda</h2>
        <button class="ghost ancho" onClick={() => setVerGuia(true)}>
          Ver la guía otra vez
        </button>

        <p class="hint">
          Por números · procesador v{VERSION_PIPELINE}. Tus láminas y ajustes se guardan solo en este
          dispositivo.
        </p>
      </div>
      {verGuia && <Guia alTerminar={() => setVerGuia(false)} />}
    </section>
  );
}
