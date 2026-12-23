// The ui layer is cell-ui's (`@yggi/cell-ui/ui`, decision 061, lifted in its decisions 009 to 014); what stays in
// `src/ui/` is the sampler's rails, kept here to be reconciled with cell-ui's edit layers. They import nothing but
// themselves, Svelte and cell-ui, read no colour but the ui layer's tokens, and the app maps every one in theme.css.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { UI_TOKENS } from '@yggi/cell-ui/ui';

const ROOT = join(import.meta.dirname, '..');
const UI = join(ROOT, 'src/ui');
// (and the graph kit, decision 189, kept to be lifted into cell-ui: Svelte Flow its one more import; the pick window, decision 191)
const files = ['', 'graph/', 'pick/', 'changes/'].flatMap((d) =>
  readdirSync(join(UI, d))
    .filter((f) => /\.(ts|svelte|css)$/.test(f) && !f.endsWith('.test.ts'))
    .map((f) => d + f),
);
const read = (f: string) => readFileSync(join(UI, f), 'utf8');
// the meters' silent zone, read by cell-ui's LiveFlow and the rails, named by cell-ui#46 after v0.10.0
const TOKENS: readonly string[] = [...new Set([...UI_TOKENS, '--cell-ui-cool'])];

describe('the rails beside cell-ui’s ui layer (decision 061)', () => {
  it('import nothing but themselves, Svelte and cell-ui', () => {
    for (const f of files) {
      const from = [...read(f).matchAll(/(?:^|\n)\s*import\s[^'"]*?['"]([^'"]+)['"]/g)].map((m) => m[1]!);
      for (const m of from)
        expect(
          m === 'svelte' ||
            m.startsWith('svelte/') ||
            m.startsWith('@yggi/cell-ui/') ||
            (m.startsWith('./') && !m.includes('/', 2)) ||
            (f.startsWith('graph/') && m === '@xyflow/svelte'),
          `${f} imports ${m}`,
        ).toBe(true);
    }
  });

  it('read no colour, size or font but the ui layer’s tokens and what they set themselves', () => {
    for (const f of files) {
      const text = read(f);
      const own = new Set([...text.matchAll(/(--[a-z][\w-]*)\s*:/g), ...text.matchAll(/style:(--[a-z][\w-]*)/g)].map((m) => m[1]!));
      for (const [, name] of text.matchAll(/var\((--[a-z][\w-]*)/g))
        expect(name!.startsWith('--cell-ui-') ? TOKENS.includes(name!) : own.has(name!), `${f} reads ${name}`).toBe(true);
    }
  });

  it('maps every one of the ui layer’s tokens in the app’s theme', () => {
    const theme = readFileSync(join(ROOT, 'src/app/theme.css'), 'utf8');
    for (const t of TOKENS) expect(theme, `the app's ${t}`).toContain(`${t}:`);
  });
});
