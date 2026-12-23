import { describe, expect, it } from 'vitest';
import { channelsFor, claimed, discover, driverRoles, handedOver, messagesFor, modelLink, modelOf, pageOf, portsOf, readIdentity } from '../index';
import { readEntry, type DevicePage } from '../sdk';
import { faceProblems, isLive } from '../sdk';
import { MS_70CDR_CONTROL, MS_70CDR_DRIVER, MS_70CDR_DUMP, MS_70CDR_PROGRAM, MS_INQUIRY, msValues, readMs70cdr, readMsPatch, type MsPatch } from './index';

const pedal = (options?: Record<string, unknown>) => modelLink(modelOf(MS_70CDR_DRIVER, options)!);

describe('the MS-70CDR (cell-universe#207)', () => {
  it('reads who it is, its firmware and its patch, sending only what the community sent', async () => {
    const link = pedal({ version: '1.00', program: 12 });
    const sent: number[][] = [];
    const spy = {
      ...link,
      send: (b: Uint8Array) => (sent.push([...b]), link.send(b)),
      request: (b: Uint8Array, fits: (r: Uint8Array) => boolean, ms: number) => (sent.push([...b]), link.request(b, fits, ms)),
    };
    const state = await readMs70cdr(spy);
    expect(sent).toEqual([
      [0xf0, 0x7e, 0x00, 0x06, 0x01, 0xf7],
      [0xf0, 0x52, 0x00, 0x61, 0x33, 0xf7],
      // editor mode on, the edit buffer, editor mode off
      [0xf0, 0x52, 0x00, 0x61, 0x50, 0xf7],
      [0xf0, 0x52, 0x00, 0x61, 0x29, 0xf7],
      [0xf0, 0x52, 0x00, 0x61, 0x51, 0xf7],
    ]);
    expect(state.problems).toEqual([]);
    expect(state.firmware).toBe('zoom-ms-70cdr@1.00');
    expect(state.facts.filter((f) => ['Maker', 'Firmware', 'Patch', 'Its name', 'Effects'].includes(f.label))).toEqual([
      { label: 'Maker', value: 'Zoom' },
      { label: 'Firmware', value: '1.00' },
      { label: 'Patch', value: '12' },
      { label: 'Its name', value: 'Empty' },
      { label: 'Effects', value: 'Ba PEQ, Delay, WarpPhase' },
    ]);
  });

  it('says what did not answer, and keeps nothing it did not read', async () => {
    const silent = { send() {}, request: async () => null, pause: async () => {} };
    const state = await readMs70cdr(silent);
    expect(state.firmware).toBeUndefined();
    expect(state.problems).toHaveLength(2);
  });

  it('leaves editor mode when no patch comes back', async () => {
    const link = pedal();
    const sent: number[] = [];
    const state = await readMs70cdr({
      ...link,
      send: (b: Uint8Array) => void sent.push(b[4]!),
      request: async (b: Uint8Array, fits: (r: Uint8Array) => boolean, ms: number) => (b[4] === 0x29 ? null : link.request(b, fits, ms)),
    });
    expect(sent).toEqual([0x50, 0x51]);
    expect(state.problems).toEqual(['no patch in answer to the edit buffer’s request in a second']);
  });

  it('recalls a patch by program change on channel 1, the model following', async () => {
    expect(messagesFor([{ parameter: MS_70CDR_PROGRAM, to: 7 }], channelsFor(MS_70CDR_DRIVER))).toEqual([[0xc0, 7]]);
    const link = pedal();
    link.send(Uint8Array.from([0xc0, 7]));
    expect((await readMs70cdr(link)).facts.find((f) => f.label === 'Patch')?.value).toBe('7');
  });

  it('answers the identity request as model 61 of Zoom', async () => {
    const reply = await pedal().request(MS_INQUIRY, () => true, 100);
    expect(readIdentity(reply!)).toMatchObject({ manufacturer: [0x52], family: 0x61, model: 0 });
  });

  it('is an effect by its passage, and a control by its USB MIDI out; it plays no notes', () => {
    expect(driverRoles(MS_70CDR_DRIVER).map((r) => r.role)).toEqual(['effect', 'control']);
    expect(MS_70CDR_DRIVER.firmware?.features).not.toContain('notes');
    expect(MS_70CDR_DRIVER.family).toBe('zoom-ms');
  });

  it('is found as a MIDI device, and as its own once its page is handed over (decision 126)', () => {
    const found = discover(portsOf(modelOf(MS_70CDR_DRIVER)!))[0]!;
    expect(found.driver.id).toBe('midi-device');
    const page = (driver: string) => (readEntry('devices/ms70', `---\nkind: device\ntitle: MS-70CDR\ndriver: ${driver}\nport: ZOOM MS Series\n---\n`) as { page: DevicePage }).page;
    expect(pageOf(claimed(found, [page('midi-device')]), [page('midi-device')])?.driver).toBe('midi-device');
    const own = claimed(found, [page('zoom-ms-70cdr')]);
    expect(own.driver.id).toBe('zoom-ms-70cdr');
    expect(pageOf(own, [page('zoom-ms-70cdr')])?.name).toBe('devices/ms70');
  });

  it('has a face as the pedal stands, its patch and tuner the only controls it sends, both live (decision 020)', () => {
    const face = MS_70CDR_CONTROL.face!({});
    expect(faceProblems(face)).toEqual([]);
    expect(MS_70CDR_DRIVER.remoteControl).toBe(MS_70CDR_CONTROL);
    expect(MS_70CDR_CONTROL.controls!({}).map((c) => [c.name, c.kind])).toEqual([
      ['Patch', 'program'],
      ['Tuner', 'cc'],
    ]);
    for (const m of [
      [0xc0, 49],
      [0xb0, 74, 127],
    ])
      expect(isLive(m)).toBe(true);
  });

  it('recalls the patch it is on into its remote control, by the current program’s request', async () => {
    const got = await MS_70CDR_CONTROL.recall!(pedal({ program: 31 }), {});
    expect(got).toEqual({ messages: [[0xc0, 31]], problems: [] });
  });
});

describe('a page handed over (decision 126)', () => {
  it('says its driver in its prose’s first words, where they are still the generic driver’s', () => {
    const text = '---\nkind: device\n---\nA MIDI device no driver knows yet, found on the MIDI port MS-70CDR.\n';
    expect(handedOver(text, MS_70CDR_DRIVER)).toContain('\nA Zoom MS-70CDR');
    expect(handedOver(text, MS_70CDR_DRIVER)).toContain(', found on the MIDI port MS-70CDR.');
    const own = '---\nkind: device\n---\nMy pedal, on the board.\n';
    expect(handedOver(own, MS_70CDR_DRIVER)).toBe(own);
  });
});

describe('its patch (cell-universe#250), a dump of a 2.x unit from shooking/ZoomPedalFun’s wiki', () => {
  const patch = readMsPatch(MS_70CDR_DUMP, 0x61) as MsPatch;
  it('reads its name, its effects in use and their values as the wiki prints them', () => {
    expect(patch.name).toBe('Empty');
    expect(patch.slots.map((s) => [s.id, s.on])).toEqual([
      ['00480004', true],
      ['00100010', true],
      ['0074000c', true],
    ]);
    expect(patch.slots.map((s) => s.values)).toEqual([
      [7, 1, 20, 37, 5, 40, 148, 0, 0],
      [30, 30, 70, 5, 1, 150, 1, 0, 0],
      [10, 7, 102, 0, 0, 0, 0, 0, 0],
    ]);
  });
  it('says them as the pedal shows them', () => {
    expect(msValues(patch.slots[1]!)).toEqual([
      { label: 'Time', value: '31 ms' },
      { label: 'F.B', value: '30' },
      { label: 'Mix', value: '70' },
      { label: 'HiDMP', value: '5' },
      { label: 'P-P', value: 'P-P' },
      { label: 'Level', value: '150' },
      { label: 'Tail', value: 'ON' },
    ]);
    expect(msValues({ id: '00100010', on: false, values: [4005] })[0]).toEqual({ label: 'Time', value: 'synced to the tempo' });
    expect(msValues({ id: 'ffffffff', on: true, values: [] })).toEqual([]);
  });
  it('takes an effect’s off, and refuses what isn’t its patch', () => {
    const off = MS_70CDR_DUMP.map((b, i) => (i === 6 ? b & ~1 : b));
    expect((readMsPatch(off, 0x61) as MsPatch).slots[0]!.on).toBe(false);
    expect(readMsPatch(MS_70CDR_DUMP, 0x58)).toEqual({ problem: 'not a patch of this pedal' });
    expect(readMsPatch([...MS_70CDR_DUMP.slice(0, 100), 0xf7], 0x61)).toEqual({ problem: 'a patch of 101 bytes, not 146' });
  });
});
