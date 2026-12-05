// The docs' own checks: every page in docs/INDEX.md, every relative link resolving, every decision in docs/MEMORY.md's list.
// Written after yggi/webmidi's (tools/reading-list.ts and its neighbours @ 7acb327), smaller.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

function markdown(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((f) => {
    const p = join(dir, f);
    if (['node_modules', '.git', 'fixtures', 'dist'].includes(f)) return [];
    return statSync(join(ROOT, p)).isDirectory() ? markdown(p) : f.endsWith('.md') ? [p] : [];
  });
}

describe('the docs', () => {
  const pages = markdown('.');

  it('resolve every relative link', () => {
    const broken: string[] = [];
    for (const page of pages) {
      const text = read(page).replace(/```[\s\S]*?```/g, '');
      for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        if (!target || /^[a-z]+:/.test(target) || target.startsWith('#')) continue;
        const path = target.split('#')[0]!;
        if (!existsSync(join(ROOT, dirname(page), path))) broken.push(`${page} → ${target}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('are each listed in docs/INDEX.md', () => {
    const index = read('docs/INDEX.md');
    const missing = pages
      .filter((p) => p.startsWith('docs/') && !p.startsWith('docs/decisions/') && p !== 'docs/INDEX.md')
      .map((p) => relative('docs', p))
      .filter((p) => !index.includes(`](${p})`));
    expect(missing).toEqual([]);
  });

  it('list every decision in docs/MEMORY.md, by its file', () => {
    const memory = read('docs/MEMORY.md');
    const missing = readdirSync(join(ROOT, 'docs/decisions'))
      .filter((f) => /^\d{3}-.*\.md$/.test(f))
      .filter((f) => !memory.includes(`decisions/${f}`));
    expect(missing).toEqual([]);
  });
});
