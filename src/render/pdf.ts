import type { Lamina } from '../types';
import { ESTILO_LINEA, nivelesDeLinea } from './lineas';
import { tamanoNumero } from './numeros';

/** Tamaño carta en puntos (1 pt = 1/72 pulgada). */
const CARTA = { ancho: 612, alto: 792 };
const MARGEN = 36;
const ALTO_TITULO = 20;
/** Grosor en puntos de una línea de peso 1 (el estilo multiplica). */
const GROSOR_BASE_PT = 0.45;
const NUMERO_MIN_PT = 3;
const LEYENDA = { celda: 54, fila: 20, radio: 7, texto: 8 };
/** Si la imagen quedaría más baja que esto (fracción de la hoja), la leyenda pasa a otra página. */
const ALTURA_MIN_IMAGEN = 0.45;
/** Constante para aproximar un círculo con cuatro curvas de Bézier. */
const KAPPA = 0.5523;

const n = (v: number): string => (Math.round(v * 100) / 100).toString();
const rgb = (c: readonly number[]): string => c.map((v) => n(v / 255)).join(' ');
const hexARgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** Texto para un string de PDF en WinAnsi: escapa ( ) \ y reemplaza lo que no sea Latin-1. */
const textoPdf = (t: string): string =>
  t.replace(/[^\x20-\x7e\xa0-\xff]/g, '?').replace(/[()\\]/g, (c) => '\\' + c);

/** Ancho aproximado de un texto en Helvetica (los dígitos miden 0,556 em). */
const anchoTexto = (t: string, tam: number): number => t.length * 0.556 * tam;

interface Pagina {
  ancho: number;
  alto: number;
  contenido: string;
}

/**
 * Lámina imprimible en PDF tamaño carta, en vectores: contornos con tres grosores según el
 * contraste, números y leyenda de colores. La hoja se pone horizontal si la imagen es ancha,
 * y si la leyenda no cabe debajo, va en una segunda página.
 */
export async function laminaPDF(l: Lamina, titulo: string): Promise<Blob> {
  const horizontal = l.ancho > l.alto;
  const hoja = horizontal ? { ancho: CARTA.alto, alto: CARTA.ancho } : CARTA;
  const util = { ancho: hoja.ancho - MARGEN * 2, alto: hoja.alto - MARGEN * 2 - ALTO_TITULO };
  const P = l.paleta.length;
  const columnas = Math.max(1, Math.floor(util.ancho / LEYENDA.celda));
  const altoLeyenda = Math.ceil(P / columnas) * LEYENDA.fila + 12;

  let leyendaAparte = false;
  let escala = Math.min(util.ancho / l.ancho, (util.alto - altoLeyenda) / l.alto);
  if (l.alto * escala < hoja.alto * ALTURA_MIN_IMAGEN || util.alto - altoLeyenda <= 0) {
    leyendaAparte = true;
    escala = Math.min(util.ancho / l.ancho, util.alto / l.alto);
  }
  const x0 = MARGEN + (util.ancho - l.ancho * escala) / 2;
  const yArriba = hoja.alto - MARGEN - ALTO_TITULO;

  let pagina1 = encabezado(titulo, hoja.alto) + dibujo(l, escala, x0, yArriba);
  const paginas: Pagina[] = [];
  if (leyendaAparte) {
    paginas.push({ ...hoja, contenido: pagina1 });
    const leyenda = encabezado(`${titulo} · colores`, hoja.alto) + dibujarLeyenda(l, columnas, yArriba);
    paginas.push({ ...hoja, contenido: leyenda });
  } else {
    pagina1 += dibujarLeyenda(l, columnas, yArriba - l.alto * escala - 16);
    paginas.push({ ...hoja, contenido: pagina1 });
  }
  return armarPdf(paginas, titulo);
}

function encabezado(titulo: string, altoHoja: number): string {
  return `BT /F1 10 Tf 0.36 0.4 0.46 rg ${MARGEN} ${n(altoHoja - MARGEN - 10)} Td (${textoPdf(titulo)}) Tj ET\n`;
}

/** Contornos y números. Los caminos van en píxeles de trabajo con una matriz que invierte el eje y. */
function dibujo(l: Lamina, s: number, x0: number, yArriba: number): string {
  const c = l.contornos;
  const niveles = nivelesDeLinea(l);
  const partes: string[] = [`q ${n(s)} 0 0 ${n(-s)} ${n(x0)} ${n(yArriba)} cm 1 J 1 j\n`];
  for (let nivel = 0; nivel < ESTILO_LINEA.length; nivel++) {
    const estilo = ESTILO_LINEA[nivel];
    partes.push(`${rgb(hexARgb(estilo.color))} RG ${n((GROSOR_BASE_PT * estilo.grosor) / s)} w\n`);
    for (let k = 0; k < c.zonaA.length; k++) {
      if (niveles[k] !== nivel || c.zonaA[k] < 0 || c.zonaB[k] < 0) continue;
      const a = c.inicioCadena[k];
      const b = c.inicioCadena[k + 1];
      let camino = `${n(c.puntos[a * 2])} ${n(c.puntos[a * 2 + 1])} m`;
      for (let j = a + 1; j < b; j++) camino += ` ${n(c.puntos[j * 2])} ${n(c.puntos[j * 2 + 1])} l`;
      partes.push(camino + ' S\n');
    }
  }
  const fuerte = ESTILO_LINEA[ESTILO_LINEA.length - 1];
  partes.push(`${rgb(hexARgb(fuerte.color))} RG 0 0 ${l.ancho} ${l.alto} re S\nQ\n`);

  // Números en coordenadas de página (el texto no se puede invertir con la matriz).
  partes.push('BT 0.27 0.3 0.37 rg\n');
  let ultimo = -1;
  for (let z = 0; z < l.colorDeZona.length; z++) {
    const texto = String(l.colorDeZona[z] + 1);
    const tam = Math.max(NUMERO_MIN_PT, tamanoNumero(l, z) * s);
    if (tam !== ultimo) {
      partes.push(`/F1 ${n(tam)} Tf\n`);
      ultimo = tam;
    }
    const x = x0 + (l.etiquetas.x[z] + 0.5) * s - anchoTexto(texto, tam) / 2;
    const y = yArriba - (l.etiquetas.y[z] + 0.5) * s - tam * 0.35;
    partes.push(`1 0 0 1 ${n(x)} ${n(y)} Tm (${texto}) Tj\n`);
  }
  partes.push('ET\n');
  return partes.join('');
}

/** Leyenda: un círculo con el color y su número, en columnas, desde `yArriba` hacia abajo. */
function dibujarLeyenda(l: Lamina, columnas: number, yArriba: number): string {
  const { celda, fila, radio, texto } = LEYENDA;
  const borde = rgb(hexARgb(ESTILO_LINEA[1].color));
  const partes: string[] = ['0.5 w\n'];
  l.paleta.forEach((color, i) => {
    const cx = MARGEN + (i % columnas) * celda + radio + 1;
    const cy = yArriba - Math.floor(i / columnas) * fila - fila / 2;
    const k = radio * KAPPA;
    partes.push(
      `${rgb(color)} rg ${borde} RG ${n(cx + radio)} ${n(cy)} m ` +
        `${n(cx + radio)} ${n(cy + k)} ${n(cx + k)} ${n(cy + radio)} ${n(cx)} ${n(cy + radio)} c ` +
        `${n(cx - k)} ${n(cy + radio)} ${n(cx - radio)} ${n(cy + k)} ${n(cx - radio)} ${n(cy)} c ` +
        `${n(cx - radio)} ${n(cy - k)} ${n(cx - k)} ${n(cy - radio)} ${n(cx)} ${n(cy - radio)} c ` +
        `${n(cx + k)} ${n(cy - radio)} ${n(cx + radio)} ${n(cy - k)} ${n(cx + radio)} ${n(cy)} c b\n`,
      `BT /F1 ${texto} Tf 0.12 0.14 0.19 rg ${n(cx + radio + 4)} ${n(cy - texto * 0.35)} Td (${i + 1}) Tj ET\n`,
    );
  });
  return partes.join('');
}

// ---------- escritura del archivo PDF ----------

/** Cada carácter del texto es un byte (Latin-1 / WinAnsi). */
const aBytes = (t: string): Uint8Array<ArrayBuffer> => Uint8Array.from(t, (ch) => ch.charCodeAt(0) & 0xff);

async function comprimir(datos: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const flujo = new Blob([datos]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}

/** Arma el PDF: catálogo, páginas, fuente Helvetica y un flujo de contenido comprimido por página. */
async function armarPdf(paginas: Pagina[], titulo: string): Promise<Blob> {
  const trozos: Uint8Array<ArrayBuffer>[] = [];
  const desplazamientos: number[] = [];
  let largo = 0;
  const escribir = (b: Uint8Array<ArrayBuffer>): void => {
    trozos.push(b);
    largo += b.length;
  };
  const objeto = (id: number, cuerpo: string, flujo?: Uint8Array<ArrayBuffer>): void => {
    desplazamientos[id] = largo;
    if (!flujo) {
      escribir(aBytes(`${id} 0 obj\n${cuerpo}\nendobj\n`));
      return;
    }
    escribir(aBytes(`${id} 0 obj\n${cuerpo}\nstream\n`));
    escribir(flujo);
    escribir(aBytes('\nendstream\nendobj\n'));
  };

  escribir(aBytes('%PDF-1.4\n%âãÏÓ\n'));
  const primeraPagina = 5;
  const kids = paginas.map((_, i) => `${primeraPagina + i * 2} 0 R`).join(' ');
  objeto(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objeto(2, `<< /Type /Pages /Kids [${kids}] /Count ${paginas.length} >>`);
  objeto(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objeto(4, `<< /Title (${textoPdf(titulo)}) /Producer (Por numeros) >>`);
  for (let i = 0; i < paginas.length; i++) {
    const p = paginas[i];
    const id = primeraPagina + i * 2;
    objeto(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.ancho} ${p.alto}] ` +
        `/Resources << /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R >>`,
    );
    const flujo = await comprimir(aBytes(p.contenido));
    objeto(id + 1, `<< /Length ${flujo.length} /Filter /FlateDecode >>`, flujo);
  }

  const total = primeraPagina + paginas.length * 2;
  const inicioXref = largo;
  let xref = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let id = 1; id < total; id++) xref += `${String(desplazamientos[id]).padStart(10, '0')} 00000 n \n`;
  escribir(
    aBytes(`${xref}trailer\n<< /Size ${total} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`),
  );
  return new Blob(trozos, { type: 'application/pdf' });
}
