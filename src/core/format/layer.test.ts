import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER, LIVETRAK_L6MAX_DRIVER } from '../devices';
import { relinked } from '../library/organize';
import { presetFor, planLoad } from '../setups/loads';
import { isDevicePreset, isMixerPreset, presetDevice, presetDriver } from '../setups/presets';
import { UNKNOWN_STATE, channelsFor, L6MAX_MIX } from '../index';
import { givenBy, presetsAsLayers, setOf, setYaml, valueAddress, valueAddressOf } from './layer';
import { linksOf, readEntry, readLibrary, type DevicePage, type LayerPage, type LibraryPage } from './library';
import { writePage } from './page';
import { readYaml, writeYaml, yamlValue } from './yaml';

const read = (name: string, text: string): LibraryPage => {
  const r = readEntry(name, text);
  if ('problems' in r) throw new Error(JSON.stringify(r.problems));
  return r.page;
};
const device = (name: string, driver: string) => `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n---\n`;
const MACRO = 'synth1.macro1.position';

describe('a layer’s page (decision 210)', () => {
  it('sets a value at an address: a page, and the place in it with its own dots', () => {
    expect(valueAddress('devices/circuit', MACRO)).toBe(`[[devices/circuit]].${MACRO}`);
    expect(valueAddressOf(`[[devices/circuit]].${MACRO}`)).toEqual({ page: 'devices/circuit', at: MACRO });
    for (const no of ['devices/circuit.level', '[[devices/circuit]]', '[[devices/circuit]].', '[[devices/a#b]].level', '']) expect(valueAddressOf(no)).toBeUndefined();
  });

  it('writes and reads its values unchanged, a line each, the address quoted', () => {
    const set = [
      { page: 'devices/l6max', at: 'level-1', value: 96 },
      { page: 'scores/live', at: 'parts.bass.on', value: false },
    ];
    const text = writePage({ frontmatter: { kind: 'layer', title: 'Quiet', set: setYaml(set) }, body: '' });
    expect(text).toContain('set:\n  "[[devices/l6max]].level-1": 96\n  "[[scores/live]].parts.bass.on": false\n');
    const page = read('layers/quiet', text) as LayerPage;
    expect(page.set).toEqual(set);
    expect(linksOf(page)).toEqual([
      { key: 'set', page: 'devices/l6max' },
      { key: 'set', page: 'scores/live' },
    ]);
  });

  it('says which key is no address, and is not read before version 15', () => {
    const text = `---\nkind: layer\nset:\n  level-1: 96\n---\n`;
    expect(readEntry('a', text)).toMatchObject({ problems: [{ line: 3, message: expect.stringContaining('"level-1"') }] });
    expect(readEntry('a', '---\nkind: layer\nset: loud\n---\n')).toMatchObject({ problems: [{ line: 3 }] });
    expect(readEntry('a', '---\nkind: layer\n---\n', 'cell-universe/14')).toMatchObject({ problems: [{ message: expect.stringContaining('upgrade it first') }] });
    expect(setOf(undefined)).toEqual({ set: [], unread: [] });
  });

  it('follows a page that is moved, and says one that is gone', () => {
    const text = `---\nkind: layer\nset:\n  "[[devices/a]].level-1": 96\n  "[[devices/b]].level-1": 3\n---\n`;
    expect(relinked(text, 'devices/a', 'devices/mixer')).toContain('"[[devices/mixer]].level-1": 96\n  "[[devices/b]].level-1": 3');
    const lib = readLibrary({ 'universe.md': '---\nformat: cell-universe/15\n---\n', 'quiet.md': text, 'devices/a.md': device('A', LIVETRAK_L6MAX_DRIVER.id) });
    expect(lib.problems).toEqual([{ page: 'quiet', line: 3, message: '`set` names devices/b, which is no page of the library' }]);
  });
});

describe('the subset’s one quoted key', () => {
  const back = (text: string) => {
    const r = readYaml(text);
    return 'problems' in r ? r.problems[0]!.message : yamlValue(r.node);
  };
  it('is an address, in either quote, in a map or on a dash', () => {
    expect(back(`"[[a]].b": 1\n'[[a]].c': [x, y]\n`)).toEqual({ '[[a]].b': 1, '[[a]].c': ['x', 'y'] });
    const v = { list: [{ '[[a: b]].c': { d: 1 }, e: 2 }, '[[a]]'] };
    expect(back(writeYaml(v))).toEqual(v);
  });
  it('is refused as before otherwise', () => {
    expect(back(`"a": 1\n`)).toContain('a quoted key');
    expect(back(`"[[a]].b" 1\n`)).toContain('no key');
    expect(back(`"[[a]].b": 1\n"[[a]].b": 2\n`)).toContain('given twice');
    expect(() => writeYaml({ '"x': 1 })).toThrow();
  });
});

describe('device presets as layers', () => {
  const old = `---\nkind: processor\ntitle: Wide\ntags: [device-preset, ${CIRCUIT_TRACKS_DRIVER.id}]\nengine: ${CIRCUIT_TRACKS_DRIVER.id}\nstream: audio\nsource: "[[devices/circuit]]"\nparameters:\n  ${MACRO}: 90\n---\nAs [[devices/circuit]] was.\n`;
  const mixer = `---\nkind: processor\ntitle: Podcast\ntags: [mixer-preset]\nengine: livetrak-l6max\nstream: audio\nparameters:\n  level-1: 100\n---\n`;
  const texts = {
    'universe.md': '---\nformat: cell-universe/15\n---\n',
    'devices/circuit.md': device('Circuit', CIRCUIT_TRACKS_DRIVER.id),
    'devices/l6max.md': device('L6max', LIVETRAK_L6MAX_DRIVER.id),
    'processors/presets/wide.md': old,
    'processors/podcast.md': mixer,
    'processors/arp.md': '---\nkind: processor\nengine: arpeggiator\nstream: events\nparameters:\n  rate: 4\n---\n',
  };
  const after = { ...texts, ...Object.fromEntries(presetsAsLayers(texts).map((f) => [f.path, f.data])) };
  const lib = readLibrary(after);
  const pageOf = (n: string) => lib.pages.get(n);
  const wide = pageOf('processors/presets/wide')!;
  const podcast = pageOf('processors/podcast')!;

  it('are written with their values on their device, the rest of the page kept', () => {
    expect(lib.problems).toEqual([]);
    expect(Object.keys(after).filter((k) => after[k as keyof typeof after] !== texts[k as keyof typeof texts])).toEqual(['processors/presets/wide.md', 'processors/podcast.md']);
    expect(after['processors/presets/wide.md']).toBe(
      `---\nkind: layer\ntitle: Wide\ntags: [device-preset, ${CIRCUIT_TRACKS_DRIVER.id}]\nset:\n  "[[devices/circuit]].${MACRO}": 90\n---\nAs [[devices/circuit]] was.\n`,
    );
    // (it named no device: the library's one of its driver)
    expect(podcast).toMatchObject({ kind: 'layer', tags: ['mixer-preset', LIVETRAK_L6MAX_DRIVER.id], set: [{ page: 'devices/l6max', at: 'level-1', value: 100 }] });
    // once is enough
    expect(presetsAsLayers(after)).toEqual([]);
  });

  it('stay as they are where their device can’t be told', () => {
    expect(presetsAsLayers({ 'a.md': mixer })).toEqual([]);
    expect(presetsAsLayers({ 'a.md': mixer, 'b.md': texts['devices/l6max.md'], 'c.md': texts['devices/l6max.md'] })).toEqual([]);
  });

  it('are presets of their driver, the same values and the same messages as before', () => {
    expect(isDevicePreset(wide, CIRCUIT_TRACKS_DRIVER.id, pageOf)).toBe(true);
    expect(isDevicePreset(wide, LIVETRAK_L6MAX_DRIVER.id, pageOf)).toBe(false);
    expect([presetDevice(wide), presetDriver(wide, pageOf)]).toEqual(['devices/circuit', CIRCUIT_TRACKS_DRIVER.id]);
    // its device's page gone, its tags say the driver
    expect(presetDriver(wide, () => undefined)).toBe(CIRCUIT_TRACKS_DRIVER.id);
    expect([isMixerPreset(podcast), isMixerPreset(wide), isDevicePreset(podcast)]).toEqual([true, false, false]);
    expect(L6MAX_MIX.presetValues(givenBy(podcast.meta))).toEqual({ 'level-1': 100 });
    const plan = (page: LibraryPage) =>
      planLoad(
        { device: 'devices/circuit', part: 'synth1', preset: page.name },
        pageOf('devices/circuit') as DevicePage,
        CIRCUIT_TRACKS_DRIVER,
        UNKNOWN_STATE,
        channelsFor(CIRCUIT_TRACKS_DRIVER),
        () => page,
      );
    expect(plan(wide)).toEqual(plan(read(wide.name, old)));
    expect(plan(wide).messages).toEqual([[0xb0, 80, 90]]);
  });

  it('give another device of the same model what they set, a layer that is no preset only its own', () => {
    const ps = CIRCUIT_TRACKS_DRIVER.parameters ?? [];
    expect(presetFor(wide, ps, 'devices/circuit')).toEqual({ [MACRO]: 90 });
    expect(presetFor(wide, ps, 'devices/circuit-2')).toEqual({ [MACRO]: 90 });
    const both = read('l', `---\nkind: layer\nset:\n  "[[devices/a]].${MACRO}": 1\n  "[[devices/b]].${MACRO}": 2\n---\n`);
    expect([presetFor(both, ps, 'devices/a'), presetFor(both, ps, 'devices/b'), presetFor(both, ps, 'devices/c'), presetFor(both, ps)]).toEqual([
      { [MACRO]: 1 },
      { [MACRO]: 2 },
      {},
      {},
    ]);
  });
});
