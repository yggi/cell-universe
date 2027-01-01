import { describe, expect, it } from 'vitest';
import { DRIVERS, FIFTH_DRIVER, FIFTH_MANIFEST, FORMAT, parseQuery, readEntry, readLibrary, runQuery, toolsOf, type LibraryPage } from '../../core';
import { remotes } from '../remotes.svelte';
import {
  areaIn,
  layoutOf,
  actionsAnywhere,
  actionsHere,
  activitiesHere,
  blocksHere,
  glanceOf,
  sidesHere,
  tiersHere,
  movedTier,
  addressOf,
  shownAt,
  subPagesHere,
  columnsFor,
  holdingScreens,
  screenOf,
  takeFor,
  takesHere,
  FIELDS,
  PROVIDERS,
  sectionsHere,
  playableOf,
} from './index';
import { hrefOf, VIEWS } from '../route.svelte';

const lib = readLibrary({
  'universe.md': `---\nformat: ${FORMAT}\n---\n`,
  'devices/ct.md': '---\nkind: device\ntitle: Circuit Tracks\ndriver: circuit-tracks\n---\n',
  'packs/a.md': '---\nkind: bundle\ntitle: Pack A\nlayout: circuit-tracks/pack\nslots:\n  samples: ["[[s/kick]]"]\n---\n',
  's/kick.md': '---\nkind: recording\ntitle: Kick\nfile: kick.wav\n---\n',
  'repositories/studio.md': '---\nkind: repository\ntitle: Studio\nadapter: folder\naddress: Studio\nmode: sync\naccess: write\n---\n',
  'cells/hum.md': '---\ntitle: hum\n---\n\n```cells\n&a loop=A3\n```\n',
  'cells/low.md': '---\nid: low\n---\n\n```cells\n&low saw\n```\n',
  'instruments/wobble.md': '---\nkind: instrument\ntitle: Wobble\nengine: circuit\nformat: syx\nattachment: wobble.syx\nhash: sha256:' + '0'.repeat(64) + '\n---\n',
  'cells/bass.md': '---\nid: bass\nkind: instrument\nengine: cells\ntags: [bass]\n---\n\n```cells\n&bass from (&cutoff)\n&bass s=saw lpf=60..3000 * &cutoff\n&cutoff .4\n```\n',
});
const page = (n: string) => ({ type: 'page', page: lib.pages.get(n)! }) as const;
const ids = (list: readonly { id: string }[]) => list.map((a) => a.id);

describe('what the providers offer where', () => {
  it('gives each action an id of its own within its subject', () => {
    const all = PROVIDERS.flatMap((p) => (p.actions ?? []).map((a) => `${a.on}:${a.id}`));
    expect(new Set(all).size).toBe(all.length);
  });

  it("puts a library action in the heads of the views it names, the primary first, and the palette's own nowhere", () => {
    expect(ids(actionsHere({ type: 'view', view: 'recordings' }))).toEqual(['import', 'record', 'edit-view', 'save-view', 'add-seed']); // no measurable recording in an empty session
    expect(ids(actionsHere({ type: 'view', view: 'bundles' }))).toEqual(['compose', 'bundle', 'edit-view', 'save-view']);
    expect(ids(actionsHere({ type: 'view', view: 'processors' }))).toEqual(['edit-view', 'save-view', 'add-seed']);
    expect(ids(actionsHere({ type: 'view', view: 'tags' }))).toEqual([]);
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
    expect(ids(sectionsHere(page('s/kick')))).toEqual(['item', 'put', 'properties', 'history']);
    expect(ids(sectionsHere(page('devices/ct')))).toEqual(['item', 'properties', 'history']);
    expect(ids(sectionsHere({ type: 'view', view: 'overview' }))).toEqual(['history', 'storage']);
    expect(ids(sectionsHere({ type: 'view', view: 'recordings' }))).toEqual(['about-kind']);
    expect(ids(sectionsHere({ type: 'view', view: 'devices' }))).toEqual(['midi', 'audio-output', 'drivers']);
    expect(ids(sectionsHere({ type: 'view', view: 'record' }))).toContain('audio-output');
  });

  it("gives a kind's table its columns in order, and a query's select its own", () => {
    expect(ids(columnsFor(['recording']))).toEqual(['length', 'rate', 'ch', 'bits', 'folder', 'tags']);
    expect(ids(columnsFor(['data', 'prose']))).toEqual(['kind', 'format', 'folder', 'tags']);
    expect(ids(columnsFor(['crate']))).toEqual(['members', 'tags', 'added']);
    expect(ids(columnsFor([], ['title', 'held', 'layout', 'whatever']))).toEqual(['held', 'layout', 'whatever']);
  });

  it("lets a query name a column's field", () => {
    const q = parseQuery('bundles where held > 0');
    if ('problem' in q) throw new Error(q.problem);
    expect(runQuery(lib.pages.values(), q, FIELDS).map((p) => p.name)).toEqual(['packs/a']);
  });

  it('offers ticked pages their own actions, taking out only where a crate holds them', () => {
    const pages = [lib.pages.get('s/kick')!];
    expect(ids(actionsHere({ type: 'pages', pages }))).toEqual(['crate', 'bundle', 'tag', 'delete']);
    const crate = readLibrary({
      'universe.md': `---\nformat: ${FORMAT}\n---\n`,
      'c.md': '---\nkind: crate\ntitle: C\nmembers: ["[[s/kick]]"]\n---\n',
    }).pages.get('c')!;
    expect(ids(actionsHere({ type: 'pages', pages, in: crate }))[0]).toBe('take-out');
    // a WAV recording among them, a pack composed of them offered beside the rest
    const wav = readLibrary(
      {
        'universe.md': `---\nformat: ${FORMAT}\n---\n`,
        's/snare.md': '---\nkind: recording\ntitle: Snare\nattachment: snare.wav\nhash: sha256:0000000000000000000000000000000000000000000000000000000000000000\n---\n',
      },
      ['s/snare.wav'],
    ).pages.get('s/snare')!;
    expect(ids(actionsHere({ type: 'pages', pages: [...pages, wav] }))).toEqual(['crate', 'bundle', 'compose', 'tag', 'delete']);
  });

  it("draws a page's body from its blocks, a driver's standing in for the generic, a card only the compact", () => {
    expect(ids(blocksHere(page('devices/ct')))).toEqual([
      'voices',
      // (its inside and its keys on its Play page, decision 214, not its own)
      'play',
      'driver',
      'firmware',
      'menus',
      'samples',
      'probe',
      'sequences',
      'history',
      'controls',
      'engines',
      'templates',
      'ct-synths',
      'samples-held',
      'ct-patches',
      'documents',
      'sample-routes',
      'programs',
      'ct-editor',
      'drums',
      'run',
    ]);
    // at a glance (decision 158): the driver's synths and its samples in the slots' place, then its setups
    expect(glanceOf(page('devices/ct')).map((c) => c.label)).toEqual(['Synth 1 · ch 1', 'Synth 2 · ch 2', 'Samples', 'Used in']);
    expect(ids(blocksHere(page('packs/a')))).toEqual(['bundle']);
    expect(ids(blocksHere(page('s/kick')))).toEqual([]); // no wav named: nothing to draw
    expect(ids(blocksHere(page('cells/hum')))).toEqual(['piece', 'cells-page']);
    expect(ids(blocksHere(page('repositories/studio')))).toEqual(['repository']); // cells reads it, in place of the line that named it
  });

  it('gives a device its sides, and what is done with it by group, each a page or an action (decision 091)', () => {
    const ct = page('devices/ct');
    expect(sidesHere(ct)).toEqual(['on', 'for', 'do']);
    expect(activitiesHere(ct).map((a) => [a.group, a.id, a.block ? 'page' : 'action'])).toEqual([
      ['control', 'play', 'page'],
      ['control', 'programs', 'page'],
      ['control', 'run', 'page'],
      ['edit', 'voices', 'page'],
      ['edit', 'samples', 'page'],
      ['edit', 'sequences', 'page'],
      ['edit', 'controls', 'page'],
      ['edit', 'templates', 'page'],
      ['edit', 'ct-editor', 'page'],
      ['edit', 'ct-new-patch-for', 'action'],
      ['edit', 'ct-compose-for', 'action'],
      ['manage', 'driver', 'page'],
      ['manage', 'firmware', 'page'],
      ['manage', 'menus', 'page'],
      ['manage', 'probe', 'page'],
      ['manage', 'history', 'page'],
      ['manage', 'engines', 'page'],
      ['manage', 'device-log', 'action'],
    ]);
    expect(sidesHere(page('packs/a'))).toEqual([]);
    expect(hrefOf('devices', 'devices/ct', 'do/ct-editor')).toBe('#/devices/devices/ct/~do/ct-editor');
    expect(hrefOf('devices', 'devices/ct')).toBe('#/devices/devices/ct');
  });

  it("gives a device its tiers, each thing's roles, and every earlier address moved where it went (decisions 130, 134 and 147)", () => {
    const ct = page('devices/ct');
    expect(tiersHere(ct)).toEqual(['control', 'edit', 'manage']);
    expect(activitiesHere(ct).find((a) => a.id === 'ct-new-patch-for')?.roles).toEqual(['synthesizer']);
    const moved = Object.fromEntries(
      [
        ...['do', 'control', 'control/play', 'control/remote/voices', 'control/keys', 'control/play/mixer', 'control/run', 'control/sequence', 'control/ct-patches'],
        ...['on', 'for', 'edit', 'edit/general', 'edit/voices', 'edit/samples', 'edit/ct-editor', 'edit/voices/voices', 'edit/voices/ct-editor'],
        ...['do/controls', 'control/controls', 'edit/controls', 'edit/midi/controls', 'edit/midi/templates', 'edit/controls/templates'],
        ...['edit/midi', 'edit/audio', 'edit/names', 'edit/menus', 'do/firmware', 'manage/firmware', 'manage/driver', 'manage', 'on/history'],
      ].map((t) => [t, movedTier(ct, t)]),
    );
    expect(moved).toEqual({
      // its inside is Play itself, a place of it kept (decisions 214 and 215); what starts it beside it, what it plays Edit's
      do: 'control',
      control: 'control',
      'control/play': 'control',
      'control/remote/voices': 'control',
      'control/keys': 'control',
      'control/play/mixer': 'control/play/mixer',
      'control/run': 'control/run',
      'control/sequence': 'edit/sequences',
      'control/ct-patches': 'edit/voices',
      // Edit opens its first page, each with its sections, the first at the page's own address
      on: 'edit/voices',
      for: 'edit/voices',
      edit: 'edit/voices',
      'edit/general': 'edit/voices',
      'edit/voices': 'edit/voices',
      'edit/samples': 'edit/voices/samples',
      'edit/ct-editor': 'edit/voices/ct-editor',
      'edit/voices/voices': 'edit/voices',
      'edit/voices/ct-editor': 'edit/voices/ct-editor',
      'do/controls': 'edit/controls',
      'control/controls': 'edit/controls',
      'edit/controls': 'edit/controls',
      'edit/midi/controls': 'edit/controls',
      'edit/midi/templates': 'edit/controls/templates',
      'edit/controls/templates': 'edit/controls/templates',
      // its cables are its own page's
      'edit/midi': null,
      'edit/audio': null,
      'edit/names': 'manage',
      'edit/menus': 'manage/menus',
      'do/firmware': 'manage/firmware',
      'manage/firmware': 'manage/firmware',
      'manage/driver': 'manage',
      manage: 'manage',
      'on/history': 'manage/history',
    });
    expect(tiersHere(page('packs/a'))).toEqual([]);
  });

  it('gives its tabs, its tree and its table one list of sub-pages, each with its sections (decision 215)', () => {
    const ct = page('devices/ct');
    const pages = (t: 'control' | 'edit' | 'manage') => subPagesHere(ct, t).map((p) => [p.at, p.label, p.sections.map((x) => x.id)]);
    expect(pages('edit')).toEqual([
      ['edit/voices', 'Voices', ['voices', 'samples', 'ct-editor']],
      ['edit/sequences', 'Sequences', ['sequences']],
      ['edit/controls', 'Controls', ['controls', 'templates']],
    ]);
    expect(pages('control')[0]).toEqual(['control', 'Play', ['play']]);
    expect(pages('manage')[0]).toEqual(['manage', 'Device', ['driver']]);
    // every one of them at an address that shows it
    for (const t of ['control', 'edit', 'manage'] as const)
      for (const p of subPagesHere(ct, t)) for (const x of p.sections) expect(shownAt(ct, addressOf(ct, x))).toMatchObject({ page: { id: p.id }, section: { id: x.id } });
  });

  it('offers a repository its removal, and nothing a repository can’t be', () => {
    expect(ids(actionsHere(page('repositories/studio')))).toContain('remove-repository');
    expect(ids(actionsHere(page('packs/a')))).not.toContain('remove-repository');
  });

  it('offers a recording as each driver hears it', () => {
    const wav = readLibrary({ 'universe.md': `---\nformat: ${FORMAT}\n---\n`, 'k.md': '---\nkind: recording\ntitle: K\nfile: k.wav\nformat: wav\n---\n' }).pages.get('k')!;
    expect(ids(actionsHere({ type: 'page', page: wav }))).toEqual(expect.arrayContaining(['hear-circuit-tracks', 'hear-ep-133', 'save-for-ep-133']));
  });

  it('lets a crate, an editable bundle and a tag take dropped pages, and nothing take itself', () => {
    const kick = lib.pages.get('s/kick')!;
    expect(takeFor(page('packs/a'), [kick])?.id).toBe('bundle');
    expect(takeFor(page('packs/a'), [lib.pages.get('packs/a')!])).toBeUndefined();
    expect(takeFor({ type: 'tag', tag: 'drums' }, [kick])?.id).toBe('tag');
    expect(takesHere(page('s/kick'))).toEqual([]);
    expect(takesHere(page('devices/ct'))).toEqual([]);
  });

  it("offers a cells page cells' own actions: a piece heard and rendered, a fragment also its neighbours", () => {
    expect(ids(actionsHere(page('cells/hum')))).toEqual(expect.arrayContaining(['cells-hear', 'cells-render']));
    expect(ids(actionsHere(page('cells/hum')))).not.toContain('cells-near');
    expect(ids(actionsHere(page('cells/low')))).toEqual(expect.arrayContaining(['cells-hear', 'cells-render', 'cells-near']));
    expect(ids(actionsHere(page('s/kick')))).not.toContain('cells-hear');
  });

  it('plays a Circuit Tracks patch from its page: on this computer, or on the device, MIDI asked for first and no keys until it is loaded (decisions 123 and 226)', () => {
    expect(ids(blocksHere(page('instruments/wobble')))).toContain('play');
    expect(ids(blocksHere(page('s/kick')))).not.toContain('play');
    const p = playableOf(lib.pages.get('instruments/wobble')!)!;
    // (with none plugged in, this computer plays it, decision 226)
    expect(p.choices?.value).toBe('here');
    expect(p).toMatchObject({ lines: [{ verdict: 'clear' }], voice: { id: 'instruments/wobble', kind: 'cells', engine: 'circuit' }, keys: { low: 48, high: 72 } });
    p.choices!.choose('device');
    const there = playableOf(lib.pages.get('instruments/wobble')!)!;
    expect(there.lines.map((l) => l.fixes?.map((f) => f.id))).toEqual([['connect-midi']]);
    expect(there.keys).toBeUndefined();
    expect(there.voice).toBeUndefined();
    p.choices!.choose('here');
    const here = ids(actionsHere(page('instruments/wobble')));
    expect(here).toContain('ct-use-in-setup');
    expect(here).toEqual(expect.arrayContaining(['instrument-hear', 'use-in-performance', 'cells-samples']));
    expect(ids(blocksHere(page('instruments/wobble')))).not.toContain('ct-patch-audition');
  });

  it('plays an instrument of cells from its page: its keys auto-play on it, its knobs on its front panel, above its folded text (decisions 122, 125, 190)', () => {
    const here = ids(actionsHere(page('cells/bass')));
    expect(here).toEqual(expect.arrayContaining(['instrument-hear', 'use-in-performance']));
    expect(here).not.toContain('cells-hear');
    // (its knobs on the play panel's front panel, not a block of their own, decision 190)
    expect(ids(blocksHere(page('cells/bass')))).toEqual(['play', 'cells-page']);
    expect(playableOf(lib.pages.get('cells/bass')!)).toMatchObject({ lines: [], voice: { id: 'cells/bass', kind: 'cells' }, keys: { low: 36, high: 60 } });
    expect(ids(actionsHere(page('cells/low')))).not.toContain('instrument-hear');
  });

  it('draws every view by a screen of its own, and lists cells pages under the Cells head', () => {
    for (const v of VIEWS) expect(screenOf(v.id), v.id).toBeDefined();
    expect(screenOf('import')).toMatchObject({ early: true, owns: true });
    expect(screenOf('nowhere')).toBeUndefined();
    const holds = holdingScreens();
    expect(holds.map((s) => s.view)).toEqual(['cells']);
    expect(holds[0]!.holds!(lib.pages.get('cells/hum')!)).toBe(true);
    expect(holds[0]!.holds!(lib.pages.get('s/kick')!)).toBe(false);
  });
});

describe('a remote repository’s pages (decision 040)', () => {
  const read = (name: string, text: string) => ({ page: (readEntry(name, text) as { page: LibraryPage }).page, text, made: !text.includes('```cells') });
  const frag = read('repositories/cells/fragments/bass/root', '---\nid: root\n---\n\n```cells\n&bassline 0\n```\n');
  const crate = read('repositories/cells/fragments/bass', '---\nkind: crate\ntitle: bass\nmembers: ["[[repositories/cells/fragments/bass/root]]"]\n---\n');
  remotes.pages = new Map([frag, crate].map((p) => [p.page.name, p]));
  const at = (p: { page: LibraryPage }) => ({ type: 'page', page: p.page }) as const;

  it('offers only what changes nothing in them, and Make it mine on a page of cells’ own', () => {
    expect(ids(actionsHere(at(frag)))).toEqual(['cells-hear', 'make-mine', 'cells-render', 'cells-near']); // hearing, rendering and its neighbours change nothing in it (decision 042)
    expect(ids(actionsHere(at(crate)))).toEqual([]);
    expect(ids(actionsHere(page('cells/hum')))).not.toContain('make-mine');
  });

  it('shows where they are from in place of the sections that edit, and a crate’s members read-only', () => {
    expect(ids(sectionsHere(at(frag)))).toEqual(['remote']);
    expect(ids(blocksHere(at(crate)))).toEqual(['remote-crate']);
    expect(ids(blocksHere(at(frag)))).toContain('cells-page');
  });
});

describe('a layout’s areas (decision 138)', () => {
  it('reads a home written before the rename: its `mimic` the setup’s area', () => {
    const room = layoutOf('control-room')!;
    expect(room.areas.join(' ')).not.toContain('mimic');
    expect([areaIn(room, 'mimic'), areaIn(room, 'setup'), areaIn(room, 'journal'), areaIn(room, undefined)]).toEqual(['setup', 'setup', 'journal', '']);
  });
});

describe('a driver’s tools and their views (decision 146)', () => {
  const blocks = PROVIDERS.flatMap((p) => p.blocks ?? []);
  // a tool the kept manifest is too old to give is its learned driver's (decision 172): fifth's card, until a release's is kept
  const gives = JSON.stringify({ ...FIFTH_MANIFEST, files: { folders: ['/sets'], largest: 1 } });
  const declared = new Set([...DRIVERS, FIFTH_DRIVER.learn!(gives)!].flatMap((d) => toolsOf(d).map((t) => t.id)));

  it('every tool a driver declares has a view, and every view of a tool names one declared', () => {
    const viewed = new Set(blocks.flatMap((b) => (b.tool ? [b.tool] : [])));
    expect([...declared].filter((t) => !viewed.has(t))).toEqual([]);
    expect([...viewed].filter((t) => !declared.has(t))).toEqual([]);
  });

  it('a view of a tool is a Do page in the tool’s group, by its words, only where its driver has it', () => {
    const ct = lib.pages.get('devices/ct')!;
    const editor = activitiesHere({ type: 'page', page: ct }).find((a) => a.tool === 'patch-editor');
    // offline, with nothing heard yet, the patch editor stands with its synths' cards as last read
    expect(editor).toMatchObject({ id: 'ct-editor', group: 'edit', label: 'Patch editor' });
    expect(activitiesHere({ type: 'page', page: ct }).some((a) => a.id === 'ct-patches')).toBe(false);
    // the remote needs the device there
    expect(activitiesHere({ type: 'page', page: ct }).some((a) => a.tool === 'remote')).toBe(false);
  });
});
