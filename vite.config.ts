import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type Plugin } from 'vitest/config';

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

/** Which build this is, in a word: what an open app compares with `version.json` to find a newer one (decision 085). */
const buildId = (b: ReturnType<typeof build>) => `${b.commit ?? 'uncommitted'}@${b.built}`;

// the same build beside the app as `version.json`, asked for by `src/app/update.svelte.ts` (cell-universe#60)
const versionFile = (b: ReturnType<typeof build>): Plugin => ({
  name: 'version',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: buildId(b) }) });
  },
});

export default defineConfig(({ mode }) => {
  const b = build(mode);
  return {
    // Relative paths, so the build serves from any folder: GitHub Pages' /cell-universe/ or a file server.
    base: './',
    plugins: [svelte(), versionFile(b)],
    define: { __BUILD__: JSON.stringify(b), __BUILD_ID__: JSON.stringify(buildId(b)) },
    // cells is imported only by its workers (the cells worker's, the live player's), and pdf.js only when a PDF opens, so both
    // are found late by Vite's scan: named here, so a cold dev server doesn't reload the page the first time either loads
    // (decision 039; the live player's left out, a cold run's tab reloaded under it, cell-universe#266).
    optimizeDeps: { include: ['@yggi/cells', '@yggi/cells/inspect', '@yggi/cells/library', '@yggi/cells/repository', '@yggi/cells/web', '@yggi/cells/web/worker', 'pdfjs-dist'] },
    // one worker reused across files (the tests hold no state between files, checked with their files shuffled): half the time
    test: { include: ['src/**/*.test.ts', 'tools/**/*.test.ts'], isolate: false },
  };
});
