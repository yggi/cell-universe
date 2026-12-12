import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER, channelsFor, planLoad, readEntry, writePage, type DevicePage, type LibraryPage, type ParameterState } from '../index';
import { devicePresetFrontmatter, freeTitle, isDevicePreset, presetFor, presetOfState, recalledWords } from './index';

const parameters = CIRCUIT_TRACKS_DRIVER.parameters!;
const at = '2026-12-12T00:00:00Z';
const state: ParameterState = {
  values: {
    'synth1.patch': { value: 4, how: 'sent', at },
    'synth1.macro1.position': { value: 90, how: 'heard', at },
    'synth1.macro2.position': { value: 10, how: 'assumed', at },
    'synth2.macro1.position': { value: 33, how: 'sent', at },
  },
};

describe('a device’s knobs kept as a preset (decision 145)', () => {
  it('keeps what is known of the parts chosen, never what is assumed, nor the program the part recalls', () => {
    expect(presetOfState(state, parameters, ['synth1'])).toEqual({ 'synth1.macro1.position': 90 });
    expect(presetOfState(state, parameters)).toEqual({ 'synth1.macro1.position': 90, 'synth2.macro1.position': 33 });
    expect(recalledWords(state, parameters, ['synth1'])).toEqual(['Synth 1 patch 5']);
  });

  it('is a page a setup loads after the program its slot recalls', () => {
    const fm = devicePresetFrontmatter({
      title: 'Wide',
      added: at,
      driver: CIRCUIT_TRACKS_DRIVER.id,
      device: 'devices/circuit',
      values: presetOfState(state, parameters, ['synth1']),
    });
    const read = readEntry('processors/presets/wide', writePage({ frontmatter: fm, body: '' }));
    const page = (read as { page: LibraryPage }).page;
    expect(isDevicePreset(page, CIRCUIT_TRACKS_DRIVER.id)).toBe(true);
    expect(presetFor(page, parameters)).toEqual({ 'synth1.macro1.position': 90 });
    const device = (readEntry('devices/circuit', `---\nkind: device\ntitle: Circuit\ndriver: ${CIRCUIT_TRACKS_DRIVER.id}\n---\n`) as { page: DevicePage }).page;
    const plan = planLoad(
      { device: device.name, part: 'synth1', slot: 4, preset: page.name },
      device,
      CIRCUIT_TRACKS_DRIVER,
      { values: {} },
      channelsFor(CIRCUIT_TRACKS_DRIVER),
      (n) => (n === page.name ? page : undefined),
    );
    expect(plan.problems).toEqual([]);
    // the slot's program change first, then the macro's CC 80 on synth 1's channel
    expect(plan.messages).toEqual([
      [0xc0, 4],
      [0xb0, 80, 90],
    ]);
  });

  it('takes a title no page of its folder has', () => {
    const pages = [
      { name: 'processors/presets/wide', title: 'Wide' },
      { name: 'processors/presets/wide-2', title: 'Wide 2' },
      { name: 'processors/other/wide', title: 'Bright' },
    ];
    expect(freeTitle('Wide', 'processors/presets/', pages)).toBe('Wide 3');
    expect(freeTitle('wide ', 'processors/other/', pages)).toBe('wide');
  });
});
