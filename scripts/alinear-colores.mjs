// Para cada página de líneas de Jean Matet de la biblioteca, descarga su versión coloreada por
// el ilustrador (la página vecina del mismo álbum, Wikimedia Commons, dominio público) y la
// alinea con el dibujo: busca la escala y el desplazamiento que mejor hacen coincidir las
// líneas negras de las dos (chamfer matching, primero en grueso y después en fino).
// Escribe public/biblioteca/<id>-color.jpg con las proporciones del dibujo (a la mitad de tamaño). La app toma de ahí
// el color de cada zona. Usa el Chromium de Playwright: no agrega dependencias.
//
// Uso, desde la carpeta del proyecto:  node scripts/alinear-colores.mjs . [id]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const proyecto = resolve(process.argv[2] ?? '.');
const solo = process.argv[3] ?? null;
const require = createRequire(join(proyecto, 'package.json'));
const { chromium } = require('@playwright/test');

const ALBUMES = {
  fleurs: ['Grosses fleurs - Ill. Jean Matet - btv1b10573580f', 12],
  cocorico: ['Co-co-ri-co - Ill. Jean Matet - btv1b10574021v', 27],
  domestiques: ['Animaux domestiques - Ill. Jean Matet - btv1b10573582b', 12],
  sauvages: ['Animaux sauvages - ll. de Jean Matet - btv1b10573583s', 12],
  oiseaux: ['Les oiseaux travestis - Ill. de Jean Matet - btv1b105740229', 24],
  champs: ['Aux champs - Ill. Jean Matet - btv1b105800155', 23],
  betes: ["Les bêtes s'amusent - Illustrateur Jean Matet - btv1b105735758", 12],
};
/** página de líneas → página coloreada del mismo motivo */
const PARES = {
  'matet-fleurs-03': 2,
  'matet-fleurs-05': 4,
  'matet-fleurs-07': 6,
  'matet-fleurs-09': 8,
  'matet-fleurs-11': 10,
  'matet-cocorico-03': 2,
  'matet-cocorico-05': 4,
  'matet-cocorico-09': 8,
  'matet-cocorico-11': 10,
  'matet-domestiques-02': 3,
  'matet-domestiques-04': 5,
  'matet-domestiques-09': 8,
  'matet-domestiques-11': 10,
  'matet-sauvages-02': 3,
  'matet-sauvages-09': 8,
  'matet-sauvages-11': 10,
  'matet-oiseaux-03': 2,
  'matet-oiseaux-07': 6,
  'matet-champs-03': 2,
  'matet-champs-05': 4,
  'matet-champs-07': 6,
  'matet-champs-09': 8,
  'matet-champs-11': 10,
  'matet-betes-03': 2,
  'matet-betes-05': 4,
  'matet-betes-07': 6,
  'matet-betes-09': 8,
  'matet-betes-11': 10,
};
const dos = (n) => String(n).padStart(2, '0');

const navegador = await chromium.launch();
const pagina = await navegador.newPage();
for (const [id, numColor] of Object.entries(PARES)) {
  if (solo && id !== solo) continue;
  const album = id.split('-')[1];
  const [nombre, total] = ALBUMES[album];
  const titulo = `File:${nombre} (${dos(numColor)} of ${total}).jpg`;
  const lineas = Array.from(readFileSync(join(proyecto, 'public', 'biblioteca', `${id}.jpg`)));
  const r = await pagina.evaluate(
    async ([titulo, bytesLineas]) => {
      const api = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titulo)}&prop=imageinfo&iiprop=url&iiurlwidth=1800&format=json&origin=*`;
      const j = await fetch(api).then((x) => x.json());
      const info = Object.values(j.query.pages)[0].imageinfo[0];
      const color = await createImageBitmap(await fetch(info.thumburl).then((x) => x.blob()));
      const dibujo = await createImageBitmap(new Blob([new Uint8Array(bytesLineas)], { type: 'image/jpeg' }));

      /** Gris de una imagen reducida por `f`. */
      const gris = (bmp, f) => {
        const w = Math.max(1, Math.round(bmp.width / f));
        const h = Math.max(1, Math.round(bmp.height / f));
        const c = new OffscreenCanvas(w, h);
        const x = c.getContext('2d');
        x.drawImage(bmp, 0, 0, w, h);
        const d = x.getImageData(0, 0, w, h).data;
        const g = new Float32Array(w * h);
        for (let p = 0; p < w * h; p++) g[p] = 0.299 * d[p * 4] + 0.587 * d[p * 4 + 1] + 0.114 * d[p * 4 + 2];
        return { g, w, h };
      };
      /** Distancia (chamfer 1/√2) de cada píxel al oscuro más cercano. */
      const distanciaAOscuro = ({ g, w, h }, umbral) => {
        const d = new Float32Array(w * h);
        for (let p = 0; p < w * h; p++) d[p] = g[p] < umbral ? 0 : 1e6;
        const R2 = Math.SQRT2;
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const p = y * w + x;
            if (x > 0) d[p] = Math.min(d[p], d[p - 1] + 1);
            if (y > 0) {
              d[p] = Math.min(d[p], d[p - w] + 1);
              if (x > 0) d[p] = Math.min(d[p], d[p - w - 1] + R2);
              if (x < w - 1) d[p] = Math.min(d[p], d[p - w + 1] + R2);
            }
          }
        for (let y = h - 1; y >= 0; y--)
          for (let x = w - 1; x >= 0; x--) {
            const p = y * w + x;
            if (x < w - 1) d[p] = Math.min(d[p], d[p + 1] + 1);
            if (y < h - 1) {
              d[p] = Math.min(d[p], d[p + w] + 1);
              if (x < w - 1) d[p] = Math.min(d[p], d[p + w + 1] + R2);
              if (x > 0) d[p] = Math.min(d[p], d[p + w - 1] + R2);
            }
          }
        return d;
      };
      /** Puntos oscuros del dibujo (muestreados), en píxeles del dibujo reducido. */
      const puntos = ({ g, w, h }, max) => {
        const todos = [];
        for (let p = 0; p < w * h; p++) if (g[p] < 128) todos.push(p);
        const paso = Math.max(1, Math.floor(todos.length / max));
        const xs = [];
        const ys = [];
        for (let i = 0; i < todos.length; i += paso) {
          xs.push(todos[i] % w);
          ys.push(Math.floor(todos[i] / w));
        }
        return { xs, ys };
      };
      /** Costo de llevar el dibujo al color con color = s·dibujo + (tx, ty) (en px reducidos). */
      const costo = (pts, dist, w, h, s, tx, ty) => {
        let suma = 0;
        for (let i = 0; i < pts.xs.length; i++) {
          const u = Math.round(pts.xs[i] * s + tx);
          const v = Math.round(pts.ys[i] * s + ty);
          suma += u < 0 || v < 0 || u >= w || v >= h ? 12 : Math.min(12, dist[v * w + u]);
        }
        return suma / pts.xs.length;
      };
      const buscar = (f, sMin, sMax, sPaso, txs, tys) => {
        const gd = gris(dibujo, f);
        const gc = gris(color, f);
        const orden = Float32Array.from(gc.g).sort();
        const umbral = orden[Math.floor(orden.length * 0.02)] + 25;
        const dist = distanciaAOscuro(gc, umbral);
        const pts = puntos(gd, 900);
        let mejor = { c: Infinity, s: 1, tx: 0, ty: 0 };
        for (let s = sMin; s <= sMax + 1e-9; s += sPaso)
          for (const tx of txs(s, gd, gc))
            for (const ty of tys(s, gd, gc)) {
              const c = costo(pts, dist, gc.w, gc.h, s, tx, ty);
              if (c < mejor.c) mejor = { c, s, tx, ty };
            }
        return mejor;
      };
      const rango = (a, b, paso = 1) => {
        const out = [];
        for (let v = a; v <= b; v += paso) out.push(v);
        return out;
      };
      // Escala de partida: el dibujo pudo haberse reducido al prepararlo.
      const F1 = 8;
      const g1 = buscar(
        F1,
        0.8,
        1.5,
        0.02,
        (s, gd, gc) => rango(Math.round(-0.3 * gc.w), Math.round(gc.w - gd.w * s * 0.7)),
        (s, gd, gc) => rango(Math.round(-0.3 * gc.h), Math.round(gc.h - gd.h * s * 0.7)),
      );
      const F2 = 2;
      const k = F1 / F2;
      const g2 = buscar(
        F2,
        g1.s - 0.02,
        g1.s + 0.02,
        0.004,
        () => rango(Math.round(g1.tx * k - 6), Math.round(g1.tx * k + 6)),
        () => rango(Math.round(g1.ty * k - 6), Math.round(g1.ty * k + 6)),
      );
      // Pasar a píxeles reales: color(px) = s · dibujo(px) + t·F2 (la escala no cambia).
      const tx = g2.tx * F2;
      const ty = g2.ty * F2;
      // A la mitad de tamaño: solo da el color de cada zona (la app la escala al tamaño del dibujo).
      const out = new OffscreenCanvas(Math.round(dibujo.width / 2), Math.round(dibujo.height / 2));
      const x = out.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, out.width, out.height);
      x.imageSmoothingQuality = 'high';
      x.drawImage(color, tx, ty, dibujo.width * g2.s, dibujo.height * g2.s, 0, 0, out.width, out.height);
      const blob = await out.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
      return {
        bytes: Array.from(new Uint8Array(await blob.arrayBuffer())),
        costo: g2.c,
        escala: g2.s,
        pagina: info.descriptionurl,
      };
    },
    [titulo, lineas],
  );
  writeFileSync(join(proyecto, 'public', 'biblioteca', `${id}-color.jpg`), Buffer.from(r.bytes));
  console.info(`${id}: escala ${r.escala.toFixed(3)}, desajuste ${r.costo.toFixed(2)} px, ${r.bytes.length} bytes`);
}
await navegador.close();
