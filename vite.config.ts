import { execSync } from 'node:child_process';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type Plugin } from 'vitest/config';

// What this build is, so an open app finds a newer one on the server and takes it without a manual refresh
// (`src/app/update.svelte.ts`, cell-universe#60): the commit and when it was built, in the bundle and in `version.json`.
const commit = (() => {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'unknown';
  }
})();
const build = `${commit}-${new Date().toISOString().slice(0, 19)}`;
process.env.VITE_BUILD = build;
const version: Plugin = {
  name: 'version',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build }) });
  },
};

export default defineConfig({
  // Relative paths, so the build serves from any folder: GitHub Pages' /cell-universe/ or a file server.
  base: './',
  plugins: [svelte(), version],
  // cells is imported only by its worker, found late by Vite's scan: named here, so a cold dev server doesn't reload the page
  // the first time the worker loads (decision 039).
  optimizeDeps: { include: ['@yggi/cells', '@yggi/cells/library', '@yggi/cells/repository'] },
  test: { include: ['src/**/*.test.ts', 'tools/**/*.test.ts'] },
});
