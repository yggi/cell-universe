import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the build serves from any folder: GitHub Pages' /cell-universe/ or a file server.
  base: './',
  plugins: [svelte()],
  // cells is imported only by its worker, found late by Vite's scan: named here, so a cold dev server doesn't reload the page
  // the first time the worker loads (decision 039).
  optimizeDeps: { include: ['@yggi/cells', '@yggi/cells/library', '@yggi/cells/repository'] },
  test: { include: ['src/**/*.test.ts', 'tools/**/*.test.ts'] },
});
