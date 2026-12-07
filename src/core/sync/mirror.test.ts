import { describe, expect, it } from 'vitest';
import { ChangedSince, lazyFiles, LAZY, mergePage, NEVER_SYNCED, planSync, syncSides, type Expect, type Laziness, type Side, type SyncState } from './mirror';

/** A side in memory: its token a counter bumped on every write, as a file's modification time would be. */
function memory(label: string, files: Record<string, string> = {}): Side & { files: Map<string, Uint8Array>; tokens: Map<string, string> } {
  let clock = 0;
  const enc = new TextEncoder();
  const fs = new Map<string, Uint8Array>(Object.entries(files).map(([p, t]) => [p, enc.encode(t)]));
  const tokens = new Map([...fs.keys()].map((p) => [p, `${label}${++clock}`]));
  // as SilverBullet's If-None-Match and If-Match on its sha256 do, and a folder's check of its token
  const check = (p: string, e?: Expect) => {
    if (!e) return;
    const held = fs.get(p);
    if ('absent' in e ? held !== undefined : held === undefined || tokens.get(p) !== e.token || (e.hash !== undefined && e.hash !== hashOf(held))) throw new ChangedSince(p, label);
  };
  return {
    label,
    files: fs,
    tokens,
    list: async () => [...fs.keys()].filter((p) => !p.split('/').some((s) => s.startsWith('.'))).map((path) => ({ path, token: tokens.get(path)! })),
    get: async (p) => {
      const d = fs.get(p);
      if (!d) throw new Error(`${label} has no ${p}`);
      return d;
    },
    put: async (p, d, e) => {
      check(p, e);
      fs.set(p, d);
      const t = `${label}${++clock}`;
      tokens.set(p, t);
      return t;
    },
    remove: async (p, e) => {
      check(p, e);
      fs.delete(p);
      tokens.delete(p);
    },
  };
}

/** A stand-in for SHA-256: the text itself, so a test reads what a hash was taken of. */
const hashOf = (d: Uint8Array) => `#${new TextDecoder().decode(d)}`;
const hash = async (d: Uint8Array) => hashOf(d);

const text = (side: { files: Map<string, Uint8Array> }, p: string) => new TextDecoder().decode(side.files.get(p));
const change = async (side: Side, p: string, t: string) => side.put(p, new TextEncoder().encode(t));

async function sync(home: Side, mirror: Side, state: SyncState = NEVER_SYNCED) {
  const r = await syncSides(home, mirror, state);
  if ('problem' in r) throw new Error(r.problem);
  return r;
}

const PAGE = '---\nkind: recording\ntitle: Kick\ntags: [drum]\n---\n\nA kick.\n';

describe('a plan', () => {
  it('copies what is on one side only, and does nothing where both are as they were', () => {
    const state: SyncState = { version: 1, entries: { 'a.md': { home: 'h1', mirror: 'm1' } } };
    expect(
      planSync(
        [
          { path: 'a.md', token: 'h1' },
          { path: 'b.wav', token: 'h2' },
        ],
        [
          { path: 'a.md', token: 'm1' },
          { path: 'c.md', token: 'm2' },
        ],
        state,
      ),
    ).toEqual({
      steps: [
        { do: 'copy', path: 'b.wav', from: 'home' },
        { do: 'copy', path: 'c.md', from: 'mirror' },
      ],
    });
  });

  it('carries a deletion over, unless the other side changed the file since: a change wins', () => {
    const state: SyncState = { version: 1, entries: { 'gone.md': { home: 'h1', mirror: 'm1' }, 'kept.md': { home: 'h2', mirror: 'm2' }, 'both.md': { home: 'h3', mirror: 'm3' } } };
    expect(
      planSync(
        [
          { path: 'gone.md', token: 'h1' },
          { path: 'kept.md', token: 'h9' },
        ],
        [{ path: 'x', token: 'm0' }],
        state,
      ),
    ).toEqual({
      steps: [
        { do: 'forget', path: 'both.md' },
        { do: 'delete', path: 'gone.md', on: 'home' },
        { do: 'copy', path: 'kept.md', from: 'home' },
        { do: 'copy', path: 'x', from: 'mirror' },
      ],
    });
  });

  it('refuses a side that lists nothing while the state remembers files: an unplugged drive empties nothing', () => {
    const state: SyncState = { version: 1, entries: { 'a.md': { home: 'h1', mirror: 'm1' } } };
    expect(planSync([{ path: 'a.md', token: 'h1' }], [], state)).toEqual({ problem: expect.stringContaining('the mirror lists no file, while 1 were there') });
  });
});

describe('a page changed on both sides', () => {
  it('takes each key from the side that changed it', () => {
    const home = PAGE.replace('title: Kick', 'title: Big kick');
    const mirror = PAGE.replace('tags: [drum]', 'tags: [drum, "808"]');
    expect(mergePage(PAGE, home, mirror)).toEqual({ text: '---\nkind: recording\ntitle: Big kick\ntags: [drum, "808"]\n---\n\nA kick.\n' });
  });

  it('takes the prose from the side that changed it, and a key one side removed stays removed', () => {
    const home = PAGE.replace('tags: [drum]\n', '');
    const mirror = PAGE.replace('A kick.', 'A kick, tuned low.');
    expect(mergePage(PAGE, home, mirror)).toEqual({ text: '---\nkind: recording\ntitle: Kick\n---\n\nA kick, tuned low.\n' });
  });

  it('names what both sides changed differently', () => {
    expect(mergePage(PAGE, PAGE.replace('Kick', 'A'), PAGE.replace('Kick', 'B').replace('A kick.', 'B.'))).toEqual({ conflicts: ['`title`'] });
    expect(mergePage(PAGE, PAGE.replace('A kick.', 'one'), PAGE.replace('A kick.', 'two'))).toEqual({ conflicts: ['the prose'] });
  });

  it('new on both sides with no base: what they agree on is kept, what they differ in is a conflict', () => {
    expect(mergePage(undefined, PAGE, PAGE)).toEqual({ text: PAGE });
    expect(mergePage(undefined, PAGE, PAGE.replace('Kick', 'Snare'))).toEqual({ conflicts: ['`title`'] });
  });
});

describe('two sides synced', () => {
  it('meet in the middle, then a second sync does nothing', async () => {
    const home = memory('h', { 'universe.md': '---\nformat: cell-universe/2\n---\n', 'recordings/kick.md': PAGE });
    const mirror = memory('m', { 'notes.md': '# Notes\n', '.obsidian/x.json': '{}' });
    const first = await sync(home, mirror);
    expect(first.report).toMatchObject({ toMirror: ['recordings/kick.md', 'universe.md'], toHome: ['notes.md'], conflicts: [] });
    expect([...home.files.keys()].sort()).toEqual(['notes.md', 'recordings/kick.md', 'universe.md']);
    const again = await sync(home, mirror, first.state);
    expect(again.report).toEqual({ toMirror: [], toHome: [], deleted: [], merged: [], conflicts: [], later: [] });
    expect(again.state).toEqual(first.state);
  });

  it('merges a page edited on both sides, and deletes on one side what the other deleted', async () => {
    const home = memory('h', { 'universe.md': 'u', 'kick.md': PAGE, 'old.wav': 'x' });
    const mirror = memory('m');
    const { state } = await sync(home, mirror);
    await change(home, 'kick.md', PAGE.replace('title: Kick', 'title: Big kick'));
    await change(mirror, 'kick.md', PAGE.replace('A kick.', 'Tuned low.'));
    await mirror.remove('old.wav');
    const r = await sync(home, mirror, state);
    expect(r.report).toMatchObject({ merged: ['kick.md'], deleted: [{ path: 'old.wav', on: 'home' }], conflicts: [] });
    expect(text(home, 'kick.md')).toBe(text(mirror, 'kick.md'));
    expect(text(home, 'kick.md')).toContain('title: Big kick');
    expect(text(home, 'kick.md')).toContain('Tuned low.');
    expect(home.files.has('old.wav')).toBe(false);
  });

  it('leaves a file changed on both sides as it is on each, and finds it again next time', async () => {
    const home = memory('h', { 'universe.md': 'u', 'a.wav': 'one' });
    const mirror = memory('m');
    const { state } = await sync(home, mirror);
    await change(home, 'a.wav', 'two');
    await change(mirror, 'a.wav', 'three');
    const r = await sync(home, mirror, state);
    expect(r.report.conflicts).toEqual([{ path: 'a.wav', why: expect.stringContaining('never merged') }]);
    expect([text(home, 'a.wav'), text(mirror, 'a.wav')]).toEqual(['two', 'three']);
    expect((await sync(home, mirror, r.state)).report.conflicts.map((c) => c.path)).toEqual(['a.wav']);
  });

  it('settles a file both sides changed to the same bytes without copying it', async () => {
    const home = memory('h', { 'universe.md': 'u', 'a.md': PAGE });
    const mirror = memory('m', { 'a.md': PAGE });
    const r = await sync(home, mirror);
    expect(r.report).toMatchObject({ toMirror: ['universe.md'], toHome: [], merged: [] });
    expect(r.state.entries['a.md']).toEqual({ home: home.tokens.get('a.md'), mirror: mirror.tokens.get('a.md'), text: PAGE });
  });

  it('does nothing when the plan is refused', async () => {
    const home = memory('h', { 'universe.md': 'u' });
    const mirror = memory('m');
    expect(await syncSides(home, mirror, NEVER_SYNCED, () => false)).toEqual({ problem: expect.stringContaining('not confirmed') });
    expect(mirror.files.size).toBe(0);
  });
});

describe('a home that leaves attachments on the mirror until wanted (decision 060)', () => {
  const lazy = (held: (p: string) => boolean = () => true): Laziness => ({ lazy: (p) => !p.endsWith('.md'), held });
  const syncLazy = async (home: Side, mirror: Side, state: SyncState, held?: (p: string) => boolean) => {
    const r = await syncSides(home, mirror, state, () => true, lazy(held));
    if ('problem' in r) throw new Error(r.problem);
    return r;
  };

  it('takes the pages home and holds the attachments’ places, fetching none, and a second sync does nothing', async () => {
    const home = memory('h', { 'universe.md': 'u' });
    const mirror = memory('m', { 'kick.md': PAGE, 'kick.wav': 'audio' });
    let gets = 0;
    const counted: Side = { ...mirror, get: (p) => (gets++, mirror.get(p)) };
    const first = await syncLazy(home, counted, NEVER_SYNCED);
    expect([...home.files.keys()].sort()).toEqual(['kick.md', 'universe.md']);
    expect(gets).toBe(1);
    expect(first.state.entries['kick.wav']).toEqual({ home: LAZY + mirror.tokens.get('kick.wav'), mirror: mirror.tokens.get('kick.wav') });
    expect([...lazyFiles(first.state)]).toEqual([['kick.wav', mirror.tokens.get('kick.wav')]]);
    const again = await syncLazy(home, counted, first.state);
    expect(again.report).toEqual({ toMirror: [], toHome: [], deleted: [], merged: [], conflicts: [], later: [] });
  });

  it('follows a changed attachment by its token, lets go of one the mirror deleted, and sends one made at home', async () => {
    const home = memory('h', { 'universe.md': 'u' });
    const mirror = memory('m', { 'kick.md': PAGE, 'kick.wav': 'one', 'snare.wav': 's' });
    const { state } = await syncLazy(home, mirror, NEVER_SYNCED);
    await change(mirror, 'kick.wav', 'two');
    await mirror.remove('snare.wav');
    await change(home, 'hat.wav', 'h');
    const r = await syncLazy(home, mirror, state);
    expect(r.report).toMatchObject({ toHome: ['kick.wav'], toMirror: ['hat.wav'], deleted: [{ path: 'snare.wav', on: 'home' }] });
    expect(lazyFiles(r.state).get('kick.wav')).toBe(mirror.tokens.get('kick.wav'));
    expect(home.files.has('kick.wav')).toBe(false);
  });

  it('deletes from the mirror an attachment no page holds any more', async () => {
    const home = memory('h', { 'universe.md': 'u' });
    const mirror = memory('m', { 'kick.md': PAGE, 'kick.wav': 'one' });
    const { state } = await syncLazy(home, mirror, NEVER_SYNCED);
    await home.remove('kick.md');
    const r = await syncLazy(home, mirror, state, () => false);
    expect(r.report.deleted).toEqual([
      { path: 'kick.md', on: 'mirror' },
      { path: 'kick.wav', on: 'mirror' },
    ]);
    expect([...mirror.files.keys()]).toEqual(['universe.md']);
  });
});

describe('a write never overwrites a change made since the sync listed it (cell-universe#104)', () => {
  /** A side another writer changes between the sync's listing and its first write or deletion there. */
  function racing(side: ReturnType<typeof memory>, path: string, to: string | null) {
    let done = false;
    const race = async () => {
      if (done) return;
      done = true;
      if (to === null) (side.files.delete(path), side.tokens.delete(path));
      else (side.files.set(path, new TextEncoder().encode(to)), side.tokens.set(path, 'theirs'));
    };
    return {
      ...side,
      put: async (p: string, d: Uint8Array, e?: Expect) => (await race(), side.put(p, d, e)),
      remove: async (p: string, e?: Expect) => (await race(), side.remove(p, e)),
    };
  }

  it('keeps each file’s hash, and sends it with the next write', async () => {
    const home = memory('h', { 'a.md': 'one' });
    const mirror = memory('m');
    const first = await syncSides(home, mirror, NEVER_SYNCED, undefined, undefined, hash);
    if ('problem' in first) throw new Error(first.problem);
    expect(first.state.entries['a.md']!.hash).toBe('#one');
    const seen: (Expect | undefined)[] = [];
    const watched = { ...mirror, put: (p: string, d: Uint8Array, e?: Expect) => (seen.push(e), mirror.put(p, d, e)) };
    await change(home, 'a.md', 'two');
    await change(home, 'b.md', 'new');
    const r = await syncSides(home, watched, first.state, undefined, undefined, hash);
    if ('problem' in r) throw new Error(r.problem);
    expect(seen).toEqual([{ token: expect.any(String), hash: '#one' }, { absent: true }]);
    expect(text(mirror, 'a.md')).toBe('two');
  });

  it('a page changed on the mirror after it was listed is left, named, and merged by the next sync', async () => {
    const home = memory('h', { 'a.md': '---\ntitle: A\n---\n' });
    const mirror = memory('m');
    const first = await syncSides(home, mirror, NEVER_SYNCED, undefined, undefined, hash);
    if ('problem' in first) throw new Error(first.problem);
    await change(home, 'a.md', '---\ntitle: A\ntags: [x]\n---\n');
    const r = await syncSides(home, racing(mirror, 'a.md', '---\ntitle: A\n---\n\nWritten in SilverBullet.\n'), first.state, undefined, undefined, hash);
    if ('problem' in r) throw new Error(r.problem);
    expect(r.report.conflicts).toEqual([]);
    expect(r.report.later).toEqual([{ path: 'a.md', why: expect.stringContaining('changed on m since the sync listed it') }]);
    expect(text(mirror, 'a.md')).toContain('Written in SilverBullet.');
    // the next sync sees both changes and merges them
    const next = await syncSides(home, mirror, r.state, undefined, undefined, hash);
    if ('problem' in next) throw new Error(next.problem);
    expect(next.report.merged).toEqual(['a.md']);
    expect(text(mirror, 'a.md')).toBe('---\ntitle: A\ntags: [x]\n---\n\nWritten in SilverBullet.\n');
  });

  it('a deletion of a file changed since is refused, and the next sync brings it back', async () => {
    const home = memory('h', { 'a.wav': 'take', 'universe.md': 'u' });
    const mirror = memory('m');
    const first = await syncSides(home, mirror, NEVER_SYNCED, undefined, undefined, hash);
    if ('problem' in first) throw new Error(first.problem);
    await home.remove('a.wav');
    const r = await syncSides(home, racing(mirror, 'a.wav', 'a better take'), first.state, undefined, undefined, hash);
    if ('problem' in r) throw new Error(r.problem);
    expect(r.report.deleted).toEqual([]);
    expect(text(mirror, 'a.wav')).toBe('a better take');
    const next = await syncSides(home, mirror, r.state, undefined, undefined, hash);
    if ('problem' in next) throw new Error(next.problem);
    expect(text(home, 'a.wav')).toBe('a better take');
  });

  it('a file new at home that appeared on the mirror meanwhile is not overwritten', async () => {
    const home = memory('h', { 'n.md': 'mine' });
    const mirror = memory('m', { 'other.md': 'x' });
    const r = await syncSides(home, racing(mirror, 'n.md', 'theirs'), NEVER_SYNCED, undefined, undefined, hash);
    if ('problem' in r) throw new Error(r.problem);
    expect(text(mirror, 'n.md')).toBe('theirs');
    expect(r.report.later.map((c) => c.path)).toEqual(['n.md']);
  });
});
