import { describe, expect, it } from 'vitest';
import { driverFor, driverOf } from '../devices';
import { writePage } from '../format/page';
import { readEntry, type DevicePage, type LibraryPage, type SetupPage } from '../format/library';
import { assign, type ParameterState } from '../devices/state';
import { loadWords, planLoads, setupFrontmatter } from './index';

const page = (name: string, text: string) => (readEntry(name, text) as { page: LibraryPage }).page;
const mixer = page('devices/l6max', '---\nkind: device\ntitle: L6max\ndriver: zoom-livetrak-l6max\nport: L6max Mixer Control Port\n---\n') as DevicePage;
const ct = page('devices/ct', '---\nkind: device\ntitle: CT\ndriver: circuit-tracks\nport: Circuit Tracks\n---\n') as DevicePage;
const keys = page('devices/keys', '---\nkind: device\ntitle: keys\ndriver: nothing-known\n---\n') as DevicePage;
const podcast = page(
  'processors/podcast',
  '---\nkind: processor\ntitle: Podcast\nengine: livetrak-l6max\nstream: audio\nparameters:\n  level-1: 100\n  eq-hi-2: 90\n  usb-audio-mode: 1\n  nonsense: 3\n---\n',
);
const pad = page(
  'instruments/circuit-tracks/warm-pad',
  '---\nkind: instrument\ntitle: Warm pad\nengine: circuit\nformat: syx\nhash: sha256:0000000000000000000000000000000000000000000000000000000000000000\nattachment: warm-pad.syx\n---\n',
);
const pages = new Map([mixer, ct, keys, podcast, pad].map((p) => [p.name, p]));
const parameters = driverOf('zoom-livetrak-l6max')!.parameters!;
const plan = (s: Pick<SetupPage, 'loads'>, state?: ParameterState) =>
  planLoads(
    s,
    (n) => pages.get(n),
    driverFor,
    (d) => (d === 'devices/l6max' ? state : undefined),
    () => ({ mixer: 3 }),
  );

describe('what a setup’s devices load (decision 074)', () => {
  it('is a list on its page, each a device and its slot or preset, an entry it can’t read passed by', () => {
    const loads = [{ device: 'devices/l6max', slot: 1, preset: 'processors/podcast' }];
    const text = writePage({ frontmatter: setupFrontmatter('Show', '2026-12-07T12:00:00Z', { devices: ['devices/l6max'], routes: [], loads }), body: '' });
    expect(text).toContain('loads:\n  - device: "[[devices/l6max]]"\n    slot: 1\n    preset: "[[processors/podcast]]"');
    expect((page('setups/show', text) as SetupPage).loads).toEqual(loads);
    const odd = page(
      'setups/odd',
      '---\nkind: setup\nloads:\n  - device: "[[devices/l6max]]"\n  - nothing\n  - device: "[[devices/l6max]]"\n    slot: -1\n    preset: "[[processors/podcast]]"\n---\n',
    ) as SetupPage;
    expect(odd.loads).toEqual([{ device: 'devices/l6max', preset: 'processors/podcast' }]);
  });

  it('plans a preset as a diff: what changes, what is the same, the way back, the unknown and what only a menu sets', () => {
    const state = assign({ values: {} }, parameters, { 'level-1': 100, 'eq-hi-2': 40 }, 'heard', 't');
    const [p] = plan({ loads: [{ device: 'devices/l6max', preset: 'processors/podcast' }] }, state);
    expect(p!.problems).toEqual([]);
    expect(p!.same).toEqual(['level-1']);
    expect(p!.changes.map((c) => c.parameter.id).sort()).toEqual(['eq-hi-2', 'usb-audio-mode']);
    expect(p!.messages).toEqual([[0xb2, 2, 90]]);
    expect(p!.back).toEqual({ 'eq-hi-2': 40 });
    expect(p!.unknown).toEqual(['usb-audio-mode']);
    expect(p!.unsendable).toEqual(['usb-audio-mode']);
    expect(loadWords(p!, 'L6max')).toBe('L6max sets 2 parameters (1 never known here, so Undo can’t set it back; 1 only its menu sets, to set on it by hand).');
  });

  it('recalls a slot first: everything MIDI reaches then unknown, every value known before its way back', () => {
    const state = assign({ values: {} }, parameters, { 'level-1': 100, 'usb-audio-mode': 0 }, 'heard', 't');
    const [p] = plan({ loads: [{ device: 'devices/l6max', slot: 1, preset: 'processors/podcast' }] }, state);
    expect(p!.slot?.words).toBe('SCENE B');
    expect(p!.messages).toEqual([
      [0xc2, 1],
      [0xb2, 2, 90],
      [0xb2, 81, 100],
    ]);
    expect(p!.same).toEqual([]);
    expect(p!.back['level-1']).toBe(100);
    // the menu isn't recalled: still known, its way back its own
    expect(p!.back['usb-audio-mode']).toBe(0);
    expect(p!.unknown).toEqual(['eq-hi-2']);
  });

  it('says what stops a load', () => {
    const plans = plan({
      loads: [
        { device: 'devices/keys', slot: 0 },
        { device: 'devices/gone', preset: 'processors/podcast' },
        { device: 'devices/l6max', preset: 'processors/missing' },
      ],
    });
    expect(plans.map((p) => p.problems)).toEqual([
      ['keys’s driver declares no parameters to load'],
      ['devices/gone isn’t a device page'],
      ['processors/missing isn’t in the library'],
    ]);
  });

  it('recalls a set on the part it names, where the device has one on each of several (the Circuit Tracks’ synths)', () => {
    const ctPlan = (loads: SetupPage['loads']) =>
      planLoads(
        { loads },
        (n) => pages.get(n),
        driverFor,
        () => undefined,
        () => ({ synth1: 1, synth2: 2, drums: 10 }),
      );
    const [two] = ctPlan([{ device: 'devices/ct', part: 'synth2', slot: 4 }]);
    expect(two!.problems).toEqual([]);
    expect(two!.slot?.words).toBe('Synth 2 patch 5');
    expect(two!.messages).toEqual([[0xc1, 4]]);
    expect(ctPlan([{ device: 'devices/ct', slot: 4 }])[0]!.problems).toEqual(['CT recalls a set on each of its parts: say which (synth1, synth2, project)']);
    expect(ctPlan([{ device: 'devices/ct', part: 'drums', slot: 4 }])[0]!.problems).toEqual(['CT recalls no set on drums (its parts that do: synth1, synth2, project)']);
    const text = writePage({
      frontmatter: setupFrontmatter('Jam', '2026-12-07T12:00:00Z', { devices: ['devices/ct'], routes: [], loads: [{ device: 'devices/ct', part: 'synth2', slot: 4 }] }),
      body: '',
    });
    expect((page('setups/jam', text) as SetupPage).loads).toEqual([{ device: 'devices/ct', part: 'synth2', slot: 4 }]);
  });

  it('loads a patch page whole into the synth it names, after any recall, nothing of it sent as messages (cell-universe#93)', () => {
    const ctPlan = (loads: SetupPage['loads']) =>
      planLoads(
        { loads },
        (n) => pages.get(n),
        driverFor,
        () => undefined,
        () => ({ synth1: 1, synth2: 2, drums: 10 }),
      );
    const [p] = ctPlan([{ device: 'devices/ct', part: 'synth2', slot: 4, preset: 'instruments/circuit-tracks/warm-pad' }]);
    expect(p!.problems).toEqual([]);
    expect(p!.whole).toMatchObject({ preset: 'instruments/circuit-tracks/warm-pad', part: 'synth2', label: 'Synth 2' });
    expect(p!.messages).toEqual([[0xc1, 4]]);
    expect(loadWords(p!, 'CT')).toMatch(/^CT recalls Synth 2 patch 5, then loads Warm pad whole into Synth 2 \(the whole patch by Replace Current Patch/);
    expect(ctPlan([{ device: 'devices/ct', preset: 'instruments/circuit-tracks/warm-pad' }])[0]!.problems).toEqual([
      'Warm pad loads whole into one of CT’s Synth 1 or Synth 2: say which',
    ]);
    // the L6max takes no patch page whole: its parameters are all it has
    expect(plan({ loads: [{ device: 'devices/l6max', preset: 'instruments/circuit-tracks/warm-pad' }] })[0]!.problems).toEqual(['Warm pad sets none of L6max’s parameters']);
  });
});
