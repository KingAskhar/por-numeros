// Genera los íconos PNG de la app instalable (PWA) a partir de public/iconos/icono.svg, con el
// Chromium de Playwright (ya es dependencia de desarrollo): no agrega dependencias.
// Uso, desde la carpeta del proyecto:  node scripts/iconos-pwa.mjs .
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const proyecto = resolve(process.argv[2] ?? '.');
const require = createRequire(join(proyecto, 'package.json'));
const { chromium } = require('@playwright/test');

const svg = readFileSync(join(proyecto, 'public', 'iconos', 'icono.svg'), 'utf8');
const navegador = await chromium.launch();
const pagina = await navegador.newPage();
for (const lado of [192, 512]) {
  const bytes = await pagina.evaluate(
    async ([texto, lado]) => {
      const img = new Image();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(texto)}`;
      await img.decode();
      const c = new OffscreenCanvas(lado, lado);
      c.getContext('2d').drawImage(img, 0, 0, lado, lado);
      const blob = await c.convertToBlob({ type: 'image/png' });
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    },
    [svg, lado],
  );
  writeFileSync(join(proyecto, 'public', 'iconos', `icono-${lado}.png`), Buffer.from(bytes));
  console.info(`icono-${lado}.png: ${bytes.length} bytes`);
}
await navegador.close();
