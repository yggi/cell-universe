import { describe, expect, it } from 'vitest';
import { FORMAT, readLibrary } from '../../core';
import { actionsAnywhere, actionsHere, PROVIDERS, sectionsHere } from './index';

const lib = readLibrary({
  'universe.md': `---\nformat: ${FORMAT}\n---\n`,
  'devices/ct.md': '---\nkind: device\ntitle: Circuit Tracks\ndriver: circuit-tracks\n---\n',
  'packs/a.md': '---\nkind: bundle\ntitle: Pack A\nlayout: circuit-tracks/pack\nslots:\n  samples: ["[[s/kick]]"]\n---\n',
  's/kick.md': '---\nkind: recording\ntitle: Kick\nfile: kick.wav\n---\n',
});
const page = (n: string) => ({ type: 'page', page: lib.pages.get(n)! }) as const;
const ids = (list: readonly { id: string }[]) => list.map((a) => a.id);

describe('what the providers offer where', () => {
  it('gives each action an id of its own within its subject', () => {
    const all = PROVIDERS.flatMap((p) => (p.actions ?? []).map((a) => `${a.on}:${a.id}`));
    expect(new Set(all).size).toBe(all.length);
  });

  it("puts a library action in the heads of the views it names, the primary first, and the palette's own nowhere", () => {
    expect(ids(actionsHere({ type: 'view', view: 'recordings' }))).toEqual(['import', 'record']); // no measurable recording in an empty session
    expect(ids(actionsHere({ type: 'view', view: 'bundles' }))).toEqual(['compose', 'bundle']);
    expect(ids(actionsHere({ type: 'view', view: 'processors' }))).toEqual([]);
    expect(ids(actionsAnywhere({ type: 'view', view: 'processors' }))).toContain('theme');
  });

  it("offers a page's actions by what the page is", () => {
    const pack = ids(actionsHere(page('packs/a')));
    expect(pack[0]).toBe('compose');
    expect(pack).toContain('crate-all');
    expect(ids(actionsHere(page('s/kick')))).not.toContain('compose');
    expect(ids(actionsHere(page('devices/ct')))).toContain('device-log');
    expect(ids(actionsHere(page('devices/ct')))).not.toContain('bundle');
  });

  it('shows the sections for a subject, in order', () => {
    expect(ids(sectionsHere(page('s/kick')))).toEqual(['item', 'put', 'properties']);
    expect(ids(sectionsHere(page('devices/ct')))).toEqual(['item', 'properties']);
    expect(ids(sectionsHere({ type: 'view', view: 'recordings' }))).toEqual([]);
    expect(ids(sectionsHere({ type: 'view', view: 'devices' }))).toEqual(['midi', 'drivers']);
  });
});
