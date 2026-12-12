import { describe, expect, it } from 'vitest';
import { channelsFor, claimed, discover, driverRoles, messagesFor, modelLink, modelOf, pageOf, portsOf, readIdentity } from '../index';
import { readEntry, type DevicePage } from '../sdk';
import { MS_70CDR_DRIVER, MS_70CDR_PROGRAM, MS_INQUIRY, readMs70cdr } from './index';

const pedal = (options?: Record<string, unknown>) => modelLink(modelOf(MS_70CDR_DRIVER, options)!);

describe('the MS-70CDR (cell-universe#207)', () => {
  it('reads who it is, its firmware and its patch, sending only what the community sent', async () => {
    const link = pedal({ version: '1.00', program: 12 });
    const sent: number[][] = [];
    const spy = { ...link, request: (b: Uint8Array, fits: (r: Uint8Array) => boolean, ms: number) => (sent.push([...b]), link.request(b, fits, ms)) };
    const state = await readMs70cdr(spy);
    expect(sent).toEqual([
      [0xf0, 0x7e, 0x00, 0x06, 0x01, 0xf7],
      [0xf0, 0x52, 0x00, 0x61, 0x33, 0xf7],
    ]);
    expect(state.problems).toEqual([]);
    expect(state.firmware).toBe('zoom-ms-70cdr@1.00');
    expect(state.facts.filter((f) => ['Maker', 'Firmware', 'Patch'].includes(f.label))).toEqual([
      { label: 'Maker', value: 'Zoom' },
      { label: 'Firmware', value: '1.00' },
      { label: 'Patch', value: '12' },
    ]);
  });

  it('says what did not answer, and keeps nothing it did not read', async () => {
    const silent = { send() {}, request: async () => null, pause: async () => {} };
    const state = await readMs70cdr(silent);
    expect(state.firmware).toBeUndefined();
    expect(state.problems).toHaveLength(2);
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
    const page = (driver: string) => (readEntry('devices/ms70', `---\nkind: device\ntitle: MS-70CDR\ndriver: ${driver}\nport: MS-70CDR\n---\n`) as { page: DevicePage }).page;
    expect(pageOf(claimed(found, [page('midi-device')]), [page('midi-device')])?.driver).toBe('midi-device');
    const own = claimed(found, [page('zoom-ms-70cdr')]);
    expect(own.driver.id).toBe('zoom-ms-70cdr');
    expect(pageOf(own, [page('zoom-ms-70cdr')])?.name).toBe('devices/ms70');
  });
});
