// This computer's boundary (decision 078, cell-universe#80): what the browser offers of the computer it runs on (its
// MIDI, its audio interfaces, the output chosen, its permissions, USB and serial, a folder picked) is reached in `src/web/local/` alone,
// so a browser's differences are met in one place. `src/app/tap.ts` is exempt: it runs on a vendor's page, not here.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const LOCAL = 'src/web/local/';
const EXEMPT = new Set(['src/app/tap.ts']);
const REACH = /\b(enumerateDevices|getUserMedia|setSinkId|navigator\.usb|navigator\.serial|navigator\.hid|requestMIDIAccess|permissions\.query|showDirectoryPicker)\b/;

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const code = walk(join(ROOT, 'src'))
  .map((p) => relative(ROOT, p))
  .filter((p) => /\.(ts|svelte)$/.test(p) && !p.endsWith('.test.ts') && !p.startsWith('src/core/'));

describe('this computer, reached in one place (decision 078)', () => {
  it('reaches the browser’s devices only in src/web/local/', () => {
    for (const p of code) {
      if (p.startsWith(LOCAL) || EXEMPT.has(p)) continue;
      const hit = readFileSync(join(ROOT, p), 'utf8')
        .split('\n')
        .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
        .find((l) => REACH.test(l));
      expect(hit, `${p} reaches this computer outside ${LOCAL}`).toBeUndefined();
    }
  });
});
