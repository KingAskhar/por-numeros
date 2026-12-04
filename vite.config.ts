/// <reference types="vitest" />
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Archivos de public/ que van en la caché de la app. */
function archivosPublicos(dir: string, base = dir): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre);
    const rel = relative(base, ruta).split(sep).join('/');
    // De la biblioteca solo el catálogo; cada obra se guarda al abrirla.
    if (rel.startsWith('biblioteca/') && rel !== 'biblioteca/biblioteca.json') return [];
    return statSync(ruta).isDirectory() ? archivosPublicos(ruta, base) : [rel];
  });
}

/**
 * App instalable sin conexión: al compilar, genera dist/sw.js a partir de src/pwa/sw-plantilla.js
 * con la lista de archivos de esta versión y una huella para su caché. Sin dependencias.
 */
function serviceWorker(): Plugin {
  return {
    name: 'por-numeros-service-worker',
    apply: 'build',
    generateBundle(_opciones, bundle) {
      const archivos = [
        ...Object.keys(bundle).filter((f) => !f.endsWith('.map')),
        ...archivosPublicos('public'),
      ].sort();
      const version = createHash('sha256').update(archivos.join('\n')).digest('hex').slice(0, 12);
      const plantilla = readFileSync('src/pwa/sw-plantilla.js', 'utf8');
      const codigo = plantilla
        .replace("'__VERSION__'", `'${version}'`)
        .replace("'__ARCHIVOS__'", JSON.stringify(JSON.stringify(archivos.map((f) => `./${f}`))));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: codigo });
    },
  };
}

export default defineConfig({
  // Rutas relativas: así dist/ funciona también desde GitHub Pages o una subcarpeta.
  base: './',
  plugins: [serviceWorker()],
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: true },
  server: { port: 5173 },
  test: {
    include: ['tests/core/**/*.test.ts'],
    environment: 'node',
  },
});
