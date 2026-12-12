// The drivers' boundary (decision 144): each driver's folder is staged to be a package of its own, so it imports nothing
// of the app but `../sdk` and the engines it plays (decision 007), and nothing outside it reaches past its `index.ts`;
// every folder with one is in the registry, and the app's views of a driver sit in a folder of the same name.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DRIVER_PACKAGES } from '../src/core/devices/packages';

const ROOT = join(import.meta.dirname, '..');
const DEVICES = join(ROOT, 'src/core/devices');
const folders = readdirSync(DEVICES).filter((f) => statSync(join(DEVICES, f)).isDirectory());
/**
 * The engines a driver may play, by its folder: shared sound models with code of their own (decisions 007 and 155), and
 * the Circuit Tracks' file formats the library composes too.
 */
const ENGINES: Readonly<Record<string, readonly string[]>> = { 'circuit-tracks': ['../../engines/circuit', '../../circuit/'] };
/** The cores a driver speaks through (decision 001), at their tags. */
const CORES = ['@yggi/ep133-sysex', '@yggi/webmidi/'];

const importsOf = (text: string) => [...text.matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]!);
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === 'node_modules' || f.startsWith('.') ? [] : walk(p);
    return /\.(ts|svelte|mjs)$/.test(f) ? [p] : [];
  });

describe("the drivers' boundary (decision 144)", () => {
  it('is a package for every folder with an index, and a folder for every package', () => {
    expect(folders.filter((f) => existsSync(join(DEVICES, f, 'index.ts'))).sort()).toEqual(DRIVER_PACKAGES.map((p) => p.id).sort());
  });

  it("has a driver's folder import only itself, the sdk, its engines and the cores", () => {
    for (const pkg of DRIVER_PACKAGES) {
      const dir = join(DEVICES, pkg.id);
      for (const f of readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')))
        for (const m of importsOf(readFileSync(join(dir, f), 'utf8'))) {
          const ok = (m.startsWith('./') && !m.includes('/', 2)) || m === '../sdk' || (ENGINES[pkg.id] ?? []).some((e) => m.startsWith(e)) || CORES.some((c) => m.startsWith(c));
          expect(ok, `${pkg.id}/${f} imports ${m}`).toBe(true);
        }
    }
  });

  it("has nothing outside a driver's folder reach past its index", () => {
    const into = new RegExp(`devices/(${folders.join('|')})/([\\w.-]+)$`);
    for (const f of [...walk(join(ROOT, 'src')), ...walk(join(ROOT, 'tools'))]) {
      const rel = relative(ROOT, f);
      for (const m of importsOf(readFileSync(f, 'utf8'))) {
        const hit = into.exec(m);
        if (!hit || rel.startsWith(`src/core/devices/${hit[1]}/`)) continue;
        expect(hit[2], `${rel} imports ${m}`).toBe('index');
      }
    }
  });

  it("has the app's views of a driver in a folder named as its package", () => {
    const app = join(ROOT, 'src/app/drivers');
    const views = readdirSync(app).filter((f) => statSync(join(app, f)).isDirectory());
    expect(views.filter((v) => !DRIVER_PACKAGES.some((p) => p.id === v))).toEqual([]);
  });
});
