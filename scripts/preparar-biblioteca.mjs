// Descarga páginas de líneas de los álbumes para colorear de Jean Matet (1920–1925, Biblioteca
// Nacional de Francia vía Wikimedia Commons, dominio público) y las deja listas para la
// biblioteca: recorte del marco, papel blanco, gris y JPEG de lado ≤ 1600 y ≤ 480 KB.
// Usa el Chromium de Playwright (ya es dependencia de desarrollo): no agrega dependencias.
//
// Uso, desde la carpeta del proyecto:
//   node scripts/preparar-biblioteca.mjs .                  → todas las páginas de PAGINAS
//   node scripts/preparar-biblioteca.mjs . fleurs 0.15      → solo un álbum, con otro umbral
//                                                            para el marco de abajo
//   node scripts/preparar-biblioteca.mjs . betes 1          → sin buscar el marco
// Escribe public/biblioteca/matet-<álbum>-<página>.jpg y, con todas, matet-nuevas.json con
// los datos (fuente, licencia, tamaño) para copiar a biblioteca.json con su título y
// categoría «colorear». Para agregar páginas, sumar el álbum a ALBUMES y la página a PAGINAS
// (solo álbumes publicados hasta 1930, por los derechos en EE. UU.).
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const proyecto = resolve(process.argv[2] ?? '.');
const soloAlbum = process.argv[3] ?? null;
const UMBRAL_MARCO = Number(process.argv[4] ?? 0.3);
const require = createRequire(join(proyecto, 'package.json'));
const { chromium } = require('@playwright/test');

const ALBUMES = {
  fleurs: ['Grosses fleurs - Ill. Jean Matet - btv1b10573580f', 1925],
  cocorico: ['Co-co-ri-co - Ill. Jean Matet - btv1b10574021v', 1923],
  domestiques: ['Animaux domestiques - Ill. Jean Matet - btv1b10573582b', 1920],
  sauvages: ['Animaux sauvages - ll. de Jean Matet - btv1b10573583s', 1920],
  oiseaux: ['Les oiseaux travestis - Ill. de Jean Matet - btv1b105740229', 1923],
  champs: ['Aux champs - Ill. Jean Matet - btv1b105800155', 1922],
  betes: ["Les bêtes s'amusent - Illustrateur Jean Matet - btv1b105735758", 1925],
};
// Los elefantes (sauvages 4) quedaron fuera: el rayado daba más de 1300 zonas.
const PAGINAS = [
  ['fleurs', 3, 12],
  ['fleurs', 5, 12],
  ['fleurs', 7, 12],
  ['fleurs', 9, 12],
  ['fleurs', 11, 12],
  ['cocorico', 3, 27],
  ['cocorico', 5, 27],
  ['cocorico', 9, 27],
  ['cocorico', 11, 27],
  ['domestiques', 2, 12],
  ['domestiques', 4, 12],
  ['domestiques', 9, 12],
  ['domestiques', 11, 12],
  ['sauvages', 2, 12],
  ['sauvages', 9, 12],
  ['sauvages', 11, 12],
  ['oiseaux', 3, 24],
  ['oiseaux', 7, 24],
  ['champs', 3, 23],
  ['champs', 5, 23],
  ['champs', 7, 23],
  ['champs', 9, 23],
  ['champs', 11, 23],
  ['betes', 3, 12],
  ['betes', 5, 12],
  ['betes', 7, 12],
  ['betes', 9, 12],
  ['betes', 11, 12],
];
const dos = (n) => String(n).padStart(2, '0');

const navegador = await chromium.launch();
const pagina = await navegador.newPage();
const salida = [];
for (const [album, num, total] of PAGINAS.filter((p) => !soloAlbum || p[0] === soloAlbum)) {
  const [nombreAlbum, anio] = ALBUMES[album];
  const archivo = `File:${nombreAlbum} (${dos(num)} of ${total}).jpg`;
  const r = await pagina.evaluate(
    async ([titulo, UMBRAL]) => {
      const api = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titulo)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1800&format=json&origin=*`;
      const j = await fetch(api).then((x) => x.json());
      const info = Object.values(j.query.pages)[0].imageinfo[0];
      const licencia = info.extmetadata.LicenseShortName?.value ?? '';
      const bmp = await createImageBitmap(await fetch(info.thumburl).then((x) => x.blob()));
      const W0 = bmp.width;
      const H0 = bmp.height;
      const c0 = new OffscreenCanvas(W0, H0);
      const x0 = c0.getContext('2d');
      x0.drawImage(bmp, 0, 0);
      const d0 = x0.getImageData(0, 0, W0, H0).data;
      const g = new Float32Array(W0 * H0);
      for (let p = 0; p < W0 * H0; p++)
        g[p] = 0.299 * d0[p * 4] + 0.587 * d0[p * 4 + 1] + 0.114 * d0[p * 4 + 2];
      const orden = Float32Array.from(g).sort();
      const papel = orden[Math.floor(orden.length * 0.6)];
      const tinta = orden[Math.floor(orden.length * 0.01)];
      const oscuro = (p) => g[p] < (papel + tinta) / 2;
      // Recorte: margen fijo del escaneo y, si hay marco (fila/columna con mucha tinta), adentro.
      const fila = (y, a, b) => {
        let k = 0;
        for (let x = a; x < b; x++) if (oscuro(y * W0 + x)) k++;
        return k / (b - a);
      };
      const col = (x, a, b) => {
        let k = 0;
        for (let y = a; y < b; y++) if (oscuro(y * W0 + x)) k++;
        return k / (b - a);
      };
      let top = Math.round(H0 * 0.03),
        bot = H0 - top,
        izq = Math.round(W0 * 0.03),
        der = W0 - izq;
      // UMBRAL ≥ 1: sin buscar marco (páginas con mucho rayado cerca del borde).
      const limY = UMBRAL >= 1 ? top : Math.round(H0 * 0.2),
        limX = UMBRAL >= 1 ? izq : Math.round(W0 * 0.2);
      for (let y = top; y < limY; y++) if (fila(y, izq, der) > 0.3) top = y + Math.round(H0 * 0.012);
      for (let y = bot - 1; y > (UMBRAL >= 1 ? bot : H0 - Math.round(H0 * 0.35)); y--)
        if (fila(y, izq, der) > UMBRAL) bot = y - Math.round(H0 * 0.012);
      for (let x = izq; x < limX; x++) if (col(x, top, bot) > 0.3) izq = x + Math.round(W0 * 0.012);
      for (let x = der - 1; x > W0 - limX; x--) if (col(x, top, bot) > 0.3) der = x - Math.round(W0 * 0.012);
      const W = der - izq;
      const H = bot - top;
      const esc = Math.min(1, 1600 / Math.max(W, H));
      const Wf = Math.round(W * esc);
      const Hf = Math.round(H * esc);
      const c = new OffscreenCanvas(Wf, Hf);
      const x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(bmp, izq, top, W, H, 0, 0, Wf, Hf);
      const im = x.getImageData(0, 0, Wf, Hf);
      const d = im.data;
      for (let p = 0; p < Wf * Hf; p++) {
        const v0 = 0.299 * d[p * 4] + 0.587 * d[p * 4 + 1] + 0.114 * d[p * 4 + 2];
        const v = Math.round(255 * Math.max(0, Math.min(1, (v0 - tinta) / (papel * 0.88 - tinta))));
        d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = v;
      }
      x.putImageData(im, 0, 0);
      let calidad = 0.86;
      let blob = await c.convertToBlob({ type: 'image/jpeg', quality: calidad });
      while (blob.size > 480_000 && calidad > 0.5) {
        calidad -= 0.08;
        blob = await c.convertToBlob({ type: 'image/jpeg', quality: calidad });
      }
      const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
      return { bytes, ancho: Wf, alto: Hf, licencia, pagina: info.descriptionurl };
    },
    [archivo, UMBRAL_MARCO],
  );
  const id = `matet-${album}-${dos(num)}`;
  writeFileSync(join(proyecto, 'public', 'biblioteca', `${id}.jpg`), Buffer.from(r.bytes));
  salida.push({
    id,
    archivo: `${id}.jpg`,
    autor: 'Jean Matet',
    fecha: String(anio),
    fuente: r.pagina,
    licencia: r.licencia,
    ancho: r.ancho,
    alto: r.alto,
    album: nombreAlbum.split(' - ')[0],
  });
  console.info(`${id}: ${r.ancho}×${r.alto}, ${r.bytes.length} bytes, ${r.licencia}`);
}
if (!soloAlbum || process.argv[5] === 'json')
  writeFileSync(join(proyecto, 'public', 'biblioteca', 'matet-nuevas.json'), JSON.stringify(salida, null, 2));
await navegador.close();
