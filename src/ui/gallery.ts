import type { Proyecto } from '../types';
import { formatoDuracion, porId } from './dom';

export interface AccionesGaleria {
  alAbrir(id: string): void;
  alEliminar(p: Proyecto): void;
}

let urls: string[] = [];

const porcentaje = (p: Proyecto): number => {
  const total = p.rellenas.length;
  if (!total) return 0;
  let hechas = 0;
  for (let i = 0; i < total; i++) hechas += p.rellenas[i];
  return Math.floor((hechas / total) * 100);
};

/** Pinta la galería de inicio con las láminas guardadas. */
export function pintarGaleria(proyectos: Proyecto[], acciones: AccionesGaleria): void {
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
  const lista = porId('listaLaminas');
  lista.textContent = '';
  porId('galeriaVacia').hidden = proyectos.length > 0;

  for (const p of proyectos) {
    const pct = porcentaje(p);
    const li = document.createElement('li');
    li.className = 'tarjeta';
    li.classList.toggle('completa', pct === 100);

    const abrir = document.createElement('button');
    abrir.className = 'tarjeta-abrir';
    abrir.setAttribute('aria-label', `Abrir ${p.nombre}, ${pct} % pintado`);
    abrir.addEventListener('click', () => acciones.alAbrir(p.id));

    const img = document.createElement('img');
    const url = URL.createObjectURL(p.miniatura);
    urls.push(url);
    img.src = url;
    img.alt = '';
    img.loading = 'lazy';

    const info = document.createElement('div');
    info.className = 'tarjeta-info';
    const nombre = document.createElement('span');
    nombre.className = 'tarjeta-nombre';
    nombre.textContent = p.nombre;
    const barra = document.createElement('div');
    barra.className = 'barra-progreso';
    const relleno = document.createElement('span');
    relleno.style.width = `${pct}%`;
    barra.append(relleno);
    const meta = document.createElement('span');
    meta.className = 'tarjeta-meta';
    meta.textContent = p.tiempoMs > 0 ? `${pct} % · ${formatoDuracion(p.tiempoMs)}` : `${pct} %`;
    info.append(nombre, barra, meta);
    abrir.append(img, info);

    const borrar = document.createElement('button');
    borrar.className = 'tarjeta-borrar';
    borrar.setAttribute('aria-label', `Eliminar ${p.nombre}`);
    borrar.title = 'Eliminar';
    borrar.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11"/></svg>';
    borrar.addEventListener('click', () => acciones.alEliminar(p));

    li.append(abrir, borrar);
    lista.append(li);
  }
}
