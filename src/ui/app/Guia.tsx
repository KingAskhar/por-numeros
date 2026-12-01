import { useEffect, useRef, useState } from 'preact/hooks';
import { cambiarPreferencias } from '../preferencias';

interface Paso {
  titulo: string;
  texto: string;
  ilustracion: preact.JSX.Element;
}

const PASOS: Paso[] = [
  {
    titulo: 'Elige una foto',
    texto: 'Cualquier imagen sirve. La app calcula los colores, separa las zonas y las numera por ti.',
    ilustracion: (
      <svg viewBox="0 0 120 90" aria-hidden="true">
        <rect x="10" y="10" width="100" height="70" rx="10" fill="#5DA9E9" />
        <circle cx="85" cy="32" r="11" fill="#F4D35E" />
        <path d="M10 80l35-40 30 40z" fill="#2E4057" />
        <path d="M50 80l30-28 30 28z" fill="#3D5A80" />
      </svg>
    ),
  },
  {
    titulo: 'Toca para pintar',
    texto:
      'Elige un color abajo y toca las zonas con su número. Mantén pulsado y arrastra para pintar varias.',
    ilustracion: (
      <svg viewBox="0 0 120 90" aria-hidden="true">
        <rect x="10" y="10" width="100" height="70" rx="10" fill="#fff" stroke="#969FAF" />
        <path d="M10 50h100M60 10v70" stroke="#969FAF" />
        <rect x="11" y="11" width="48" height="38" rx="9" fill="#81B29A" />
        <text x="85" y="34" font-size="14" font-weight="700" fill="#454D5E" text-anchor="middle">
          2
        </text>
        <text x="35" y="69" font-size="14" font-weight="700" fill="#454D5E" text-anchor="middle">
          3
        </text>
        <circle cx="35" cy="30" r="9" fill="none" stroke="#2F5BEA" stroke-width="3" />
      </svg>
    ),
  },
  {
    titulo: 'Usa la lupa',
    texto: 'Si no encuentras una zona, la lupa te lleva a la siguiente pendiente del color elegido.',
    ilustracion: (
      <svg viewBox="0 0 120 90" aria-hidden="true">
        <circle cx="52" cy="40" r="24" fill="none" stroke="#2F5BEA" stroke-width="6" />
        <path d="M70 58l20 20" stroke="#2F5BEA" stroke-width="8" stroke-linecap="round" />
        <text x="52" y="46" font-size="18" font-weight="700" fill="#454D5E" text-anchor="middle">
          7
        </text>
      </svg>
    ),
  },
  {
    titulo: 'Tu obra, igual a la original',
    texto: 'Con «pintar con la imagen original», al terminar la lámina queda idéntica a tu foto.',
    ilustracion: (
      <svg viewBox="0 0 120 90" aria-hidden="true">
        <rect x="10" y="10" width="100" height="70" rx="10" fill="#F6D8AE" />
        <circle cx="85" cy="32" r="11" fill="#F4D35E" />
        <path d="M10 80l35-40 30 40z" fill="#2E4057" />
        <path d="M50 80l30-28 30 28z" fill="#3D5A80" />
        <path d="M40 22l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#E0533F" />
      </svg>
    ),
  },
];

/** Guía breve de la primera vez (también se puede abrir desde Configuración). */
export function Guia(props: { alTerminar?: () => void }) {
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  function terminar(): void {
    ref.current?.close();
    cambiarPreferencias({ guiaVista: true });
    props.alTerminar?.();
  }

  const paso = PASOS[i];
  const ultimo = i === PASOS.length - 1;
  return (
    <dialog ref={ref} class="hoja guia" aria-labelledby="tituloGuia" onCancel={terminar}>
      <div class="guia-ilustracion" key={i}>
        {paso.ilustracion}
      </div>
      <h2 id="tituloGuia">{paso.titulo}</h2>
      <p>{paso.texto}</p>
      <div class="guia-puntos" aria-hidden="true">
        {PASOS.map((_, n) => (
          <i key={n} class={n === i ? 'activo' : ''} />
        ))}
      </div>
      <div class="guia-botones">
        {!ultimo && (
          <button class="ghost" onClick={terminar}>
            Saltar
          </button>
        )}
        <button class="primary" onClick={() => (ultimo ? terminar() : setI(i + 1))}>
          {ultimo ? 'Empezar' : 'Siguiente'}
        </button>
      </div>
    </dialog>
  );
}
