import { hex, rgbCss } from '../core/color';
import type { Lamina } from '../types';
import { COLOR_LINEA, COLOR_NUMERO, Tablero } from './board';
import { redondear, svgZona } from './geometria';
import { dibujarNumeros, FUENTE, tamanoNumero } from './numeros';

function lienzo(w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  return { c, ctx };
}

const aBlob = (c: HTMLCanvasElement, tipo = 'image/png', calidad?: number): Promise<Blob> =>
  new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error('No se pudo crear la imagen'))), tipo, calidad),
  );

/** Lámina imprimible en PNG: contornos, números y leyenda de colores. */
export async function laminaPNG(l: Lamina): Promise<Blob> {
  const { ancho: W, alto: H, escala: K } = l;
  const cw = W * K;
  const ch = H * K;
  const hoja = lienzo(cw, ch);
  new Tablero(hoja.c, l, null).dibujar({ rellenas: new Uint8Array(0), seleccionado: -1, modo: 'lamina' });
  dibujarNumeros(hoja.ctx, l, null, K, 0, 0, cw, ch);

  const P = l.paleta.length;
  const m = Math.round(cw * 0.035);
  const cols = Math.min(P, 8);
  const celdaW = Math.floor(cw / cols);
  const celdaH = Math.round(Math.min(celdaW * 0.42, (90 * K) / 3));
  const filas = Math.ceil(P / cols);
  const out = lienzo(cw + m * 2, ch + m * 3 + filas * celdaH);
  const x = out.ctx;
  x.fillStyle = '#fff';
  x.fillRect(0, 0, out.c.width, out.c.height);
  x.drawImage(hoja.c, m, m);
  x.strokeStyle = COLOR_LINEA;
  x.lineWidth = Math.max(1, K / 2);
  x.strokeRect(m, m, cw, ch);
  const rad = celdaH * 0.32;
  x.textBaseline = 'middle';
  x.textAlign = 'left';
  for (let i = 0; i < P; i++) {
    const cx = m + (i % cols) * celdaW + rad + 4;
    const cy = ch + m * 2 + Math.floor(i / cols) * celdaH + celdaH / 2;
    x.beginPath();
    x.arc(cx, cy, rad, 0, Math.PI * 2);
    x.fillStyle = rgbCss(l.paleta[i]);
    x.fill();
    x.lineWidth = Math.max(1, K / 2);
    x.strokeStyle = COLOR_LINEA;
    x.stroke();
    x.fillStyle = '#1E2330';
    x.font = `600 ${Math.round(rad * 1.15)}px ${FUENTE}`;
    x.fillText(String(i + 1), cx + rad * 1.5, cy);
  }
  return aBlob(out.c);
}

/** Resultado coloreado completo en PNG (con la imagen original si se pinta revelándola). */
export function resultadoPNG(
  l: Lamina,
  fuente: CanvasImageSource | null,
  coloresLibres: Int32Array | null = null,
): Promise<Blob> {
  const { c } = lienzo(l.ancho * l.escala, l.alto * l.escala);
  const t = new Tablero(c, l, fuente);
  t.usarColoresLibres(coloresLibres);
  t.dibujar({ rellenas: new Uint8Array(0), seleccionado: -1, modo: 'resultado' });
  return aBlob(c);
}

/** Copia del estado actual del tablero reducida, para la galería. */
export function miniatura(origen: HTMLCanvasElement, lado = 360): Promise<Blob> {
  const sc = Math.min(1, lado / Math.max(origen.width, origen.height));
  const { c, ctx } = lienzo(
    Math.max(1, Math.round(origen.width * sc)),
    Math.max(1, Math.round(origen.height * sc)),
  );
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(origen, 0, 0, c.width, c.height);
  return aBlob(c, 'image/jpeg', 0.82);
}

const escaparXml = (s: string): string =>
  s.replace(
    /[<>&"']/g,
    (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[ch] ?? ch,
  );

/**
 * Lámina vectorial en SVG. Cada zona es un `<path>` independiente con su número en
 * `data-numero`, así se puede imprimir a cualquier tamaño o colorear en un editor vectorial.
 * Las unidades son píxeles de trabajo; los bordes vienen de los contornos compartidos.
 */
export function laminaSVG(l: Lamina, titulo = 'Lámina por números'): Blob {
  const { ancho: W, alto: H } = l;
  const P = l.paleta.length;
  const margen = Math.round(W * 0.035);
  const cols = Math.min(P, 8);
  const celdaW = W / cols;
  const celdaH = Math.min(celdaW * 0.42, 30);
  const filas = Math.ceil(P / cols);
  const altoTotal = H + margen * 3 + filas * celdaH;
  const anchoTotal = W + margen * 2;
  const trazo = redondear(Math.max(0.2, W / 2400));

  const partes: string[] = [];
  partes.push(
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${anchoTotal} ${redondear(altoTotal)}" ` +
      `width="${anchoTotal * l.escala}" height="${Math.round(altoTotal * l.escala)}">`,
    `<title>${escaparXml(titulo)}</title>`,
    `<rect width="100%" height="100%" fill="#fff"/>`,
    `<g transform="translate(${margen} ${margen})">`,
    `<g id="zonas" fill="#fff" stroke="${COLOR_LINEA}" stroke-width="${trazo}" stroke-linejoin="round" fill-rule="evenodd">`,
  );
  for (let z = 0; z < l.colorDeZona.length; z++) {
    const n = l.colorDeZona[z] + 1;
    partes.push(
      `<path data-numero="${n}" data-color="${hex(l.paleta[n - 1])}" d="${svgZona(l.contornos, z)}"/>`,
    );
  }
  partes.push(
    `</g>`,
    `<g id="numeros" fill="${COLOR_NUMERO}" font-family="Bricolage Grotesque, system-ui, sans-serif" ` +
      `font-weight="600" text-anchor="middle" dominant-baseline="central">`,
  );
  for (let z = 0; z < l.colorDeZona.length; z++) {
    const x = redondear(l.etiquetas.x[z] + 0.5);
    const y = redondear(l.etiquetas.y[z] + 0.5);
    partes.push(
      `<text x="${x}" y="${y}" font-size="${redondear(tamanoNumero(l, z))}">${l.colorDeZona[z] + 1}</text>`,
    );
  }
  partes.push(
    `</g>`,
    `<rect width="${W}" height="${H}" fill="none" stroke="${COLOR_LINEA}" stroke-width="${trazo}"/>`,
    `</g>`,
    `<g id="leyenda" font-family="Bricolage Grotesque, system-ui, sans-serif" font-weight="600" dominant-baseline="central">`,
  );
  const rad = celdaH * 0.32;
  for (let i = 0; i < P; i++) {
    const cx = margen + (i % cols) * celdaW + rad + 1;
    const cy = H + margen * 2 + Math.floor(i / cols) * celdaH + celdaH / 2;
    const c = l.paleta[i];
    partes.push(
      `<circle cx="${redondear(cx)}" cy="${redondear(cy)}" r="${redondear(rad)}" fill="${hex(c)}" stroke="${COLOR_LINEA}" stroke-width="${trazo}"/>`,
      `<text x="${redondear(cx + rad * 1.5)}" y="${redondear(cy)}" font-size="${redondear(rad * 1.15)}" ` +
        `fill="#1E2330">${i + 1}</text>`,
    );
  }
  partes.push(`</g>`, `</svg>`);
  return new Blob([partes.join('\n')], { type: 'image/svg+xml' });
}

/** Descarga un archivo con un enlace temporal. */
export function descargar(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
