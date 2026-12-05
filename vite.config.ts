import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the build serves from any folder: GitHub Pages' /cell-universe/ or a file server.
  base: './',
  plugins: [svelte()],
  test: { include: ['src/**/*.test.ts', 'tools/**/*.test.ts'] },
});
