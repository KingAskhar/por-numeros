import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/** Interruptor accesible (checkbox con aspecto de switch). */
export function Interruptor(props: {
  etiqueta: string;
  descripcion?: string;
  activo: boolean;
  alCambiar: (v: boolean) => void;
}) {
  return (
    <label class="ajuste">
      <span class="ajuste-texto">
        <strong>{props.etiqueta}</strong>
        {props.descripcion && <span>{props.descripcion}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        class="switch"
        checked={props.activo}
        onChange={(e) => props.alCambiar(e.currentTarget.checked)}
      />
    </label>
  );
}

/** Diálogo modal nativo (<dialog>) que se abre al montarse. */
export function Dialogo(props: {
  titulo: string;
  children: ComponentChildren;
  alCerrar: (valor: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      class="hoja"
      aria-label={props.titulo}
      onClose={(e) => props.alCerrar(e.currentTarget.returnValue)}
    >
      <form method="dialog">
        <h2>{props.titulo}</h2>
        {props.children}
      </form>
    </dialog>
  );
}

export const IconoMas = () => (
  <svg
    viewBox="0 0 24 24"
    width="24"
    height="24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.4"
    stroke-linecap="round"
    aria-hidden="true"
  >
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconoPapelera = () => (
  <svg
    viewBox="0 0 20 20"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    aria-hidden="true"
  >
    <path d="M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11" />
  </svg>
);

export const IconoAtras = () => (
  <svg
    viewBox="0 0 20 20"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M12 4l-6 6 6 6" />
  </svg>
);

/** Anillo de progreso circular con el porcentaje en el centro. */
export function Anillo(props: { porcentaje: number; tam?: number }) {
  const tam = props.tam ?? 44;
  const r = tam / 2 - 4;
  const c = 2 * Math.PI * r;
  return (
    <svg class="anillo" width={tam} height={tam} viewBox={`0 0 ${tam} ${tam}`} aria-hidden="true">
      <circle cx={tam / 2} cy={tam / 2} r={r} class="anillo-fondo" />
      <circle
        cx={tam / 2}
        cy={tam / 2}
        r={r}
        class="anillo-valor"
        stroke-dasharray={c}
        stroke-dashoffset={c * (1 - props.porcentaje / 100)}
        transform={`rotate(-90 ${tam / 2} ${tam / 2})`}
      />
      <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle">
        {props.porcentaje}
      </text>
    </svg>
  );
}
