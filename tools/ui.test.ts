// The ui layer's boundary (decision 059): what `src/ui/` holds moves to cell-ui as it is, so it imports nothing but
// itself and Svelte, reads no colour but its own tokens, names every token once, and every token has its default in
// `controls.css` and the app's mapping in theme.css.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { UI_TOKENS } from '../src/ui/tokens';

const ROOT = join(import.meta.dirname, '..');
const UI = join(ROOT, 'src/ui');
const files = readdirSync(UI).filter((f) => /\.(ts|svelte|css)$/.test(f) && !f.endsWith('.test.ts'));
const read = (f: string) => readFileSync(join(UI, f), 'utf8');

describe('the ui layer, staged for cell-ui (decision 059)', () => {
  it('imports nothing but itself and Svelte', () => {
    for (const f of files) {
      const from = [...read(f).matchAll(/(?:^|\n)\s*import\s[^'"]*?['"]([^'"]+)['"]/g)].map((m) => m[1]!);
      for (const m of from) expect(m === 'svelte' || m.startsWith('svelte/') || (m.startsWith('./') && !m.includes('/', 2)), `${f} imports ${m}`).toBe(true);
    }
  });

  it('reads no colour, size or font but its tokens and what it sets itself', () => {
    for (const f of files) {
      const text = read(f);
      const own = new Set([...text.matchAll(/(--[a-z][\w-]*)\s*:/g), ...text.matchAll(/style:(--[a-z][\w-]*)/g)].map((m) => m[1]!));
      for (const [, name] of text.matchAll(/var\((--[a-z][\w-]*)/g))
        expect(name!.startsWith('--cell-ui-') ? (UI_TOKENS as readonly string[]).includes(name!) : own.has(name!), `${f} reads ${name}`).toBe(true);
    }
  });

  it('gives every token a default, and the app maps every one', () => {
    const defaults = read('controls.css');
    const theme = readFileSync(join(ROOT, 'src/app/theme.css'), 'utf8');
    for (const t of UI_TOKENS) {
      expect(defaults, `${t}'s default`).toContain(`${t}:`);
      expect(theme, `the app's ${t}`).toContain(`${t}:`);
    }
  });
});
