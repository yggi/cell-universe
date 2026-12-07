import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

/** A git answer, or nothing where there is no git (an exported folder, a tarball). */
const git = (args: string): string | undefined => {
  try {
    return execSync(`git ${args}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || undefined;
  } catch {
    return undefined;
  }
};

// What this build is, shown in the system tab (decision 076): the commit and branch it was built from, whether the tree
// had changes, when, and the siblings' tags it was built with. GitHub's checkout is detached, so its branch is its ref.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string; devDependencies: Record<string, string> };
const build = (mode: string) => ({
  version: pkg.version,
  mode,
  commit: process.env.GITHUB_SHA ?? git('rev-parse HEAD'),
  branch: process.env.GITHUB_REF_NAME ?? git('rev-parse --abbrev-ref HEAD'),
  dirty: !process.env.GITHUB_SHA && !!git('status --porcelain'),
  committed: git('log -1 --format=%cI'),
  built: new Date().toISOString(),
  siblings: Object.fromEntries(
    Object.entries(pkg.devDependencies)
      .filter(([name, spec]) => name.startsWith('@yggi/') && spec.includes('#'))
      .map(([name, spec]) => [name.slice('@yggi/'.length), spec.split('#')[1]!]),
  ),
});

export default defineConfig(({ mode }) => ({
  // Relative paths, so the build serves from any folder: GitHub Pages' /cell-universe/ or a file server.
  base: './',
  plugins: [svelte()],
  define: { __BUILD__: JSON.stringify(build(mode)) },
  // cells is imported only by its worker, found late by Vite's scan: named here, so a cold dev server doesn't reload the page
  // the first time the worker loads (decision 039).
  optimizeDeps: { include: ['@yggi/cells', '@yggi/cells/library', '@yggi/cells/repository'] },
  test: { include: ['src/**/*.test.ts', 'tools/**/*.test.ts'] },
}));
