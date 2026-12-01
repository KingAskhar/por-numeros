/// <reference types="vitest" />
import { defineConfig } from 'vite';

export default defineConfig({
  // Rutas relativas: así dist/ funciona también desde GitHub Pages o una subcarpeta.
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: true },
  server: { port: 5173 },
  test: {
    include: ['tests/core/**/*.test.ts'],
    environment: 'node',
  },
});
