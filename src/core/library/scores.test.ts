import { describe, expect, it } from 'vitest';
import { madeScorePages, rewrittenScore } from './scores';
import { readPage } from '../format/page';
import { writeMidi } from '../midi/smf';

const sha256 = async (b: Uint8Array) => Buffer.from(await crypto.subtle.digest('SHA-256', b as BufferSource)).toString('hex');
const hit = (tick: number) => ({ channel: 9, key: 36, velocity: 100, tick, ticks: 24 });

describe('a score written anew in place (decision 118)', () => {
  it('writes the file at its attachment and its page’s hash and facts, its other keys and prose kept', async () => {
    const made = await madeScorePages({
      dir: 'scores',
      title: 'Beat',
      bytes: writeMidi({ ppq: 96, notes: [hit(0)] }),
      sha256,
      source: 'here',
      about: 'Mine.',
      taken: () => false,
      tags: ['drums'],
    });
    if ('problem' in made) throw new Error(made.problem);
    const original = made.files[1]!.data as string;
    const bytes = writeMidi({ ppq: 96, notes: [hit(0), hit(96)], end: 384 });
    const files = await rewrittenScore({ name: made.name, attachment: 'beat.mid' }, original, bytes, sha256);
    if ('problem' in files) throw new Error(files.problem);
    expect(files.map((f) => f.path)).toEqual(['scores/beat.mid', 'scores/beat.md']);
    expect(files[0]!.data).toBe(bytes);
    const page = readPage(files[1]!.data as string);
    if ('problems' in page) throw new Error('unread');
    expect(page.frontmatter.hash).toBe(`sha256:${await sha256(bytes)}`);
    expect(page.frontmatter.notes).toBe(2);
    expect(page.frontmatter.tags).toEqual(['drums']);
    expect(page.frontmatter.source).toBe('here');
    expect(page.body).toBe('\nMine.\n');
  });
});
